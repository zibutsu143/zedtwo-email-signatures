import { Router } from 'express';
import {
  consumeOAuthState,
  consumeSignupIntent,
  consumeSsoTicket,
  deleteAuthSession,
  deleteOAuthConnection,
  deleteUser,
  getAuthSession,
  getDb,
  getOAuthConnection,
  getPlatformSettings,
  getPrimaryTenant,
  listAdmins,
  listRules,
  listSubscriptionPlans,
  listTemplates,
  listTenants,
  listUsers,
  saveAdmin,
  saveAuthSession,
  saveOAuthConnection,
  saveOAuthState,
  saveRule,
  saveSsoTicket,
  saveSubscriptionOrder,
  saveTenant,
  saveUser,
} from '../db.ts';
import {
  isAllowedReturnOrigin,
  resolveAppFromHost,
  resolveAppOriginMap,
  resolveAppTargetUrl,
} from '../services/appUrls.ts';
import { computeTenantLicenseSummary } from '../services/billingService.ts';
import {
  completeMicrosoftOAuthCallback,
  isMicrosoftConfigured,
  M365OAuthError,
  resolveOAuthOrigin,
  sanitizeReturnTo,
  startMicrosoftOAuthLogin,
  toPublicAuthStatus,
  type MicrosoftOAuthConfig,
} from '../services/microsoftGraph.ts';
import {
  checkTenantBlocked,
  entityBelongsToTenant,
  resolveTenantContext,
  userBelongsToTenant,
} from '../services/tenantIsolation.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionRecord,
  createSsoTicketRecord,
  extractSessionIdFromHeaders,
  isRequestSecure,
  toPublicSessionUser,
} from '../services/ssoService.ts';
import type { AppId } from '../../src/types/models.ts';

export const authRouter = Router();

export function getNodeMicrosoftConfig(): MicrosoftOAuthConfig {
  return {
    tenantId: process.env.MS_TENANT_ID,
    clientId: process.env.MS_CLIENT_ID,
    clientSecret: process.env.MS_CLIENT_SECRET,
  };
}

function appendQueryParams(basePath: string, params: Record<string, string>): string {
  const url = new URL(basePath, 'http://localhost');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return `${url.pathname}${url.search}`;
}

function resolveRequestAppContext(req: import('express').Request) {
  const currentOrigin = `${req.protocol}://${req.get('host')}`;
  const forwardedHost = req.get('x-forwarded-host');
  const forwardedProto = req.get('x-forwarded-proto');
  const effectiveOrigin = forwardedHost
    ? `${forwardedProto?.split(',')[0]?.trim() || req.protocol}://${forwardedHost.split(',')[0].trim()}`
    : currentOrigin;

  const appUrls = resolveAppOriginMap({
    currentOrigin: effectiveOrigin,
    adminOrigin: process.env.ZEDTWO_ADMIN_ORIGIN,
    signaturesOrigin: process.env.ZEDTWO_SIGNATURES_ORIGIN,
    hubOrigin: process.env.ZEDTWO_HUB_ORIGIN,
    authBrokerOrigin: process.env.ZEDTWO_AUTH_BROKER_ORIGIN,
  });
  const effectiveHost = new URL(effectiveOrigin).hostname;
  const searchApp = typeof req.query.app === 'string' ? req.query.app : null;
  const currentApp = resolveAppFromHost(effectiveHost, process.env.ZEDTWO_APP_ROLE, searchApp);
  return { effectiveOrigin, appUrls, currentApp };
}

authRouter.get('/runtime-config', (req, res) => {
  const { appUrls, currentApp } = resolveRequestAppContext(req);
  res.json({
    currentApp,
    appUrls,
    msConfigured: isMicrosoftConfigured(getNodeMicrosoftConfig()),
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
  });
});

authRouter.get('/auth/session', (req, res) => {
  const db = getDb();
  const { appUrls, currentApp } = resolveRequestAppContext(req);
  const sessionId = extractSessionIdFromHeaders({
    cookieHeader: req.get('cookie'),
    authHeader: req.get('authorization'),
  });
  const session = sessionId ? getAuthSession(db, sessionId) : null;
  const tenants = listTenants(db);
  const msConfigured = isMicrosoftConfigured(getNodeMicrosoftConfig());

  if (!session) {
    res.json({
      authenticated: false,
      ssoRequired: true,
      msConfigured,
      user: null,
      tenant: null,
      licenseSummary: null,
      appUrls,
      currentApp,
    });
    return;
  }

  const { tenant, primaryTenantId } = resolveTenantContext(tenants, session.tenantId);
  const blockStatus = checkTenantBlocked(tenant, getPlatformSettings(db));
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const licenseSummary = computeTenantLicenseSummary(tenant, users.length);
  res.json({
    authenticated: true,
    ssoRequired: true,
    msConfigured,
    tenantBlocked: blockStatus.blocked,
    blockedReason: blockStatus.reason ?? null,
    user: toPublicSessionUser(session),
    tenant,
    licenseSummary,
    appUrls,
    currentApp,
  });
});

authRouter.post('/auth/logout', (req, res) => {
  const db = getDb();
  const sessionId = extractSessionIdFromHeaders({
    cookieHeader: req.get('cookie'),
    authHeader: req.get('authorization'),
  });
  if (sessionId) deleteAuthSession(db, sessionId);
  const secure = isRequestSecure(`${req.protocol}://${req.get('host')}`, req.get('x-forwarded-proto'));
  res.setHeader('Set-Cookie', buildClearSessionCookieHeader(secure));
  res.json({ ok: true });
});

authRouter.get('/auth/sso/open', (req, res) => {
  const db = getDb();
  const { effectiveOrigin, appUrls } = resolveRequestAppContext(req);
  const targetAppRaw = typeof req.query.targetApp === 'string' ? req.query.targetApp : 'signatures';
  const targetApp: AppId = (
    ['signatures', 'admin', 'addin', 'attributes', 'user-info', 'insights', 'delivery'].includes(
      targetAppRaw
    )
      ? targetAppRaw
      : 'signatures'
  ) as AppId;
  const nav = typeof req.query.nav === 'string' ? req.query.nav : undefined;
  const targetUrl = resolveAppTargetUrl(targetApp, appUrls, effectiveOrigin, nav);
  const parsedTarget = new URL(targetUrl);

  const sessionId = extractSessionIdFromHeaders({
    cookieHeader: req.get('cookie'),
    authHeader: req.get('authorization'),
  });
  const session = sessionId ? getAuthSession(db, sessionId) : null;
  if (!session) {
    // Still navigate to target subdomain so its M365 SSO gate handles sign-in
    res.redirect(302, targetUrl);
    return;
  }

  const redirectTo = `${parsedTarget.pathname}${parsedTarget.search}`;
  const ticket = createSsoTicketRecord({
    sessionId: session.id,
    targetApp,
    redirectTo,
  });
  saveSsoTicket(db, ticket);
  const completeUrl = new URL('/api/auth/sso/complete', parsedTarget.origin);
  completeUrl.searchParams.set('sso_ticket', ticket.ticket);
  completeUrl.searchParams.set('redirectTo', redirectTo);
  res.redirect(302, completeUrl.toString());
});

authRouter.post('/auth/sso/handoff', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { id: string } | undefined;
  if (!session) {
    res.status(401).json({ error: 'Microsoft 365 SSO session required.', code: 'UNAUTHENTICATED' });
    return;
  }
  const { effectiveOrigin, appUrls } = resolveRequestAppContext(req);
  const body = (req.body ?? {}) as { targetApp?: AppId; nav?: string };
  const targetApp: AppId = body.targetApp || 'signatures';
  const targetUrl = resolveAppTargetUrl(targetApp, appUrls, effectiveOrigin, body.nav);
  const parsedTarget = new URL(targetUrl);
  const redirectTo = `${parsedTarget.pathname}${parsedTarget.search}`;
  const ticket = createSsoTicketRecord({
    sessionId: session.id,
    targetApp,
    redirectTo,
  });
  saveSsoTicket(db, ticket);
  const completeUrl = new URL('/api/auth/sso/complete', parsedTarget.origin);
  completeUrl.searchParams.set('sso_ticket', ticket.ticket);
  completeUrl.searchParams.set('redirectTo', redirectTo);
  res.json({ url: completeUrl.toString(), targetOrigin: parsedTarget.origin });
});

authRouter.get('/auth/sso/complete', (req, res) => {
  const db = getDb();
  const ticketCode = typeof req.query.sso_ticket === 'string' ? req.query.sso_ticket.trim() : '';
  const redirectTo = sanitizeReturnTo(
    typeof req.query.redirectTo === 'string' ? req.query.redirectTo : '/'
  );
  const ticket = consumeSsoTicket(db, ticketCode);
  const session = ticket ? getAuthSession(db, ticket.sessionId) : null;
  if (!ticket || !session) {
    res.redirect(302, '/?sso_error=invalid_ticket');
    return;
  }
  const secure = isRequestSecure(`${req.protocol}://${req.get('host')}`, req.get('x-forwarded-proto'));
  res.setHeader('Set-Cookie', buildSessionCookieHeader(session.id, secure));
  res.redirect(302, ticket.redirectTo || redirectTo || '/');
});

authRouter.post('/auth/sso/exchange', (req, res) => {
  const db = getDb();
  const body = (req.body ?? {}) as { ssoTicket?: string };
  const ticket = body.ssoTicket ? consumeSsoTicket(db, body.ssoTicket.trim()) : null;
  const session = ticket ? getAuthSession(db, ticket.sessionId) : null;
  if (!ticket || !session) {
    res.status(401).json({ error: 'Invalid or expired SSO ticket.' });
    return;
  }
  const secure = isRequestSecure(`${req.protocol}://${req.get('host')}`, req.get('x-forwarded-proto'));
  res.setHeader('Set-Cookie', buildSessionCookieHeader(session.id, secure));
  res.json({ ok: true, user: toPublicSessionUser(session) });
});

authRouter.get('/auth/microsoft/status', (req, res) => {
  const db = getDb();
  const primary = getPrimaryTenant(db);
  const tenantId =
    typeof req.query.tenantId === 'string' && req.query.tenantId.trim()
      ? req.query.tenantId.trim()
      : primary.id;
  const conn = getOAuthConnection(db, tenantId);
  res.json({ status: toPublicAuthStatus(getNodeMicrosoftConfig(), conn, tenantId) });
});

async function handleMicrosoftAuthStart(
  req: import('express').Request,
  res: import('express').Response,
  opts: { onboardNewClient?: boolean }
) {
  const db = getDb();
  const primary = getPrimaryTenant(db);
  const { effectiveOrigin, appUrls } = resolveRequestAppContext(req);
  const requestedId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
  const tenantId =
    requestedId && listTenants(db).some((t) => t.id === requestedId) ? requestedId : primary.id;
  const returnTo = sanitizeReturnTo(
    typeof req.query.returnTo === 'string' ? req.query.returnTo : '/?app=admin'
  );
  const mode = typeof req.query.mode === 'string' ? req.query.mode : 'redirect';
  const loginHint = typeof req.query.loginHint === 'string' ? req.query.loginHint : undefined;
  const onboardNewClient =
    opts.onboardNewClient ?? (req.query.onboard === '1' || req.query.onboard === 'true');
  const sso = req.query.sso === '1' || req.query.sso === 'true';
  const signupIntentId =
    typeof req.query.signupIntentId === 'string' ? req.query.signupIntentId.trim() : undefined;
  const authority =
    req.query.authority === 'organizations' || onboardNewClient || sso
      ? 'organizations'
      : 'tenant';

  const rawReturnOrigin =
    typeof req.query.returnOrigin === 'string' ? req.query.returnOrigin.trim() : '';
  const returnOrigin =
    rawReturnOrigin && isAllowedReturnOrigin(rawReturnOrigin, appUrls, effectiveOrigin)
      ? rawReturnOrigin
      : effectiveOrigin;

  try {
    const reqUrl = `${resolveOAuthOrigin({
      requestUrl: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
      referer: req.get('referer'),
      forwardedProto: req.get('x-forwarded-proto'),
      forwardedHost: req.get('x-forwarded-host'),
      authBrokerOrigin: process.env.ZEDTWO_AUTH_BROKER_ORIGIN,
    })}${req.originalUrl}`;

    const started = await startMicrosoftOAuthLogin({
      config: getNodeMicrosoftConfig(),
      tenantId,
      requestUrl: reqUrl,
      referer: req.get('referer'),
      forwardedProto: req.get('x-forwarded-proto'),
      forwardedHost: req.get('x-forwarded-host'),
      authBrokerOrigin: process.env.ZEDTWO_AUTH_BROKER_ORIGIN,
      returnTo,
      returnOrigin,
      loginHint,
      authority,
      onboardNewClient,
      sso,
      signupIntentId,
      saveState: (record) => saveOAuthState(db, record),
    });

    if (mode === 'json') {
      res.json(started);
      return;
    }
    res.redirect(302, started.authorizeUrl);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start Microsoft 365 login';
    if (mode === 'json') {
      res.status(400).json({ error: message });
      return;
    }
    res.redirect(
      302,
      appendQueryParams(returnTo, { m365: 'error', m365_message: message })
    );
  }
}

authRouter.get('/auth/microsoft/login', (req, res) => {
  void handleMicrosoftAuthStart(req, res, {});
});

authRouter.get('/auth/microsoft/onboard', (req, res) => {
  void handleMicrosoftAuthStart(req, res, { onboardNewClient: true });
});

authRouter.get('/auth/microsoft/callback', async (req, res) => {
  const db = getDb();
  const { effectiveOrigin } = resolveRequestAppContext(req);
  const errCode = typeof req.query.error === 'string' ? req.query.error : '';
  const errDesc = typeof req.query.error_description === 'string' ? req.query.error_description : '';
  if (errCode) {
    res.redirect(
      302,
      appendQueryParams('/?app=admin', {
        m365: 'error',
        m365_message: errDesc || errCode,
      })
    );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!code || !state) {
    res.redirect(
      302,
      appendQueryParams('/?app=admin', {
        m365: 'error',
        m365_message: 'Missing Microsoft authorization code or state.',
      })
    );
    return;
  }

  try {
    let targetTenantId = getPrimaryTenant(db).id;
    const result = await completeMicrosoftOAuthCallback({
      config: getNodeMicrosoftConfig(),
      code,
      state,
      consumeState: (s) => {
        const consumed = consumeOAuthState(db, s);
        if (consumed) targetTenantId = consumed.tenantId;
        return consumed;
      },
      consumeSignupIntent: (id) => consumeSignupIntent(db, id),
      listSubscriptionPlans: () => listSubscriptionPlans(db),
      saveSubscriptionOrder: (order) => saveSubscriptionOrder(db, order),
      getTenantById: (id) => listTenants(db).find((t) => t.id === id) ?? null,
      adapters: {
        listUsers: () => listUsers(db),
        saveUser: (u) => saveUser(db, u),
        deleteUser: (id) => deleteUser(db, id),
        saveTenant: (t) => saveTenant(db, t),
        listTenants: () => listTenants(db),
        listRules: () => listRules(db),
        saveRule: (r) => saveRule(db, r),
        listTemplates: () => listTemplates(db),
        listAdmins: () => listAdmins(db),
        saveAdmin: (a) => saveAdmin(db, a),
        getConnection: (tid) => getOAuthConnection(db, tid || targetTenantId),
        saveConnection: (c) => {
          targetTenantId = c.tenantId;
          return saveOAuthConnection(db, c);
        },
      },
    });

    const activeTenant = result.tenant ?? getPrimaryTenant(db);
    const allTenants = listTenants(db);
    const primaryTenantId = allTenants[0]?.id || activeTenant.id;
    const tenantAdmins = listAdmins(db).filter((a) =>
      entityBelongsToTenant(a, activeTenant.id, primaryTenantId)
    );
    const session = createSessionRecord({
      userEmail: result.accountEmail,
      userName: result.accountName,
      tenant: activeTenant,
      msTenantId: result.msTenantId,
      admins: tenantAdmins,
      users: listUsers(db).filter((u) => userBelongsToTenant(u, activeTenant, primaryTenantId)),
      forceOwner: result.createdNewTenant || result.subscriptionActivated,
      primaryTenantId,
    });
    saveAuthSession(db, session);

    const secure = isRequestSecure(`${req.protocol}://${req.get('host')}`, req.get('x-forwarded-proto'));
    res.setHeader('Set-Cookie', buildSessionCookieHeader(session.id, secure));

    const finalRedirectPath = appendQueryParams(result.returnTo, {
      m365: 'connected',
      m365_email: result.accountEmail,
      m365_synced: String(result.syncedUsers),
      m365_rules_created: String(result.rulesCreated),
      m365_tenant_id: result.tenantId,
    });

    if (result.returnOrigin && result.returnOrigin !== effectiveOrigin) {
      const targetApp = resolveAppFromHost(new URL(result.returnOrigin).hostname);
      const ticket = createSsoTicketRecord({
        sessionId: session.id,
        targetApp,
        redirectTo: finalRedirectPath,
      });
      saveSsoTicket(db, ticket);
      const completeUrl = new URL('/api/auth/sso/complete', result.returnOrigin);
      completeUrl.searchParams.set('sso_ticket', ticket.ticket);
      completeUrl.searchParams.set('redirectTo', finalRedirectPath);
      res.redirect(302, completeUrl.toString());
      return;
    }

    res.redirect(302, finalRedirectPath);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft 365 callback failed';
    const errOrigin = err instanceof M365OAuthError ? err.returnOrigin : undefined;
    const errPath = appendQueryParams('/?app=admin', {
      m365: 'error',
      m365_message: message,
    });
    res.redirect(302, errOrigin ? new URL(errPath, errOrigin).toString() : errPath);
  }
});

authRouter.post('/auth/microsoft/disconnect', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant } = resolveTenantContext(tenants, session?.tenantId);
  const reqId =
    (typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()) ||
    (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) ||
    tenant.id;
  if (reqId !== tenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  deleteOAuthConnection(db, tenant.id);
  res.json({ ok: true, status: toPublicAuthStatus(getNodeMicrosoftConfig(), null, tenant.id) });
});

authRouter.delete('/auth/microsoft/disconnect', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant } = resolveTenantContext(tenants, session?.tenantId);
  const reqId =
    (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) || tenant.id;
  if (reqId !== tenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  deleteOAuthConnection(db, tenant.id);
  res.json({ ok: true, status: toPublicAuthStatus(getNodeMicrosoftConfig(), null, tenant.id) });
});
