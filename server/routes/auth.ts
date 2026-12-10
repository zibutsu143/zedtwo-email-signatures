import { Router } from 'express';
import {
  consumeOAuthState,
  deleteOAuthConnection,
  deleteUser,
  getDb,
  getOAuthConnection,
  getPrimaryTenant,
  listAdmins,
  listRules,
  listTemplates,
  listTenants,
  listUsers,
  saveAdmin,
  saveOAuthConnection,
  saveOAuthState,
  saveRule,
  saveTenant,
  saveUser,
} from '../db.ts';
import {
  completeMicrosoftOAuthCallback,
  resolveOAuthOrigin,
  sanitizeReturnTo,
  startMicrosoftOAuthLogin,
  toPublicAuthStatus,
  type MicrosoftOAuthConfig,
} from '../services/microsoftGraph.ts';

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

authRouter.get('/auth/microsoft/status', (req, res) => {
  const db = getDb();
  const primary = getPrimaryTenant(db);
  const tenantId = typeof req.query.tenantId === 'string' && req.query.tenantId.trim()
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
  const authority =
    req.query.authority === 'organizations' || onboardNewClient ? 'organizations' : 'tenant';

  try {
    const reqUrl = `${resolveOAuthOrigin({
      requestUrl: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
      referer: req.get('referer'),
      forwardedProto: req.get('x-forwarded-proto'),
      forwardedHost: req.get('x-forwarded-host'),
    })}${req.originalUrl}`;

    const started = await startMicrosoftOAuthLogin({
      config: getNodeMicrosoftConfig(),
      tenantId,
      requestUrl: reqUrl,
      referer: req.get('referer'),
      forwardedProto: req.get('x-forwarded-proto'),
      forwardedHost: req.get('x-forwarded-host'),
      returnTo,
      loginHint,
      authority,
      onboardNewClient,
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
    res.redirect(302, appendQueryParams(returnTo, { m365: 'error', m365_message: message }));
  }
}

authRouter.get('/auth/microsoft/login', (req, res) => {
  handleMicrosoftAuthStart(req, res, {});
});

authRouter.get('/auth/microsoft/onboard', (req, res) => {
  handleMicrosoftAuthStart(req, res, { onboardNewClient: true });
});

authRouter.get('/auth/microsoft/callback', async (req, res) => {
  const db = getDb();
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
        getConnection: () => getOAuthConnection(db, targetTenantId),
        saveConnection: (c) => {
          targetTenantId = c.tenantId;
          return saveOAuthConnection(db, c);
        },
      },
    });

    res.redirect(
      302,
      appendQueryParams(result.returnTo, {
        m365: 'connected',
        m365_email: result.accountEmail,
        m365_synced: String(result.syncedUsers),
        m365_rules_created: String(result.rulesCreated),
        m365_tenant_id: result.tenantId,
      })
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft 365 callback failed';
    res.redirect(
      302,
      appendQueryParams('/?app=admin', {
        m365: 'error',
        m365_message: message,
      })
    );
  }
});

authRouter.post('/auth/microsoft/disconnect', (req, res) => {
  const db = getDb();
  const primary = getPrimaryTenant(db);
  const tenantId =
    (typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()) ||
    (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) ||
    primary.id;
  deleteOAuthConnection(db, tenantId);
  res.json({ ok: true, status: toPublicAuthStatus(getNodeMicrosoftConfig(), null, tenantId) });
});

authRouter.delete('/auth/microsoft/disconnect', (req, res) => {
  const db = getDb();
  const primary = getPrimaryTenant(db);
  const tenantId =
    (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) || primary.id;
  deleteOAuthConnection(db, tenantId);
  res.json({ ok: true, status: toPublicAuthStatus(getNodeMicrosoftConfig(), null, tenantId) });
});
