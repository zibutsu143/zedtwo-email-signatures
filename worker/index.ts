import { Hono } from 'hono';
import { cors } from 'hono/cors';
import QRCode from 'qrcode';
import { htmlToPlainText } from '../server/engine/htmlToPlainText.ts';
import { resolvePlaceholders } from '../server/engine/placeholderEngine.ts';
import { evaluateRules } from '../server/engine/ruleEngine.ts';
import { buildEmlDocument } from '../server/services/emlBuilder.ts';
import {
  completeMicrosoftOAuthCallback,
  isMicrosoftConfigured,
  M365OAuthError,
  performMicrosoftDirectorySync,
  provisionMicrosoft365Tenant,
  renderPowershellAddinDeployScript,
  resolveOAuthOrigin,
  sanitizeReturnTo,
  sendMailViaMicrosoftGraph,
  startMicrosoftOAuthLogin,
  toPublicAuthStatus,
  verifyMicrosoftTenantSetup,
  type MicrosoftOAuthConfig,
} from '../server/services/microsoftGraph.ts';
import {
  checkTenantBlocked,
  entityBelongsToTenant,
  filterRulesForTenant,
  resolveTenantContext,
  userBelongsToTenant,
} from '../server/services/tenantIsolation.ts';
import {
  isAllowedReturnOrigin,
  resolveAppFromHost,
  resolveAppOriginMap,
  resolveAppTargetUrl,
} from '../server/services/appUrls.ts';
import {
  buildSubscriptionOrderRecord,
  calculateSubscriptionPrice,
  checkCanAddDirectoryUsers,
  computeTenantLicenseSummary,
  validateSeatsForPlan,
} from '../server/services/billingService.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionRecord,
  createSsoTicketRecord,
  extractSessionIdFromHeaders,
  isPublicApiRoute,
  isRequestSecure,
  toPublicSessionUser,
} from '../server/services/ssoService.ts';
import {
  generateOutlookManifestXml,
  generateOutlookWellKnownJson,
  getAddinIconPngBytes,
  recordAddinComposeHeartbeat,
  renderOutlookAutorunJs,
  renderOutlookCommandsHtml,
  renderOutlookTaskpaneHtml,
  resolveClientComposeSignature,
} from '../server/services/outlookAddin.ts';
import type {
  AdminMember,
  AppId,
  AttributeConfig,
  AuthSessionRecord,
  ConditionalPlaceholder,
  DirectoryUser,
  MailMessage,
  RuleKind,
  SignatureRule,
  SignatureTemplate,
  SignupIntentRecord,
  SubscriptionPlan,
  Survey,
  SurveyResponse,
  Tenant,
  TrackedLink,
} from '../src/types/models.ts';
import {
  d1ConsumeOAuthState,
  d1ConsumeSignupIntent,
  d1ConsumeSsoTicket,
  d1DeleteAdmin,
  d1DeleteAuthSession,
  d1DeleteConditional,
  d1DeleteOAuthConnection,
  d1DeleteRule,
  d1DeleteSubscriptionPlan,
  d1DeleteSurvey,
  d1DeleteTemplate,
  d1DeleteUser,
  d1FindUserByEmail,
  d1GetAuthSession,
  d1GetOAuthConnection,
  d1GetPlatformSettings,
  d1GetPrimaryTenant,
  d1GetRule,
  d1GetSurvey,
  d1GetTrackedLink,
  d1InsertAutoresponderLog,
  d1ListAddinTelemetry,
  d1ListAdmins,
  d1ListAttributes,
  d1ListAutoresponderLogs,
  d1ListConditionals,
  d1ListMailMessages,
  d1ListRules,
  d1ListSubscriptionOrders,
  d1ListSubscriptionPlans,
  d1ListSurveyResponses,
  d1ListSurveys,
  d1ListTemplates,
  d1ListTenants,
  d1ListTrackedLinks,
  d1ListUsers,
  d1SaveAdmin,
  d1SaveAttribute,
  d1SaveAuthSession,
  d1SaveConditional,
  d1SaveMailMessage,
  d1SaveOAuthConnection,
  d1SaveOAuthState,
  d1SaveRule,
  d1SaveSignupIntent,
  d1SaveSsoTicket,
  d1SaveSubscriptionOrder,
  d1SaveSubscriptionPlan,
  d1SaveSurvey,
  d1SaveSurveyResponse,
  d1SaveTemplate,
  d1SaveTenant,
  d1SaveTrackedLink,
  d1SaveUser,
  d1RecordAddinTelemetry,
  ensureD1Seeded,
  type D1DatabaseLike,
} from './dbD1.ts';

interface Bindings {
  DB: D1DatabaseLike;
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  AUTH_BROKER?: { fetch: (req: Request) => Promise<Response> };
  MS_TENANT_ID?: string;
  MS_CLIENT_ID?: string;
  MS_CLIENT_SECRET?: string;
  ZEDTWO_APP_ROLE?: string;
  ZEDTWO_ADMIN_ORIGIN?: string;
  ZEDTWO_SIGNATURES_ORIGIN?: string;
  ZEDTWO_HUB_ORIGIN?: string;
  ZEDTWO_AUTH_BROKER_ORIGIN?: string;
  STRIPE_SECRET_KEY?: string;
}

type AppVariables = {
  session?: AuthSessionRecord | null;
};

async function getWorkerTenantContext(
  c: import('hono').Context<{ Bindings: Bindings; Variables: AppVariables }>
) {
  const tenants = await d1ListTenants(c.env.DB);
  const session = c.get('session') ?? null;
  return { tenants, ...resolveTenantContext(tenants, session?.tenantId) };
}

function getWorkerMsConfig(env: Bindings): MicrosoftOAuthConfig {
  return {
    tenantId: env.MS_TENANT_ID,
    clientId: env.MS_CLIENT_ID,
    clientSecret: env.MS_CLIENT_SECRET,
  };
}

function appendQueryParams(basePath: string, params: Record<string, string>): string {
  const url = new URL(basePath, 'https://example.local');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return `${url.pathname}${url.search}`;
}

const app = new Hono<{ Bindings: Bindings; Variables: AppVariables }>();
app.use('/api/outlook-addin/*', cors({ origin: '*', credentials: false }));
app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }));
app.use('/api/*', async (c, next) => {
  await next();
  try {
    c.res.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    c.res.headers.set('Pragma', 'no-cache');
  } catch {
    // Response headers immutable on redirect/upgrade responses
  }
});
app.use('/outlook-addin/*', cors());
app.use('/.well-known/*', cors());

app.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (
    path.startsWith('/api') ||
    path.startsWith('/survey') ||
    path.startsWith('/t/') ||
    path.startsWith('/outlook-addin')
  ) {
    await ensureD1Seeded(c.env.DB);
  }
  await next();
});

app.use('/api/*', async (c, next) => {
  const url = new URL(c.req.url);
  if (isPublicApiRoute(c.req.method, url.pathname)) {
    const sid = extractSessionIdFromHeaders({
      cookieHeader: c.req.header('cookie'),
      authHeader: c.req.header('authorization'),
    });
    if (sid) {
      c.set('session', await d1GetAuthSession(c.env.DB, sid));
    }
    await next();
    return;
  }
  const sessionId = extractSessionIdFromHeaders({
    cookieHeader: c.req.header('cookie'),
    authHeader: c.req.header('authorization'),
  });
  const session = sessionId ? await d1GetAuthSession(c.env.DB, sessionId) : null;
  if (!session) {
    return c.json(
      {
        error: 'Microsoft 365 SSO session required. Please sign in with Microsoft 365.',
        code: 'UNAUTHENTICATED',
      },
      401
    );
  }
  const { tenant } = resolveTenantContext(await d1ListTenants(c.env.DB), session.tenantId);
  const blockStatus = checkTenantBlocked(tenant, await d1GetPlatformSettings(c.env.DB));
  if (blockStatus.blocked && url.pathname !== '/api/auth/session' && url.pathname !== '/api/auth/logout') {
    return c.json(
      {
        error: blockStatus.reason || 'Organization suspended by platform administrator.',
        code: 'TENANT_BLOCKED',
      },
      403
    );
  }
  c.set('session', session);
  await next();
});

function getBaseUrl(url: string): string {
  return new URL(url).origin;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function computeSentiment(score: number, scale: 3 | 4 | 5): 'positive' | 'neutral' | 'negative' {
  if (scale === 3) {
    if (score >= 3) return 'positive';
    if (score === 2) return 'neutral';
    return 'negative';
  }
  if (scale === 4) {
    return score >= 3 ? 'positive' : 'negative';
  }
  if (score >= 4) return 'positive';
  if (score === 3) return 'neutral';
  return 'negative';
}

function buildTrackedDestinationUrl(link: TrackedLink): string {
  try {
    const u = new URL(
      /^https?:\/\//i.test(link.destinationUrl) ? link.destinationUrl : `https://${link.destinationUrl}`
    );
    if (link.trackingProvider !== 'none') {
      if (link.utmCampaign) u.searchParams.set('utm_campaign', link.utmCampaign);
      if (link.utmSource) u.searchParams.set('utm_source', link.utmSource);
      if (link.utmMedium) u.searchParams.set('utm_medium', link.utmMedium);
      if (link.utmContent) u.searchParams.set('utm_content', link.utmContent);
      if (link.utmTerm) u.searchParams.set('utm_term', link.utmTerm);
    }
    return u.toString();
  } catch {
    return link.destinationUrl;
  }
}

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replaceAll('"', '""')}"`;
  }
  return val;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function buildBlankRule(kind: RuleKind, priority: number, name?: string): SignatureRule {
  return {
    id: `rule-${crypto.randomUUID().slice(0, 8)}`,
    kind,
    name:
      name?.trim() ||
      (kind === 'autoresponder'
        ? 'New autoresponder'
        : kind === 'outlook'
        ? 'New client signature'
        : 'New signature'),
    description: '',
    published: false,
    priority,
    lastEditedAt: new Date().toISOString(),
    lastEditedBy: 'Elena Rostova',
    senders: {
      include: [{ id: `c-${Date.now()}`, type: 'all_senders', label: 'All senders', values: [] }],
      exceptions: [],
    },
    recipients: {
      include: [{ id: `r-${Date.now()}`, type: 'all_recipients', label: 'All recipients', values: [] }],
      exceptions: [],
    },
    keywords: { triggers: [], suppressions: [] },
    scheduler: {
      enabled: false,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '2027-12-31',
      daysOfWeek: [1, 2, 3, 4, 5],
      timeFrom: '00:00',
      timeTo: '23:59',
      timezone: 'UTC',
    },
    limiter: { enabled: kind === 'autoresponder', maxCount: 1, perUnit: 'day' },
    logic: { ifApplied: 'stop', ifNotApplied: 'next', defaultForNew: false, defaultForReplies: false },
    design: {
      conversationMode: 'same_every',
      convertPlainTextToHtml: true,
      signaturePosition: 'under_latest_reply',
      primaryHtml: '',
      primaryPlainText: '',
      subsequentHtml: '',
      subsequentPlainText: '',
      headerHtml: '',
      leftBannerHtml: '',
      rightBannerHtml: '',
      sectionBehaviors: {
        signature: { enabled: true, repeatMode: 'every_email', position: 'under_latest_reply' },
        header: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        leftBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        rightBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
      },
      ...(kind === 'autoresponder'
        ? {
            autoReply: {
              fromMode: 'original_recipient',
              fromAddress: '',
              toMode: 'original_sender',
              cc: '',
              bcc: '',
              subject: 'Re: {Message subject}',
              originalEmailBehavior: 'keep_below',
            },
          }
        : {}),
    },
  };
}

// Health
app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'ZedTwo Email Signatures Studio',
    regions: [
      { name: 'US East (Virginia)', status: 'Operational', latencyMs: 14 },
      { name: 'North Europe (Dublin)', status: 'Operational', latencyMs: 26 },
      { name: 'UAE North (Dubai)', status: 'Operational', latencyMs: 21 },
      { name: 'Australia East (Sydney)', status: 'Operational', latencyMs: 36 },
    ],
    timestamp: new Date().toISOString(),
  })
);

function resolveWorkerAppContext(c: import('hono').Context<{ Bindings: Bindings; Variables: AppVariables }>) {
  const parsed = new URL(c.req.url);
  const forwardedHost = c.req.header('x-forwarded-host');
  const forwardedProto = c.req.header('x-forwarded-proto');
  const effectiveOrigin = forwardedHost
    ? `${forwardedProto?.split(',')[0]?.trim() || parsed.protocol.replace(':', '')}://${forwardedHost.split(',')[0].trim()}`
    : parsed.origin;
  const appUrls = resolveAppOriginMap({
    currentOrigin: effectiveOrigin,
    adminOrigin: c.env.ZEDTWO_ADMIN_ORIGIN,
    signaturesOrigin: c.env.ZEDTWO_SIGNATURES_ORIGIN,
    hubOrigin: c.env.ZEDTWO_HUB_ORIGIN,
    authBrokerOrigin: c.env.ZEDTWO_AUTH_BROKER_ORIGIN,
  });
  const currentApp = resolveAppFromHost(
    new URL(effectiveOrigin).hostname,
    c.env.ZEDTWO_APP_ROLE,
    c.req.query('app') || null
  );
  return { effectiveOrigin, appUrls, currentApp };
}

async function delegateToBrokerIfConfigured(
  c: import('hono').Context<{ Bindings: Bindings; Variables: AppVariables }>,
  opts?: { rawBody?: string }
): Promise<Response | null> {
  if (isMicrosoftConfigured(getWorkerMsConfig(c.env)) || !c.env.AUTH_BROKER) {
    return null;
  }
  const { appUrls, effectiveOrigin } = resolveWorkerAppContext(c);
  const targetUrl = new URL(c.req.url);
  const brokerUrl = new URL(`${targetUrl.pathname}${targetUrl.search}`, appUrls.authBroker);
  if (
    (targetUrl.pathname === '/api/auth/microsoft/login' ||
      targetUrl.pathname === '/api/auth/microsoft/onboard') &&
    !brokerUrl.searchParams.get('returnOrigin')
  ) {
    brokerUrl.searchParams.set('returnOrigin', effectiveOrigin);
  }
  const headers = new Headers();
  const contentType = c.req.header('content-type');
  if (contentType) headers.set('content-type', contentType);
  const session = c.get('session');
  if (session?.id) {
    headers.set('cookie', `zedtwo_session=${encodeURIComponent(session.id)}`);
  } else if (c.req.header('cookie')) {
    headers.set('cookie', c.req.header('cookie')!);
  }
  const reqInit: RequestInit = { method: c.req.method, headers };
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    reqInit.body = opts?.rawBody ?? (await c.req.text());
  }
  return c.env.AUTH_BROKER.fetch(new Request(brokerUrl.toString(), reqInit));
}

app.get('/api/runtime-config', (c) => {
  const { appUrls, currentApp } = resolveWorkerAppContext(c);
  return c.json({
    currentApp,
    appUrls,
    msConfigured: isMicrosoftConfigured(getWorkerMsConfig(c.env)) || Boolean(c.env.AUTH_BROKER),
    stripeConfigured: Boolean(c.env.STRIPE_SECRET_KEY),
  });
});

app.get('/api/auth/session', async (c) => {
  const { appUrls, currentApp } = resolveWorkerAppContext(c);
  const session = c.get('session') ?? null;
  const msConfigured = isMicrosoftConfigured(getWorkerMsConfig(c.env)) || Boolean(c.env.AUTH_BROKER);
  if (!session) {
    return c.json({
      authenticated: false,
      ssoRequired: true,
      msConfigured,
      user: null,
      tenant: null,
      licenseSummary: null,
      appUrls,
      currentApp,
    });
  }
  const tenants = await d1ListTenants(c.env.DB);
  const { tenant, primaryTenantId } = resolveTenantContext(tenants, session.tenantId);
  const blockStatus = checkTenantBlocked(tenant, await d1GetPlatformSettings(c.env.DB));
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const licenseSummary = tenant ? computeTenantLicenseSummary(tenant, users.length) : null;
  return c.json({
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

app.post('/api/auth/logout', async (c) => {
  const sessionId = extractSessionIdFromHeaders({
    cookieHeader: c.req.header('cookie'),
    authHeader: c.req.header('authorization'),
  });
  if (sessionId) await d1DeleteAuthSession(c.env.DB, sessionId);
  const secure = isRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
  c.header('Set-Cookie', buildClearSessionCookieHeader(secure));
  return c.json({ ok: true });
});

app.get('/api/auth/sso/open', async (c) => {
  const { effectiveOrigin, appUrls } = resolveWorkerAppContext(c);
  const rawApp = c.req.query('targetApp') || 'signatures';
  const targetApp: AppId = (
    ['signatures', 'admin', 'addin', 'attributes', 'user-info', 'insights', 'delivery'].includes(
      rawApp
    )
      ? rawApp
      : 'signatures'
  ) as AppId;
  const nav = c.req.query('nav') || undefined;
  const targetUrl = resolveAppTargetUrl(targetApp, appUrls, effectiveOrigin, nav);
  const parsedTarget = new URL(targetUrl);
  const session = c.get('session') ?? null;
  if (!session) {
    return c.redirect(targetUrl, 302);
  }
  const redirectTo = `${parsedTarget.pathname}${parsedTarget.search}`;
  const ticket = createSsoTicketRecord({ sessionId: session.id, targetApp, redirectTo });
  await d1SaveSsoTicket(c.env.DB, ticket);
  const completeUrl = new URL('/api/auth/sso/complete', parsedTarget.origin);
  completeUrl.searchParams.set('sso_ticket', ticket.ticket);
  completeUrl.searchParams.set('redirectTo', redirectTo);
  return c.redirect(completeUrl.toString(), 302);
});

app.post('/api/auth/sso/handoff', async (c) => {
  const session = c.get('session') ?? null;
  if (!session) {
    return c.json({ error: 'Microsoft 365 SSO session required.', code: 'UNAUTHENTICATED' }, 401);
  }
  const { effectiveOrigin, appUrls } = resolveWorkerAppContext(c);
  const body = (await c.req.json().catch(() => ({}))) as { targetApp?: AppId; nav?: string };
  const targetApp: AppId = body.targetApp || 'signatures';
  const targetUrl = resolveAppTargetUrl(targetApp, appUrls, effectiveOrigin, body.nav);
  const parsedTarget = new URL(targetUrl);
  const redirectTo = `${parsedTarget.pathname}${parsedTarget.search}`;
  const ticket = createSsoTicketRecord({ sessionId: session.id, targetApp, redirectTo });
  await d1SaveSsoTicket(c.env.DB, ticket);
  const completeUrl = new URL('/api/auth/sso/complete', parsedTarget.origin);
  completeUrl.searchParams.set('sso_ticket', ticket.ticket);
  completeUrl.searchParams.set('redirectTo', redirectTo);
  return c.json({ url: completeUrl.toString(), targetOrigin: parsedTarget.origin });
});

app.get('/api/auth/sso/complete', async (c) => {
  const ticketCode = c.req.query('sso_ticket')?.trim() || '';
  const redirectTo = sanitizeReturnTo(c.req.query('redirectTo') || '/');
  const ticket = await d1ConsumeSsoTicket(c.env.DB, ticketCode);
  const session = ticket ? await d1GetAuthSession(c.env.DB, ticket.sessionId) : null;
  if (!ticket || !session) {
    return c.redirect('/?sso_error=invalid_ticket', 302);
  }
  const secure = isRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
  c.header('Set-Cookie', buildSessionCookieHeader(session.id, secure));
  return c.redirect(ticket.redirectTo || redirectTo || '/', 302);
});

app.post('/api/auth/sso/exchange', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { ssoTicket?: string };
  const ticket = body.ssoTicket ? await d1ConsumeSsoTicket(c.env.DB, body.ssoTicket.trim()) : null;
  const session = ticket ? await d1GetAuthSession(c.env.DB, ticket.sessionId) : null;
  if (!ticket || !session) {
    return c.json({ error: 'Invalid or expired SSO ticket.' }, 401);
  }
  const secure = isRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
  c.header('Set-Cookie', buildSessionCookieHeader(session.id, secure));
  return c.json({ ok: true, user: toPublicSessionUser(session) });
});

// Billing & Subscriptions
app.get('/api/billing/plans', async (c) => {
  const plans = await d1ListSubscriptionPlans(c.env.DB);
  const includePrivate = c.req.query('all') === '1' && Boolean(c.get('session'));
  return c.json({ plans: includePrivate ? plans : plans.filter((p) => p.isPublic) });
});

app.post('/api/billing/plans', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<SubscriptionPlan>;
  if (!body.name?.trim()) return c.json({ error: 'Plan name is required.' }, 400);
  const pricePerSeatMonthly = Math.max(0, Number(body.pricePerSeatMonthly) || 0);
  const minSeats = Math.max(1, Math.floor(Number(body.minSeats) || 1));
  const maxSeats = Math.max(minSeats, Math.floor(Number(body.maxSeats) || 1000));
  const plan: SubscriptionPlan = {
    id: body.id?.trim() || `plan-${crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    tagline: body.tagline?.trim() || 'Custom organization signature plan',
    description: body.description?.trim() || 'Tailored subscription tier with Microsoft 365 SSO.',
    pricePerSeatMonthly,
    annualDiscountPercent: Math.min(80, Math.max(0, Number(body.annualDiscountPercent) || 0)),
    minSeats,
    maxSeats,
    trialDays: Math.max(0, Math.floor(Number(body.trialDays) || 0)),
    features:
      Array.isArray(body.features) && body.features.length
        ? body.features.map((f) => String(f).trim()).filter(Boolean)
        : ['Microsoft 365 SSO', 'Centralized Email Signatures'],
    isPublic: body.isPublic ?? true,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };
  await d1SaveSubscriptionPlan(c.env.DB, plan);
  return c.json({ plan, plans: await d1ListSubscriptionPlans(c.env.DB) }, 201);
});

app.put('/api/billing/plans/:id', async (c) => {
  const plans = await d1ListSubscriptionPlans(c.env.DB);
  const existing = plans.find((p) => p.id === c.req.param('id'));
  if (!existing) return c.json({ error: 'Subscription plan not found.' }, 404);
  const body = (await c.req.json().catch(() => ({}))) as Partial<SubscriptionPlan>;
  const minSeats = body.minSeats !== undefined ? Math.max(1, Math.floor(Number(body.minSeats) || 1)) : existing.minSeats;
  const maxSeats = body.maxSeats !== undefined ? Math.max(minSeats, Math.floor(Number(body.maxSeats) || minSeats)) : existing.maxSeats;
  const updated: SubscriptionPlan = {
    ...existing,
    ...body,
    id: existing.id,
    minSeats,
    maxSeats,
    pricePerSeatMonthly:
      body.pricePerSeatMonthly !== undefined
        ? Math.max(0, Number(body.pricePerSeatMonthly) || 0)
        : existing.pricePerSeatMonthly,
  };
  await d1SaveSubscriptionPlan(c.env.DB, updated);
  return c.json({ plan: updated, plans: await d1ListSubscriptionPlans(c.env.DB) });
});

app.delete('/api/billing/plans/:id', async (c) => {
  await d1DeleteSubscriptionPlan(c.env.DB, c.req.param('id'));
  return c.json({ ok: true, plans: await d1ListSubscriptionPlans(c.env.DB) });
});

app.get('/api/billing/overview', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const requestedTenantId = c.req.query('tenantId')?.trim() || '';
  if (requestedTenantId && requestedTenantId !== tenant.id) {
    return c.json({ error: 'Access denied for this tenant.' }, 403);
  }
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const plans = await d1ListSubscriptionPlans(c.env.DB);
  const orders = await d1ListSubscriptionOrders(c.env.DB, tenant.id);
  const licenseSummary = computeTenantLicenseSummary(tenant, users.length);
  return c.json({
    tenant,
    licenseSummary,
    plans,
    orders,
    stripeConfigured: Boolean(c.env.STRIPE_SECRET_KEY),
  });
});

app.post('/api/billing/signup-intent', async (c) => {
  const settings = await d1GetPlatformSettings(c.env.DB);
  if (!settings.allowSelfServeSignup) {
    return c.json(
      {
        error: 'Self-serve organization sign-up is currently paused by the platform administrator.',
      },
      403
    );
  }
  const body = (await c.req.json().catch(() => ({}))) as {
    organizationName?: string;
    billingEmail?: string;
    planId?: string;
    billingCycle?: 'monthly' | 'annual';
    seats?: number;
    startAsTrial?: boolean;
    paymentMethodLabel?: string;
    returnOrigin?: string;
  };
  const plans = await d1ListSubscriptionPlans(c.env.DB);
  const plan = plans.find((p) => p.id === body.planId) ?? plans[0];
  if (!plan) return c.json({ error: 'No subscription plan available.' }, 400);
  const seats = Number(body.seats) || plan.minSeats;
  if (seats > settings.maxSeatsPerOrg) {
    return c.json(
      {
        error: `Requested seat count (${seats}) exceeds platform self-serve cap (${settings.maxSeatsPerOrg}). Contact support for enterprise volume licensing.`,
      },
      400
    );
  }
  const validation = validateSeatsForPlan(plan, seats);
  if (!validation.valid) return c.json({ error: validation.error }, 400);
  const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'annual';
  const startAsTrial = Boolean(body.startAsTrial);

  const { effectiveOrigin, appUrls } = resolveWorkerAppContext(c);
  const safeReturnOrigin =
    body.returnOrigin && isAllowedReturnOrigin(body.returnOrigin, appUrls, effectiveOrigin)
      ? body.returnOrigin
      : appUrls.admin || effectiveOrigin;

  const intent: SignupIntentRecord = {
    id: `sigup-${crypto.randomUUID().slice(0, 10)}`,
    organizationName: body.organizationName?.trim() || '',
    billingEmail: body.billingEmail?.trim() || '',
    planId: plan.id,
    billingCycle,
    seats: validation.normalizedSeats,
    startAsTrial,
    paymentMethodLabel: body.paymentMethodLabel?.trim() || 'Corporate Card •••• 4242',
    returnOrigin: safeReturnOrigin,
    createdAt: new Date().toISOString(),
  };
  await d1SaveSignupIntent(c.env.DB, intent);

  const pricing = calculateSubscriptionPrice({
    plan,
    billingCycle,
    seats: validation.normalizedSeats,
    startAsTrial,
  });
  const params = new URLSearchParams({
    sso: '1',
    signupIntentId: intent.id,
    returnOrigin: safeReturnOrigin,
    returnTo: '/?app=admin&welcome=subscribed',
  });
  if (intent.billingEmail) params.set('loginHint', intent.billingEmail);

  return c.json(
    {
      intent,
      plan,
      pricing,
      m365OnboardUrl: `${appUrls.authBroker}/api/auth/microsoft/onboard?${params.toString()}`,
    },
    201
  );
});

app.post('/api/billing/checkout', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    tenantId?: string;
    planId?: string;
    billingCycle?: 'monthly' | 'annual';
    seats?: number;
    startAsTrial?: boolean;
    paymentMethod?: string;
    buyerEmail?: string;
    buyerName?: string;
  };
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  if (body.tenantId && body.tenantId !== tenant.id) {
    return c.json({ error: 'Access denied for this tenant.' }, 403);
  }
  const plans = await d1ListSubscriptionPlans(c.env.DB);
  const plan = plans.find((p) => p.id === body.planId) ?? plans[0];
  if (!plan) return c.json({ error: 'Selected plan does not exist.' }, 400);

  const requestedSeats = Number(body.seats) || Math.max(tenant.licensesTotal, plan.minSeats);
  const seatCheck = validateSeatsForPlan(plan, requestedSeats);
  if (!seatCheck.valid) return c.json({ error: seatCheck.error }, 400);

  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const session = c.get('session') ?? null;
  const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'annual';
  const { order, updatedTenant } = buildSubscriptionOrderRecord({
    id: `ord-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
    tenant: { ...tenant, licensesUsed: users.length },
    plan,
    billingCycle,
    seats: seatCheck.normalizedSeats,
    startAsTrial: Boolean(body.startAsTrial),
    paymentMethod: body.paymentMethod,
    buyerEmail: body.buyerEmail?.trim() || session?.userEmail || tenant.billingEmail || 'admin@company.local',
    buyerName: body.buyerName?.trim() || session?.userName || 'Organization Admin',
  });
  await d1SaveTenant(c.env.DB, updatedTenant);
  await d1SaveSubscriptionOrder(c.env.DB, order);
  const licenseSummary = computeTenantLicenseSummary(updatedTenant, users.length);
  return c.json({ ok: true, tenant: updatedTenant, order, licenseSummary }, 201);
});

app.post('/api/billing/tenants/:id/status', async (c) => {
  const { tenants, tenant: activeTenant, primaryTenantId } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.json({ error: 'Tenant not found.' }, 404);
  if (current.id !== activeTenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  const body = (await c.req.json().catch(() => ({}))) as { subscriptionStatus?: Tenant['subscriptionStatus'] };
  const allowed: Tenant['subscriptionStatus'][] = [
    'Active',
    'Trial (14 days left)',
    'Expired',
    'Past Due',
    'Canceled',
  ];
  if (!body.subscriptionStatus || !allowed.includes(body.subscriptionStatus)) {
    return c.json({ error: 'Valid subscriptionStatus is required.' }, 400);
  }
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, current, primaryTenantId)
  );
  const nextTenant: Tenant = { ...current, subscriptionStatus: body.subscriptionStatus };
  const licenseSummary = computeTenantLicenseSummary(nextTenant, users.length);
  nextTenant.licenseWarning = licenseSummary.warningMessage;
  await d1SaveTenant(c.env.DB, nextTenant);
  return c.json({ tenant: nextTenant, licenseSummary });
});

// Microsoft 365 OAuth 2.0
app.get('/api/auth/microsoft/status', async (c) => {
  const brokerRes = await delegateToBrokerIfConfigured(c);
  if (brokerRes) return brokerRes;
  const primary = await d1GetPrimaryTenant(c.env.DB);
  const tenantId = c.req.query('tenantId')?.trim() || primary.id;
  const conn = await d1GetOAuthConnection(c.env.DB, tenantId);
  return c.json({ status: toPublicAuthStatus(getWorkerMsConfig(c.env), conn, tenantId) });
});

async function handleWorkerMicrosoftAuthStart(
  c: import('hono').Context<{ Bindings: Bindings; Variables: AppVariables }>,
  opts: { onboardNewClient?: boolean }
) {
  const brokerRes = await delegateToBrokerIfConfigured(c);
  if (brokerRes) return brokerRes;

  const { effectiveOrigin, appUrls } = resolveWorkerAppContext(c);
  const tenants = await d1ListTenants(c.env.DB);
  const primary = tenants[0] ?? (await d1GetPrimaryTenant(c.env.DB));
  const requestedId = c.req.query('tenantId')?.trim() || '';
  const tenantId = requestedId && tenants.some((t) => t.id === requestedId) ? requestedId : primary.id;
  const returnTo = sanitizeReturnTo(c.req.query('returnTo'));
  const mode = c.req.query('mode') || 'redirect';
  const loginHint = c.req.query('loginHint') || undefined;
  const onboardNewClient =
    opts.onboardNewClient ?? (c.req.query('onboard') === '1' || c.req.query('onboard') === 'true');
  const sso = c.req.query('sso') === '1' || c.req.query('sso') === 'true';
  const signupIntentId = c.req.query('signupIntentId')?.trim() || undefined;
  const authority =
    c.req.query('authority') === 'organizations' || onboardNewClient || sso
      ? 'organizations'
      : 'tenant';

  const rawReturnOrigin = c.req.query('returnOrigin')?.trim() || '';
  const returnOrigin =
    rawReturnOrigin && isAllowedReturnOrigin(rawReturnOrigin, appUrls, effectiveOrigin)
      ? rawReturnOrigin
      : effectiveOrigin;

  try {
    const started = await startMicrosoftOAuthLogin({
      config: getWorkerMsConfig(c.env),
      tenantId,
      requestUrl: c.req.url,
      referer: c.req.header('referer'),
      forwardedProto: c.req.header('x-forwarded-proto'),
      forwardedHost: c.req.header('x-forwarded-host'),
      authBrokerOrigin: c.env.ZEDTWO_AUTH_BROKER_ORIGIN,
      returnTo,
      returnOrigin,
      loginHint,
      authority,
      onboardNewClient,
      sso,
      signupIntentId,
      saveState: (record) => d1SaveOAuthState(c.env.DB, record),
    });
    if (mode === 'json') return c.json(started);
    return c.redirect(started.authorizeUrl, 302);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start Microsoft 365 login';
    if (mode === 'json') return c.json({ error: message }, 400);
    return c.redirect(appendQueryParams(returnTo, { m365: 'error', m365_message: message }), 302);
  }
}

app.get('/api/auth/microsoft/login', (c) => handleWorkerMicrosoftAuthStart(c, {}));
app.get('/api/auth/microsoft/onboard', (c) =>
  handleWorkerMicrosoftAuthStart(c, { onboardNewClient: true })
);

app.get('/api/auth/microsoft/callback', async (c) => {
  const { effectiveOrigin } = resolveWorkerAppContext(c);
  const errCode = c.req.query('error');
  const errDesc = c.req.query('error_description');
  if (errCode) {
    return c.redirect(
      appendQueryParams('/?app=admin', {
        m365: 'error',
        m365_message: errDesc || errCode,
      }),
      302
    );
  }

  const code = c.req.query('code') || '';
  const state = c.req.query('state') || '';
  if (!code || !state) {
    return c.redirect(
      appendQueryParams('/?app=admin', {
        m365: 'error',
        m365_message: 'Missing Microsoft authorization code or state.',
      }),
      302
    );
  }

  try {
    let targetTenantId = (await d1GetPrimaryTenant(c.env.DB)).id;
    const result = await completeMicrosoftOAuthCallback({
      config: getWorkerMsConfig(c.env),
      code,
      state,
      consumeState: async (s) => {
        const consumed = await d1ConsumeOAuthState(c.env.DB, s);
        if (consumed) targetTenantId = consumed.tenantId;
        return consumed;
      },
      consumeSignupIntent: (id) => d1ConsumeSignupIntent(c.env.DB, id),
      listSubscriptionPlans: () => d1ListSubscriptionPlans(c.env.DB),
      saveSubscriptionOrder: (order) => d1SaveSubscriptionOrder(c.env.DB, order),
      getTenantById: async (id) => (await d1ListTenants(c.env.DB)).find((t) => t.id === id) ?? null,
      adapters: {
        listUsers: () => d1ListUsers(c.env.DB),
        saveUser: (u) => d1SaveUser(c.env.DB, u),
        deleteUser: (id) => d1DeleteUser(c.env.DB, id),
        saveTenant: (t) => d1SaveTenant(c.env.DB, t),
        listTenants: () => d1ListTenants(c.env.DB),
        listRules: () => d1ListRules(c.env.DB),
        saveRule: (r) => d1SaveRule(c.env.DB, r),
        listTemplates: () => d1ListTemplates(c.env.DB),
        listAdmins: () => d1ListAdmins(c.env.DB),
        saveAdmin: (a) => d1SaveAdmin(c.env.DB, a),
        getConnection: (tid) => d1GetOAuthConnection(c.env.DB, tid || targetTenantId),
        saveConnection: (conn) => {
          targetTenantId = conn.tenantId;
          return d1SaveOAuthConnection(c.env.DB, conn);
        },
      },
    });

    const activeTenant = result.tenant ?? (await d1GetPrimaryTenant(c.env.DB));
    const allTenants = await d1ListTenants(c.env.DB);
    const primaryTenantId = allTenants[0]?.id || activeTenant.id;
    const tenantAdmins = (await d1ListAdmins(c.env.DB)).filter((a) =>
      entityBelongsToTenant(a, activeTenant.id, primaryTenantId)
    );
    const session = createSessionRecord({
      userEmail: result.accountEmail,
      userName: result.accountName,
      tenant: activeTenant,
      msTenantId: result.msTenantId,
      admins: tenantAdmins,
      users: (await d1ListUsers(c.env.DB)).filter((u) =>
        userBelongsToTenant(u, activeTenant, primaryTenantId)
      ),
      forceOwner: result.createdNewTenant || result.subscriptionActivated,
      primaryTenantId,
    });
    await d1SaveAuthSession(c.env.DB, session);
    const secure = isRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
    c.header('Set-Cookie', buildSessionCookieHeader(session.id, secure));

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
      await d1SaveSsoTicket(c.env.DB, ticket);
      const completeUrl = new URL('/api/auth/sso/complete', result.returnOrigin);
      completeUrl.searchParams.set('sso_ticket', ticket.ticket);
      completeUrl.searchParams.set('redirectTo', finalRedirectPath);
      return c.redirect(completeUrl.toString(), 302);
    }

    return c.redirect(finalRedirectPath, 302);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft 365 callback failed';
    const errOrigin = err instanceof M365OAuthError ? err.returnOrigin : undefined;
    const errPath = appendQueryParams('/?app=admin', {
      m365: 'error',
      m365_message: message,
    });
    return c.redirect(errOrigin ? new URL(errPath, errOrigin).toString() : errPath, 302);
  }
});

app.post('/api/auth/microsoft/disconnect', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json().catch(() => ({}))) as { tenantId?: string };
  const reqId = body.tenantId?.trim() || c.req.query('tenantId')?.trim() || tenant.id;
  if (reqId !== tenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  await d1DeleteOAuthConnection(c.env.DB, tenant.id);
  return c.json({ ok: true, status: toPublicAuthStatus(getWorkerMsConfig(c.env), null, tenant.id) });
});

app.delete('/api/auth/microsoft/disconnect', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const reqId = c.req.query('tenantId')?.trim() || tenant.id;
  if (reqId !== tenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  await d1DeleteOAuthConnection(c.env.DB, tenant.id);
  return c.json({ ok: true, status: toPublicAuthStatus(getWorkerMsConfig(c.env), null, tenant.id) });
});

// Tenants & Admins
app.get('/api/tenants', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  return c.json({ tenants: tenant ? [tenant] : [] });
});

app.post('/api/tenants', async (c) => {
  const body = (await c.req.json()) as Partial<Tenant>;
  if (!body.name?.trim()) return c.json({ error: 'Tenant name is required' }, 400);
  const existing = (await d1ListTenants(c.env.DB))[0];
  const tenant: Tenant = {
    id: `tenant-${crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    primaryDomain: body.primaryDomain?.trim() || body.name.trim(),
    region: body.region || 'US East (Virginia)',
    plan: body.plan || 'Enterprise Annual',
    subscriptionStatus: body.subscriptionStatus || 'Trial (14 days left)',
    licensesTotal: Number(body.licensesTotal) || 50,
    licensesUsed: 0,
    signatureMode: body.signatureMode || 'combo',
    autoresponderEnabled: body.autoresponderEnabled ?? true,
    surveysEnabled: body.surveysEnabled ?? true,
    sentItemsUpdateEnabled: body.sentItemsUpdateEnabled ?? true,
    lastEntraSyncAt: new Date().toISOString(),
    outlookAddin: existing?.outlookAddin ?? {
      mobileEnabled: true,
      disableNativeSignatures: true,
      matchFromAddress: true,
      allowPreferredSignature: true,
      allowSwitchCloudOutlook: true,
      hideUserInfoLink: false,
      composeNotifications: true,
    },
    smtp: existing?.smtp ?? {
      enabled: false,
      host: 'smtp.mailprovider.example',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      fromName: body.name.trim(),
      fromEmail: `signatures@${body.primaryDomain || 'northwind.io'}`,
    },
  };
  await d1SaveTenant(c.env.DB, tenant);
  return c.json({ tenant }, 201);
});

app.patch('/api/tenants/:id', async (c) => {
  const { tenants, tenant: activeTenant, primaryTenantId } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.json({ error: 'Tenant not found' }, 404);
  if (current.id !== activeTenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  const patch = (await c.req.json()) as Partial<Tenant>;
  const usersCount = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, current, primaryTenantId)
  ).length;
  const updated: Tenant = {
    ...current,
    ...patch,
    id: current.id,
    outlookAddin: patch.outlookAddin ? { ...current.outlookAddin, ...patch.outlookAddin } : current.outlookAddin,
    smtp: patch.smtp ? { ...current.smtp, ...patch.smtp } : current.smtp,
  };
  const licenseSummary = computeTenantLicenseSummary(updated, usersCount);
  updated.licenseWarning = licenseSummary.overLimit ? licenseSummary.warningMessage : null;
  await d1SaveTenant(c.env.DB, updated);
  return c.json({ tenant: updated, licenseSummary });
});

app.post('/api/tenants/:id/sync-directory', async (c) => {
  const rawBody = await c.req.text();
  const { tenants, tenant: activeTenant } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.json({ error: 'Tenant not found' }, 404);
  if (current.id !== activeTenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  const brokerRes = await delegateToBrokerIfConfigured(c, { rawBody });
  if (brokerRes) return brokerRes;
  try {
    const body = (rawBody ? JSON.parse(rawBody) : {}) as {
      replaceDemoUsers?: boolean;
      preferAppOnly?: boolean;
    };
    const result = await performMicrosoftDirectorySync({
      config: getWorkerMsConfig(c.env),
      tenant: current,
      replaceDemoUsers: Boolean(body.replaceDemoUsers),
      preferAppOnly: Boolean(body.preferAppOnly),
      adapters: {
        listUsers: () => d1ListUsers(c.env.DB),
        saveUser: (u) => d1SaveUser(c.env.DB, u),
        deleteUser: (id) => d1DeleteUser(c.env.DB, id),
        saveTenant: (t) => d1SaveTenant(c.env.DB, t),
        getConnection: () => d1GetOAuthConnection(c.env.DB, current.id),
        saveConnection: (conn) => d1SaveOAuthConnection(c.env.DB, conn),
      },
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft Graph directory sync failed';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/tenants/:id/provision', async (c) => {
  const rawBody = await c.req.text();
  const { tenants, tenant: activeTenant } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.json({ error: 'Tenant not found' }, 404);
  if (current.id !== activeTenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  const brokerRes = await delegateToBrokerIfConfigured(c, { rawBody });
  if (brokerRes) return brokerRes;
  try {
    const body = (rawBody ? JSON.parse(rawBody) : {}) as { preferAppOnly?: boolean };
    const conn = await d1GetOAuthConnection(c.env.DB, current.id);
    const result = await provisionMicrosoft365Tenant({
      config: getWorkerMsConfig(c.env),
      tenant: current,
      isPrimaryTenant: tenants[0]?.id === current.id,
      preferAppOnly: Boolean(body.preferAppOnly),
      adminEmail: conn?.accountEmail,
      adminName: conn?.accountName,
      adapters: {
        listUsers: () => d1ListUsers(c.env.DB),
        saveUser: (u) => d1SaveUser(c.env.DB, u),
        deleteUser: (id) => d1DeleteUser(c.env.DB, id),
        saveTenant: (t) => d1SaveTenant(c.env.DB, t),
        listTenants: () => d1ListTenants(c.env.DB),
        listRules: () => d1ListRules(c.env.DB),
        saveRule: (r) => d1SaveRule(c.env.DB, r),
        listTemplates: () => d1ListTemplates(c.env.DB),
        listAdmins: () => d1ListAdmins(c.env.DB),
        saveAdmin: (a) => d1SaveAdmin(c.env.DB, a),
        getConnection: () => d1GetOAuthConnection(c.env.DB, current.id),
        saveConnection: (cConn) => d1SaveOAuthConnection(c.env.DB, cConn),
      },
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tenant provisioning failed';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/tenants/:id/verify-provisioning', async (c) => {
  const { tenants, tenant: activeTenant, primaryTenantId } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.json({ error: 'Tenant not found' }, 404);
  if (current.id !== activeTenant.id) return c.json({ error: 'Access denied for this tenant.' }, 403);
  const report = await verifyMicrosoftTenantSetup({
    config: getWorkerMsConfig(c.env),
    tenant: current,
    connection: await d1GetOAuthConnection(c.env.DB, current.id),
    rules: filterRulesForTenant(await d1ListRules(c.env.DB), current, primaryTenantId),
    users: (await d1ListUsers(c.env.DB)).filter((u) =>
      userBelongsToTenant(u, current, primaryTenantId)
    ),
    conditionals: (await d1ListConditionals(c.env.DB)).filter((cond) =>
      entityBelongsToTenant(cond, current.id, primaryTenantId)
    ),
    baseUrl: getBaseUrl(c.req.url),
  });
  return c.json(report);
});

app.get('/api/tenants/:id/deploy-addin.ps1', async (c) => {
  const { tenants, tenant: activeTenant } = await getWorkerTenantContext(c);
  const current = tenants.find((t) => t.id === c.req.param('id'));
  if (!current) return c.text('Tenant not found', 404);
  if (current.id !== activeTenant.id) return c.text('Access denied for this tenant.', 403);
  const script = renderPowershellAddinDeployScript({
    baseUrl: getBaseUrl(c.req.url),
    organizationDomain: current.primaryDomain,
    tenantName: current.name,
  });
  const slug = current.primaryDomain.replace(/[^a-z0-9.-]/gi, '-');
  return c.body(script, 200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Disposition': `attachment; filename="deploy-zedtwo-m365-${slug}.ps1"`,
  });
});

app.post('/api/tenants/:id/test-smtp', async (c) => {
  const body = (await c.req.json()) as { smtp?: Tenant['smtp'] };
  const smtp = body.smtp;
  if (!smtp?.host || !smtp?.port) {
    return c.json({ ok: false, message: 'SMTP host and port are required.' });
  }
  return c.json({
    ok: false,
    message:
      'Configuration validated. Note: Direct raw SMTP TCP sockets require running locally (`npm start`); use the Mail Simulator or 1-Click Copy on Cloudflare Workers.',
  });
});

app.get('/api/admins', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    admins: (await d1ListAdmins(c.env.DB)).filter((a) =>
      entityBelongsToTenant(a, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/admins', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json()) as Partial<AdminMember>;
  if (!body.email?.trim()) return c.json({ error: 'Admin email is required' }, 400);
  const admin: AdminMember = {
    id: `adm-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: body.name?.trim() || body.email.split('@')[0],
    email: body.email.trim(),
    role: body.role || 'Signature rule admin',
    isGlobalAdmin: Boolean(body.isGlobalAdmin),
    allowedRuleIds: body.allowedRuleIds ?? [],
    createdAt: new Date().toISOString(),
  };
  await d1SaveAdmin(c.env.DB, admin);
  return c.json({ admin }, 201);
});

app.patch('/api/admins/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const current = (await d1ListAdmins(c.env.DB)).find(
    (a) => a.id === c.req.param('id') && entityBelongsToTenant(a, tenant.id, primaryTenantId)
  );
  if (!current) return c.json({ error: 'Admin not found' }, 404);
  const updated = { ...current, ...((await c.req.json()) as Partial<AdminMember>), id: current.id, tenantId: tenant.id };
  await d1SaveAdmin(c.env.DB, updated);
  return c.json({ admin: updated });
});

app.delete('/api/admins/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const current = (await d1ListAdmins(c.env.DB)).find(
    (a) => a.id === c.req.param('id') && entityBelongsToTenant(a, tenant.id, primaryTenantId)
  );
  if (!current) return c.json({ error: 'Admin not found' }, 404);
  await d1DeleteAdmin(c.env.DB, c.req.param('id'));
  return c.json({ ok: true });
});

// Rules
app.get('/api/rules', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({ rules: filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId) });
});

app.post('/api/rules', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const incoming = (await c.req.json()) as Partial<SignatureRule>;
  const kind: RuleKind = incoming.kind || 'cloud';
  const sameKind = filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId).filter(
    (r) => r.kind === kind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const base = buildBlankRule(kind, maxPriority + 1, incoming.name);
  const rule: SignatureRule = {
    ...base,
    ...incoming,
    id: incoming.id || base.id,
    tenantId: tenant.id,
    lastEditedAt: new Date().toISOString(),
  };
  await d1SaveRule(c.env.DB, rule);
  return c.json({ rule }, 201);
});

app.put('/api/rules/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetRule(c.env.DB, c.req.param('id'));
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    return c.json({ error: 'Rule not found' }, 404);
  }
  const incoming = (await c.req.json()) as Partial<SignatureRule>;
  const updated: SignatureRule = {
    ...existing,
    ...incoming,
    design: incoming.design ? { ...existing.design, ...incoming.design } : existing.design,
    id: existing.id,
    tenantId: tenant.id,
    lastEditedAt: new Date().toISOString(),
  };
  await d1SaveRule(c.env.DB, updated);
  return c.json({ rule: updated });
});

app.delete('/api/rules/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetRule(c.env.DB, c.req.param('id'));
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    return c.json({ error: 'Rule not found' }, 404);
  }
  await d1DeleteRule(c.env.DB, c.req.param('id'));
  return c.json({ ok: true });
});

app.post('/api/rules/:id/clone', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetRule(c.env.DB, c.req.param('id'));
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    return c.json({ error: 'Rule not found' }, 404);
  }
  const sameKind = filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId).filter(
    (r) => r.kind === existing.kind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const cloned: SignatureRule = {
    ...structuredClone(existing),
    id: `rule-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: `${existing.name} - copy`,
    published: false,
    priority: maxPriority + 1,
    lastEditedAt: new Date().toISOString(),
  };
  await d1SaveRule(c.env.DB, cloned);
  return c.json({ rule: cloned }, 201);
});

app.post('/api/rules/:id/convert', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetRule(c.env.DB, c.req.param('id'));
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    return c.json({ error: 'Rule not found' }, 404);
  }
  if (existing.kind === 'autoresponder') return c.json({ error: 'Autoresponders cannot be converted' }, 400);
  const targetKind: RuleKind = existing.kind === 'cloud' ? 'outlook' : 'cloud';
  const sameKind = filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId).filter(
    (r) => r.kind === targetKind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const converted: SignatureRule = {
    ...existing,
    tenantId: tenant.id,
    kind: targetKind,
    priority: maxPriority + 1,
    published: false,
    lastEditedAt: new Date().toISOString(),
  };
  await d1SaveRule(c.env.DB, converted);
  return c.json({ rule: converted });
});

app.post('/api/rules/reorder', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const { orderedIds } = (await c.req.json()) as { orderedIds: string[] };
  if (!Array.isArray(orderedIds)) return c.json({ error: 'orderedIds array required' }, 400);
  for (let idx = 0; idx < orderedIds.length; idx += 1) {
    const r = await d1GetRule(c.env.DB, orderedIds[idx]);
    if (r && filterRulesForTenant([r], tenant, primaryTenantId).length) {
      await d1SaveRule(c.env.DB, { ...r, priority: idx + 1 });
    }
  }
  return c.json({ rules: filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId) });
});

app.post('/api/rules/import', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const payload = (await c.req.json()) as { rules?: SignatureRule[] };
  if (!Array.isArray(payload.rules)) return c.json({ error: 'Expected { rules: [...] }' }, 400);
  const imported: SignatureRule[] = [];
  for (const r of payload.rules) {
    const newRule: SignatureRule = {
      ...r,
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: tenant.id,
      published: false,
      lastEditedAt: new Date().toISOString(),
    };
    await d1SaveRule(c.env.DB, newRule);
    imported.push(newRule);
  }
  return c.json(
    { imported, rules: filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId) },
    201
  );
});

app.post('/api/rules/:id/render', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const rule = await d1GetRule(c.env.DB, c.req.param('id'));
  if (!rule || !filterRulesForTenant([rule], tenant, primaryTenantId).length) {
    return c.json({ error: 'Rule not found' }, 404);
  }
  const { userEmail, htmlOverride, plainOverride, subject, recipientEmail } = (await c.req.json()) as {
    userEmail?: string;
    htmlOverride?: string;
    plainOverride?: string;
    subject?: string;
    recipientEmail?: string;
  };
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const user =
    (userEmail ? users.find((u) => u.email.toLowerCase() === userEmail.trim().toLowerCase()) : null) ??
    users[0] ??
    null;
  const conditionals = (await d1ListConditionals(c.env.DB)).filter((cond) =>
    entityBelongsToTenant(cond, tenant.id, primaryTenantId)
  );
  const baseUrl = getBaseUrl(c.req.url);
  const sourceHtml = htmlOverride ?? rule.design.primaryHtml;
  const sourcePlain = plainOverride ?? rule.design.primaryPlainText;
  const ctx = { subject, recipientEmail, baseUrl, ruleId: rule.id };
  const html = await resolvePlaceholders(sourceHtml, user, conditionals, ctx, 'html');
  const plainText = sourcePlain
    ? await resolvePlaceholders(sourcePlain, user, conditionals, ctx, 'plain')
    : htmlToPlainText(html);
  return c.json({ html, plainText, user });
});

app.post('/api/rules/simulate', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const { fromEmail, toEmails, subject, bodyHtml, isReply, sendAt, modeFilter } =
    (await c.req.json()) as {
      fromEmail: string;
      toEmails: string[];
      subject: string;
      bodyHtml: string;
      isReply?: boolean;
      sendAt?: string;
      modeFilter?: 'cloud' | 'outlook' | 'autoresponder' | 'all';
    };
  const result = await evaluateRules(
    {
      fromEmail: fromEmail || '',
      toEmails: Array.isArray(toEmails) ? toEmails : [],
      subject: subject || '',
      bodyHtml: bodyHtml || '<p>Hello,</p><p>Sample test email message.</p>',
      isReply,
      sendAt: sendAt ? new Date(sendAt) : new Date(),
      modeFilter: modeFilter || 'all',
      baseUrl: getBaseUrl(c.req.url),
    },
    {
      tenant,
      rules: filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId),
      users: (await d1ListUsers(c.env.DB)).filter((u) =>
        userBelongsToTenant(u, tenant, primaryTenantId)
      ),
      conditionals: (await d1ListConditionals(c.env.DB)).filter((cond) =>
        entityBelongsToTenant(cond, tenant.id, primaryTenantId)
      ),
    }
  );
  return c.json(result);
});

// Templates & Editor tools
app.get('/api/templates', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    templates: (await d1ListTemplates(c.env.DB)).filter(
      (t) => t.isBuiltIn || entityBelongsToTenant(t, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/templates', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json()) as Partial<SignatureTemplate>;
  if (!body.name?.trim() || !body.html) return c.json({ error: 'Template name and html are required' }, 400);
  const tpl: SignatureTemplate = {
    id: body.id || `tpl-custom-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: body.name.trim(),
    category: body.category || 'Custom',
    tags: body.tags?.length ? body.tags : ['Custom'],
    description: body.description || 'User-saved custom signature template.',
    html: body.html,
    plainText: body.plainText ?? htmlToPlainText(body.html),
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
  };
  await d1SaveTemplate(c.env.DB, tpl);
  return c.json({ template: tpl }, 201);
});

app.delete('/api/templates/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const tpl = (await d1ListTemplates(c.env.DB)).find((t) => t.id === c.req.param('id'));
  if (!tpl || (!tpl.isBuiltIn && !entityBelongsToTenant(tpl, tenant.id, primaryTenantId))) {
    return c.json({ error: 'Template not found' }, 404);
  }
  if (tpl.isBuiltIn) return c.json({ error: 'Built-in templates cannot be deleted' }, 400);
  await d1DeleteTemplate(c.env.DB, c.req.param('id'));
  return c.json({ ok: true });
});

app.post('/api/editor/html-to-text', async (c) => {
  const { html } = (await c.req.json()) as { html?: string };
  return c.json({ plainText: htmlToPlainText(html ?? '') });
});

app.post('/api/editor/preview-html', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const { html, plainText, userEmail, subject, recipientEmail } = (await c.req.json()) as {
    html?: string;
    plainText?: string;
    userEmail?: string;
    subject?: string;
    recipientEmail?: string;
  };
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const user =
    (userEmail ? users.find((u) => u.email.toLowerCase() === userEmail.trim().toLowerCase()) : null) ??
    users[0] ??
    null;
  const conditionals = (await d1ListConditionals(c.env.DB)).filter((cond) =>
    entityBelongsToTenant(cond, tenant.id, primaryTenantId)
  );
  const baseUrl = getBaseUrl(c.req.url);
  const renderedHtml = await resolvePlaceholders(
    html ?? '',
    user,
    conditionals,
    { subject, recipientEmail, baseUrl },
    'html'
  );
  const renderedPlain = plainText
    ? await resolvePlaceholders(plainText, user, conditionals, { subject, recipientEmail }, 'plain')
    : htmlToPlainText(renderedHtml);
  return c.json({ html: renderedHtml, plainText: renderedPlain, user });
});

app.post('/api/editor/qr', async (c) => {
  const { text } = (await c.req.json()) as { text?: string };
  const payload = text || 'https://www.northwind.io';
  try {
    const dataUri = await QRCode.toDataURL(payload, { width: 110, margin: 1 });
    return c.json({ dataUri });
  } catch {
    const svg = await QRCode.toString(payload, { type: 'svg', width: 110, margin: 1 });
    return c.json({ dataUri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` });
  }
});

// Conditionals
app.get('/api/conditionals', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    conditionals: (await d1ListConditionals(c.env.DB)).filter((cond) =>
      entityBelongsToTenant(cond, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/conditionals', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json()) as Partial<ConditionalPlaceholder>;
  if (!body.name?.trim()) return c.json({ error: 'Name is required' }, 400);
  const cp: ConditionalPlaceholder = {
    id: body.id || `cp-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: body.name.trim(),
    branches: body.branches ?? [],
    fallbackHtml: body.fallbackHtml ?? '',
    updatedAt: new Date().toISOString(),
  };
  await d1SaveConditional(c.env.DB, cp);
  return c.json({ conditional: cp }, 201);
});

app.put('/api/conditionals/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = (await d1ListConditionals(c.env.DB)).find(
    (x) => x.id === c.req.param('id') && entityBelongsToTenant(x, tenant.id, primaryTenantId)
  );
  if (!existing) return c.json({ error: 'Not found' }, 404);
  const updated: ConditionalPlaceholder = {
    ...existing,
    ...((await c.req.json()) as Partial<ConditionalPlaceholder>),
    id: existing.id,
    tenantId: tenant.id,
    updatedAt: new Date().toISOString(),
  };
  await d1SaveConditional(c.env.DB, updated);
  return c.json({ conditional: updated });
});

app.delete('/api/conditionals/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = (await d1ListConditionals(c.env.DB)).find(
    (x) => x.id === c.req.param('id') && entityBelongsToTenant(x, tenant.id, primaryTenantId)
  );
  if (!existing) return c.json({ error: 'Not found' }, 404);
  await d1DeleteConditional(c.env.DB, c.req.param('id'));
  return c.json({ ok: true });
});

// Directory & Attributes
app.post('/api/directory/sync', async (c) => {
  const rawBody = await c.req.text();
  const { tenant: activeTenant } = await getWorkerTenantContext(c);
  const body = (rawBody ? JSON.parse(rawBody) : {}) as {
    tenantId?: string;
    replaceDemoUsers?: boolean;
    preferAppOnly?: boolean;
  };
  if (body.tenantId && body.tenantId !== activeTenant.id) {
    return c.json({ error: 'Access denied for this tenant.' }, 403);
  }
  const brokerRes = await delegateToBrokerIfConfigured(c, { rawBody });
  if (brokerRes) return brokerRes;
  const tenant = activeTenant;
  if (!tenant) return c.json({ error: 'Tenant not found' }, 404);
  try {
    const result = await performMicrosoftDirectorySync({
      config: getWorkerMsConfig(c.env),
      tenant,
      replaceDemoUsers: Boolean(body.replaceDemoUsers),
      preferAppOnly: Boolean(body.preferAppOnly),
      adapters: {
        listUsers: () => d1ListUsers(c.env.DB),
        saveUser: (u) => d1SaveUser(c.env.DB, u),
        deleteUser: (id) => d1DeleteUser(c.env.DB, id),
        saveTenant: (t) => d1SaveTenant(c.env.DB, t),
        getConnection: () => d1GetOAuthConnection(c.env.DB, tenant.id),
        saveConnection: (conn) => d1SaveOAuthConnection(c.env.DB, conn),
      },
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft Graph directory sync failed';
    return c.json({ error: message }, 502);
  }
});

app.get('/api/directory/users', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const groups = Array.from(new Set(users.flatMap((u) => u.groups))).sort();
  const licenseSummary = computeTenantLicenseSummary(tenant, users.length);
  return c.json({ users, groups, licenseSummary });
});

app.post('/api/directory/users', async (c) => {
  const body = (await c.req.json()) as Partial<DirectoryUser> & { tenantId?: string };
  if (!body.email?.trim()) return c.json({ error: 'Email is required' }, 400);
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  if (body.tenantId && body.tenantId !== tenant.id) {
    return c.json({ error: 'Access denied for this tenant.' }, 403);
  }
  const existingUsers = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const limitCheck = checkCanAddDirectoryUsers({
    tenant,
    existingUsers,
    incomingEmails: [body.email.trim()],
  });
  if (!limitCheck.allowed) {
    return c.json(
      {
        error: limitCheck.error,
        code: limitCheck.code,
        licenseSummary: limitCheck.licenseSummary,
      },
      limitCheck.status as 402 | 403
    );
  }

  const first = body.firstName?.trim() || '';
  const last = body.lastName?.trim() || '';
  const display = body.displayName?.trim() || `${first} ${last}`.trim() || body.email.split('@')[0];
  const initials = body.initials?.trim() || `${first[0] ?? display[0] ?? 'U'}${last[0] ?? ''}`.toUpperCase();
  const avatarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84"><rect width="84" height="84" rx="8" fill="#2563eb"/><text x="42" y="50" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="bold" fill="#ffffff">${initials}</text></svg>`;

  const user: DirectoryUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    firstName: first,
    lastName: last,
    displayName: display,
    initials,
    email: body.email.trim(),
    title: body.title ?? '',
    department: body.department ?? '',
    company: body.company ?? tenant.name,
    office: body.office ?? '',
    phone: body.phone ?? '',
    mobile: body.mobile ?? '',
    homePhone: body.homePhone ?? '',
    fax: body.fax ?? '',
    pager: body.pager ?? '',
    street: body.street ?? '',
    city: body.city ?? '',
    state: body.state ?? '',
    postalCode: body.postalCode ?? '',
    country: body.country ?? '',
    postOfficeBox: body.postOfficeBox ?? '',
    webPage: body.webPage ?? tenant.primaryDomain,
    notes: body.notes ?? '',
    photoUrl: body.photoUrl || `data:image/svg+xml;utf8,${encodeURIComponent(avatarSvg)}`,
    groups: body.groups?.length ? body.groups : ['All Company'],
    customAttributes: body.customAttributes ?? {},
    codeTwoAttributes: body.codeTwoAttributes ?? {},
    preferredOutlookSignatureId: body.preferredOutlookSignatureId,
  };
  await d1SaveUser(c.env.DB, user);
  const updatedUsers = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const nextSummary = computeTenantLicenseSummary(tenant, updatedUsers.length);
  await d1SaveTenant(c.env.DB, {
    ...tenant,
    licensesUsed: updatedUsers.length,
    licenseWarning: nextSummary.warningMessage,
  });
  return c.json({ user, licenseSummary: nextSummary }, 201);
});

app.put('/api/directory/users/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = (await d1ListUsers(c.env.DB)).find(
    (u) => u.id === c.req.param('id') && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!existing) return c.json({ error: 'User not found' }, 404);
  const patch = (await c.req.json()) as Partial<DirectoryUser>;
  const updated: DirectoryUser = {
    ...existing,
    ...patch,
    id: existing.id,
    tenantId: tenant.id,
    customAttributes: { ...existing.customAttributes, ...(patch.customAttributes ?? {}) },
    codeTwoAttributes: { ...existing.codeTwoAttributes, ...(patch.codeTwoAttributes ?? {}) },
  };
  await d1SaveUser(c.env.DB, updated);
  return c.json({ user: updated });
});

app.patch('/api/directory/my-info/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = (await d1ListUsers(c.env.DB)).find(
    (u) => u.id === c.req.param('id') && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!existing) return c.json({ error: 'User not found' }, 404);
  const attrs = await d1ListAttributes(c.env.DB);
  const editableKeys = new Set(attrs.filter((a) => a.editable).map((a) => a.key));
  const payload = (await c.req.json()) as {
    fields?: Record<string, string>;
    codeTwoAttributes?: Record<string, string>;
    photoUrl?: string;
    preferredOutlookSignatureId?: string;
  };
  const next = structuredClone(existing);
  if (payload.fields) {
    for (const [k, v] of Object.entries(payload.fields)) {
      if (editableKeys.has(k) && k in next) {
        (next as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
  if (payload.codeTwoAttributes) {
    for (const [k, v] of Object.entries(payload.codeTwoAttributes)) {
      if (editableKeys.has(k)) next.codeTwoAttributes[k] = v;
    }
  }
  if (typeof payload.photoUrl === 'string') next.photoUrl = payload.photoUrl;
  if (typeof payload.preferredOutlookSignatureId === 'string') {
    next.preferredOutlookSignatureId = payload.preferredOutlookSignatureId;
  }
  next.tenantId = tenant.id;
  await d1SaveUser(c.env.DB, next);
  return c.json({ user: next });
});

app.delete('/api/directory/users/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = (await d1ListUsers(c.env.DB)).find(
    (u) => u.id === c.req.param('id') && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!existing) return c.json({ error: 'User not found' }, 404);
  await d1DeleteUser(c.env.DB, c.req.param('id'));
  const remaining = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const nextSummary = computeTenantLicenseSummary(tenant, remaining.length);
  await d1SaveTenant(c.env.DB, {
    ...tenant,
    licensesUsed: remaining.length,
    licenseWarning: nextSummary.overLimit ? nextSummary.warningMessage : null,
  });
  return c.json({ ok: true, licenseSummary: nextSummary });
});

app.get('/api/directory/attributes', async (c) =>
  c.json({ attributes: await d1ListAttributes(c.env.DB) })
);

app.post('/api/directory/attributes', async (c) => {
  const body = (await c.req.json()) as Partial<AttributeConfig>;
  const rawKey = body.key?.trim().replace(/[^a-zA-Z0-9_]/g, '') || '';
  if (!rawKey) return c.json({ error: 'Attribute key is required' }, 400);
  const attr: AttributeConfig = {
    key: rawKey,
    label: body.label?.trim() || rawKey,
    source: 'codetwo',
    placeholderTag: `{ZedTwo.${rawKey}}`,
    visible: body.visible ?? true,
    editable: body.editable ?? true,
    defaultValue: body.defaultValue ?? '',
  };
  await d1SaveAttribute(c.env.DB, attr);
  return c.json({ attribute: attr, attributes: await d1ListAttributes(c.env.DB) }, 201);
});

app.patch('/api/directory/attributes/:key', async (c) => {
  const existing = (await d1ListAttributes(c.env.DB)).find((a) => a.key === c.req.param('key'));
  if (!existing) return c.json({ error: 'Attribute not found' }, 404);
  const updated = { ...existing, ...((await c.req.json()) as Partial<AttributeConfig>), key: existing.key };
  await d1SaveAttribute(c.env.DB, updated);
  return c.json({ attribute: updated });
});

app.get('/api/directory/export.csv', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const users = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  const codeTwoAttrs = (await d1ListAttributes(c.env.DB))
    .filter((a) => a.source === 'codetwo')
    .map((a) => a.key);
  const baseCols = [
    'email', 'firstName', 'lastName', 'displayName', 'title', 'department', 'company',
    'office', 'phone', 'mobile', 'street', 'city', 'state', 'postalCode', 'country', 'webPage',
  ];
  const headers = [...baseCols, ...codeTwoAttrs.map((k) => `ZedTwo.${k}`)];
  const lines = [headers.join(',')];
  for (const u of users) {
    const row = [
      ...baseCols.map((col) => escapeCsvCell(String((u as unknown as Record<string, unknown>)[col] ?? ''))),
      ...codeTwoAttrs.map((k) => escapeCsvCell(u.codeTwoAttributes[k] ?? '')),
    ];
    lines.push(row.join(','));
  }
  return c.text(lines.join('\n'), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="zedtwo-directory-attributes.csv"',
  });
});

app.post('/api/directory/import.csv', async (c) => {
  const { csvText, mode } = (await c.req.json()) as { csvText: string; mode: 'selective' | 'overwrite' };
  if (!csvText?.trim()) return c.json({ error: 'csvText is required' }, 400);
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return c.json({ error: 'CSV must include header row and at least 1 data row' }, 400);
  const headers = parseCsvLine(lines[0]);
  const emailIdx = headers.findIndex((h) => h.trim().toLowerCase() === 'email');
  if (emailIdx === -1) return c.json({ error: 'CSV must include an "email" column' }, 400);

  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existingUsers = (await d1ListUsers(c.env.DB)).filter((u) =>
    userBelongsToTenant(u, tenant, primaryTenantId)
  );
  let updatedCount = 0;

  for (let r = 1; r < lines.length; r += 1) {
    const cells = parseCsvLine(lines[r]);
    const email = (cells[emailIdx] ?? '').trim().toLowerCase();
    if (!email) continue;
    const existing = existingUsers.find((u) => u.email.toLowerCase() === email);
    if (!existing) continue;

    const copy = structuredClone(existing);
    headers.forEach((header, idx) => {
      const col = header.trim();
      if (col.toLowerCase() === 'email') return;
      const rawVal = (cells[idx] ?? '').trim();
      if (mode === 'selective' && rawVal === '') return;
      const value = rawVal === '#empty#' ? '' : rawVal;
      if (col.startsWith('ZedTwo.') || col.startsWith('CodeTwo.')) {
        const key = col.slice(col.indexOf('.') + 1);
        copy.codeTwoAttributes[key] = value;
      } else if (col in copy) {
        (copy as unknown as Record<string, unknown>)[col] = value;
      }
    });
    await d1SaveUser(c.env.DB, copy);
    updatedCount += 1;
  }
  return c.json({
    updatedCount,
    users: (await d1ListUsers(c.env.DB)).filter((u) =>
      userBelongsToTenant(u, tenant, primaryTenantId)
    ),
  });
});

// Surveys & Insights
app.get('/api/surveys', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    surveys: (await d1ListSurveys(c.env.DB)).filter((s) =>
      entityBelongsToTenant(s, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/surveys', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json()) as Partial<Survey>;
  if (!body.name?.trim()) return c.json({ error: 'Survey name is required' }, 400);
  const scale = (body.scale === 3 || body.scale === 4 || body.scale === 5 ? body.scale : 5) as 3 | 4 | 5;
  const survey: Survey = {
    id: body.id || `survey-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: body.name.trim(),
    scale,
    iconStyle: body.iconStyle || 'smileys',
    iconSize: Number(body.iconSize) || 28,
    questionText: body.questionText || 'How would you rate our service today?',
    labels:
      body.labels?.length === scale
        ? body.labels
        : scale === 3
        ? ['Unhappy', 'Neutral', 'Happy']
        : scale === 4
        ? ['Very unhappy', 'Unhappy', 'Happy', 'Very happy']
        : ['Very unhappy', 'Unhappy', 'Neutral', 'Happy', 'Very happy'],
    thankYou: {
      logoUrl: body.thankYou?.logoUrl ?? '',
      title: body.thankYou?.title || 'Thank you for your feedback!',
      message: body.thankYou?.message || 'Your rating has been recorded.',
      allowComments: body.thankYou?.allowComments ?? true,
      commentPrompt: body.thankYou?.commentPrompt || 'Optional: tell us more about your experience:',
    },
    notifications: {
      enabled: body.notifications?.enabled ?? false,
      frequency: body.notifications?.frequency || 'daily',
      recipients: body.notifications?.recipients ?? [],
      onlyNegativeOrNeutral: body.notifications?.onlyNegativeOrNeutral ?? true,
      onlyWithComments: body.notifications?.onlyWithComments ?? false,
    },
    createdAt: new Date().toISOString(),
  };
  await d1SaveSurvey(c.env.DB, survey);
  return c.json({ survey }, 201);
});

app.put('/api/surveys/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetSurvey(c.env.DB, c.req.param('id'));
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    return c.json({ error: 'Survey not found' }, 404);
  }
  const patch = (await c.req.json()) as Partial<Survey>;
  const updated: Survey = {
    ...existing,
    ...patch,
    id: existing.id,
    tenantId: tenant.id,
    scale: existing.scale,
    thankYou: patch.thankYou ? { ...existing.thankYou, ...patch.thankYou } : existing.thankYou,
    notifications: patch.notifications ? { ...existing.notifications, ...patch.notifications } : existing.notifications,
  };
  await d1SaveSurvey(c.env.DB, updated);
  return c.json({ survey: updated });
});

app.post('/api/surveys/:id/clone', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetSurvey(c.env.DB, c.req.param('id'));
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    return c.json({ error: 'Survey not found' }, 404);
  }
  const cloned: Survey = {
    ...structuredClone(existing),
    id: `survey-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: `${existing.name} (Copy)`,
    createdAt: new Date().toISOString(),
  };
  await d1SaveSurvey(c.env.DB, cloned);
  return c.json({ survey: cloned }, 201);
});

app.delete('/api/surveys/:id', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const existing = await d1GetSurvey(c.env.DB, c.req.param('id'));
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    return c.json({ error: 'Survey not found' }, 404);
  }
  await d1DeleteSurvey(c.env.DB, c.req.param('id'));
  return c.json({ ok: true });
});

app.get('/api/insights/:surveyId', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const survey = await d1GetSurvey(c.env.DB, c.req.param('surveyId'));
  if (!survey || !entityBelongsToTenant(survey, tenant.id, primaryTenantId)) {
    return c.json({ error: 'Survey not found' }, 404);
  }
  const days = Number(c.req.query('days') ?? 30);
  const cutoff = days > 0 ? Date.now() - days * 86400_000 : 0;
  const allResponses = await d1ListSurveyResponses(c.env.DB, survey.id);
  const filtered = allResponses.filter((r) => new Date(r.createdAt).getTime() >= cutoff);
  const valid = filtered.filter((r) => !r.markedFalse);

  const positiveCount = valid.filter((r) => r.sentiment === 'positive').length;
  const neutralCount = valid.filter((r) => r.sentiment === 'neutral').length;
  const negativeCount = valid.filter((r) => r.sentiment === 'negative').length;
  const csatPercent = valid.length ? Math.round((positiveCount / valid.length) * 100) : 0;

  const groupAggregate = (keyFn: (r: SurveyResponse) => string) => {
    const map = new Map<string, { label: string; positive: number; neutral: number; negative: number; total: number }>();
    for (const r of valid) {
      const k = keyFn(r) || 'Unspecified';
      const entry = map.get(k) ?? { label: k, positive: 0, neutral: 0, negative: 0, total: 0 };
      entry[r.sentiment] += 1;
      entry.total += 1;
      map.set(k, entry);
    }
    return Array.from(map.values())
      .map((e) => ({ ...e, csatPercent: e.total ? Math.round((e.positive / e.total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total);
  };

  return c.json({
    survey,
    summary: {
      totalValid: valid.length,
      totalAll: filtered.length,
      positiveCount,
      neutralCount,
      negativeCount,
      csatPercent,
    },
    feed: filtered,
    byPerson: groupAggregate((r) => `${r.senderName} (${r.senderEmail})`),
    byDepartment: groupAggregate((r) => r.senderDepartment),
    byTitle: groupAggregate((r) => r.senderTitle),
    byCity: groupAggregate((r) => r.senderCity),
  });
});

app.patch('/api/insights/responses/:id/false', async (c) => {
  const { markedFalse, reason } = (await c.req.json()) as { markedFalse: boolean; reason?: string };
  const target = (await d1ListSurveyResponses(c.env.DB)).find((r) => r.id === c.req.param('id'));
  if (!target) return c.json({ error: 'Response not found' }, 404);
  const updated: SurveyResponse = { ...target, markedFalse: Boolean(markedFalse), falseReason: reason ?? '' };
  await d1SaveSurveyResponse(c.env.DB, updated);
  return c.json({ response: updated });
});

app.get('/api/insights/:surveyId/export.csv', async (c) => {
  const responses = await d1ListSurveyResponses(c.env.DB, c.req.param('surveyId'));
  const lines = [
    'id,createdAt,score,sentiment,senderName,senderEmail,department,title,city,recipientEmail,ruleName,comment,markedFalse',
  ];
  for (const r of responses) {
    const safe = (v: string) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    lines.push(
      [
        safe(r.id), safe(r.createdAt), r.score, safe(r.sentiment), safe(r.senderName),
        safe(r.senderEmail), safe(r.senderDepartment), safe(r.senderTitle), safe(r.senderCity),
        safe(r.recipientEmail), safe(r.ruleName), safe(r.comment), r.markedFalse,
      ].join(',')
    );
  }
  return c.text(lines.join('\n'), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="insights-${c.req.param('surveyId')}.csv"`,
  });
});

app.get('/survey/:surveyId/rate', async (c) => {
  const survey = await d1GetSurvey(c.env.DB, c.req.param('surveyId'));
  if (!survey) return c.html('<h1>Survey not found</h1>', 404);
  const rawScore = Number(c.req.query('score') ?? survey.scale);
  const score = Math.max(1, Math.min(survey.scale, Number.isFinite(rawScore) ? rawScore : survey.scale));
  const senderEmail = c.req.query('sender') ?? 'david.johnson@northwind.io';
  const recipientEmail = c.req.query('recipient') ?? 'customer@example.com';
  const ruleId = c.req.query('ruleId') ?? '';
  const user = await d1FindUserByEmail(c.env.DB, senderEmail);
  const rule = ruleId ? await d1GetRule(c.env.DB, ruleId) : null;

  const response: SurveyResponse = {
    id: `sr-${crypto.randomUUID().slice(0, 8)}`,
    surveyId: survey.id,
    score,
    sentiment: computeSentiment(score, survey.scale),
    senderEmail,
    senderName: user?.displayName || senderEmail.split('@')[0],
    senderDepartment: user?.department || 'General',
    senderTitle: user?.title || 'Team Member',
    senderCity: user?.city || 'Remote',
    recipientEmail,
    ruleId: rule?.id || ruleId,
    ruleName: rule?.name || 'Direct / Signature Survey',
    comment: '',
    markedFalse: false,
    falseReason: '',
    createdAt: new Date().toISOString(),
  };
  await d1SaveSurveyResponse(c.env.DB, response);

  const badgeColor =
    response.sentiment === 'positive' ? '#16a34a' : response.sentiment === 'neutral' ? '#d97706' : '#dc2626';

  return c.html(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(survey.thankYou.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px; color: #111827; }
    .card { max-width: 520px; margin: 24px auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px; box-shadow: 0 8px 24px rgba(15,23,42,.06); text-align: center; }
    .pill { display: inline-block; padding: 6px 14px; border-radius: 999px; background: ${badgeColor}15; color: ${badgeColor}; font-weight: 600; font-size: 13px; margin-bottom: 16px; }
    h1 { font-size: 22px; margin: 0 0 10px; }
    p { font-size: 14px; color: #4b5563; line-height: 1.55; margin: 0 0 20px; }
    textarea { width: 100%; min-height: 92px; padding: 10px 12px; border: 1px solid #d1d5db; border-radius: 8px; font-family: inherit; font-size: 14px; box-sizing: border-box; margin-bottom: 12px; }
    button { background: #2563eb; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-size: 14px; font-weight: 600; cursor: pointer; }
    button:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <div class="card">
    ${survey.thankYou.logoUrl ? `<img src="${escapeHtml(survey.thankYou.logoUrl)}" alt="Logo" style="max-height:54px;margin-bottom:16px;" />` : ''}
    <div class="pill">Recorded rating: ${score} / ${survey.scale} (${response.sentiment})</div>
    <h1>${escapeHtml(survey.thankYou.title)}</h1>
    <p>${escapeHtml(survey.thankYou.message)}</p>
    ${
      survey.thankYou.allowComments
        ? `<form method="POST" action="/survey/${encodeURIComponent(survey.id)}/comment/${encodeURIComponent(response.id)}">
            <p style="text-align:left;font-weight:600;color:#374151;margin-bottom:8px;">${escapeHtml(survey.thankYou.commentPrompt)}</p>
            <textarea name="comment" placeholder="Write your feedback here..."></textarea>
            <button type="submit">Submit Comment</button>
          </form>`
        : ''
    }
  </div>
</body>
</html>`);
});

app.post('/survey/:surveyId/comment/:responseId', async (c) => {
  const responses = await d1ListSurveyResponses(c.env.DB, c.req.param('surveyId'));
  const existing = responses.find((r) => r.id === c.req.param('responseId'));
  if (existing) {
    const form = await c.req.parseBody();
    const comment = String(form.comment ?? '').trim();
    await d1SaveSurveyResponse(c.env.DB, { ...existing, comment });
  }
  return c.html(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Comment Saved</title>
<style>body{font-family:-apple-system,Arial,sans-serif;background:#f3f4f6;padding:48px 16px;text-align:center;}.card{max-width:460px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e5e7eb;}</style>
</head>
<body>
  <div class="card">
    <h2 style="color:#16a34a;margin-top:0;">Feedback Received!</h2>
    <p style="color:#4b5563;">Thank you for adding your comment. It is now visible in ZedTwo Insights.</p>
  </div>
</body>
</html>`);
});

// Tracked Links & Mail Delivery
app.get('/api/links', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    links: (await d1ListTrackedLinks(c.env.DB)).filter((l) =>
      entityBelongsToTenant(l, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/links', async (c) => {
  const { tenant } = await getWorkerTenantContext(c);
  const body = (await c.req.json()) as Partial<TrackedLink>;
  if (!body.destinationUrl?.trim()) return c.json({ error: 'destinationUrl is required' }, 400);
  const link: TrackedLink = {
    id: `lnk-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    ruleId: body.ruleId || '',
    label: body.label?.trim() || body.destinationUrl.trim(),
    destinationUrl: body.destinationUrl.trim(),
    trackingProvider: body.trackingProvider || 'google_analytics',
    utmCampaign: body.utmCampaign || '',
    utmSource: body.utmSource || 'email_signature',
    utmMedium: body.utmMedium || 'email',
    utmContent: body.utmContent || '',
    utmTerm: body.utmTerm || '',
    clicks: 0,
    lastClickedAt: null,
  };
  await d1SaveTrackedLink(c.env.DB, link);
  return c.json({ link, finalUrl: buildTrackedDestinationUrl(link) }, 201);
});

app.get('/t/:id', async (c) => {
  const link = await d1GetTrackedLink(c.env.DB, c.req.param('id'));
  if (!link) return c.text('Tracked link not found', 404);
  await d1SaveTrackedLink(c.env.DB, {
    ...link,
    clicks: link.clicks + 1,
    lastClickedAt: new Date().toISOString(),
  });
  return c.redirect(buildTrackedDestinationUrl(link), 302);
});

app.get('/api/mail/messages', async (c) => {
  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  return c.json({
    messages: (await d1ListMailMessages(c.env.DB)).filter((m) =>
      entityBelongsToTenant(m, tenant.id, primaryTenantId)
    ),
  });
});

app.post('/api/mail/send', async (c) => {
  const rawBody = await c.req.text();
  const parsedBody = (rawBody ? JSON.parse(rawBody) : {}) as {
    fromEmail: string;
    toEmails: string[];
    ccEmails?: string[];
    subject: string;
    bodyHtml: string;
    isReply?: boolean;
    modeFilter?: 'cloud' | 'outlook' | 'all';
    deliverVia?: 'simulator' | 'smtp' | 'microsoft_graph';
  };
  if (
    parsedBody.deliverVia === 'microsoft_graph' &&
    !isMicrosoftConfigured(getWorkerMsConfig(c.env)) &&
    c.env.AUTH_BROKER
  ) {
    const brokerRes = await delegateToBrokerIfConfigured(c, { rawBody });
    if (brokerRes) return brokerRes;
  }
  const { fromEmail, toEmails, ccEmails, subject, bodyHtml, isReply, modeFilter, deliverVia } =
    parsedBody;

  if (!fromEmail?.trim() || !Array.isArray(toEmails) || toEmails.length === 0) {
    return c.json({ error: 'fromEmail and at least one recipient are required' }, 400);
  }
  if (deliverVia === 'smtp') {
    return c.json(
      {
        error:
          'Direct SMTP TCP sockets are unavailable in Cloudflare Workers. Use the Mail Simulator, Microsoft 365 Graph Mail.Send, or 1-Click Copy.',
      },
      400
    );
  }

  const { tenant, primaryTenantId } = await getWorkerTenantContext(c);
  const blockStatus = checkTenantBlocked(tenant, await d1GetPlatformSettings(c.env.DB));
  if (blockStatus.blocked) {
    return c.json({ error: blockStatus.reason, code: 'TENANT_BLOCKED' }, 403);
  }
  const evaluation = await evaluateRules(
    {
      fromEmail: fromEmail.trim(),
      toEmails: toEmails.map((e) => e.trim()).filter(Boolean),
      subject: subject || '(No subject)',
      bodyHtml: bodyHtml || '<p></p>',
      isReply,
      modeFilter: modeFilter || 'cloud',
      baseUrl: getBaseUrl(c.req.url),
    },
    {
      tenant,
      rules: filterRulesForTenant(await d1ListRules(c.env.DB), tenant, primaryTenantId),
      users: (await d1ListUsers(c.env.DB)).filter((u) =>
        userBelongsToTenant(u, tenant, primaryTenantId)
      ),
      conditionals: (await d1ListConditionals(c.env.DB)).filter((cond) =>
        entityBelongsToTenant(cond, tenant.id, primaryTenantId)
      ),
      recentAutoReplies: await d1ListAutoresponderLogs(c.env.DB),
    }
  );

  let actualVia: 'simulator' | 'smtp' | 'microsoft_graph' = 'simulator';
  if (deliverVia === 'microsoft_graph') {
    try {
      await sendMailViaMicrosoftGraph({
        config: getWorkerMsConfig(c.env),
        connection: await d1GetOAuthConnection(c.env.DB, tenant.id),
        saveConnection: (conn) => d1SaveOAuthConnection(c.env.DB, conn),
        to: toEmails,
        cc: ccEmails,
        subject: evaluation.cleanedSubject,
        html: evaluation.finalHtml,
      });
      actualVia = 'microsoft_graph';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microsoft Graph Mail.Send failed';
      return c.json({ error: msg }, 502);
    }
  }

  const sentAutoReplies = evaluation.autoReplies.filter((a) => !a.rateLimited);
  for (const ar of sentAutoReplies) {
    await d1InsertAutoresponderLog(
      c.env.DB,
      `al-${crypto.randomUUID().slice(0, 8)}`,
      ar.ruleId,
      fromEmail.trim().toLowerCase(),
      new Date().toISOString()
    );
  }

  const msg: MailMessage = {
    id: `mail-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    fromEmail: fromEmail.trim(),
    fromName: evaluation.senderUsed?.displayName || fromEmail.trim(),
    toEmails,
    ccEmails: ccEmails ?? [],
    subject: evaluation.cleanedSubject,
    bodyHtml,
    bodyPlain: evaluation.cleanedBodyHtml,
    finalHtml: evaluation.finalHtml,
    finalPlain: evaluation.finalPlain,
    isReply: Boolean(isReply),
    appliedRuleIds: evaluation.appliedRuleIds,
    appliedRuleNames: evaluation.appliedRuleNames,
    autoReplies: sentAutoReplies.map((a) => ({
      ruleName: a.ruleName,
      to: a.to,
      subject: a.subject,
      html: a.html,
    })),
    deliveredVia: actualVia,
    sentAt: new Date().toISOString(),
  };
  await d1SaveMailMessage(c.env.DB, msg);
  return c.json({ message: msg, evaluation }, 201);
});

app.post('/api/mail/eml', async (c) => {
  const { fromName, fromEmail, toEmails, subject, html, text } = (await c.req.json()) as {
    fromName: string;
    fromEmail: string;
    toEmails: string[];
    subject: string;
    html: string;
    text: string;
  };
  const eml = buildEmlDocument({
    fromName: fromName || fromEmail || 'Sender',
    fromEmail: fromEmail || 'sender@northwind.io',
    to: toEmails?.length ? toEmails : ['recipient@example.com'],
    subject: subject || 'Signature Preview Email',
    html: html || '',
    text: text || '',
  });
  return c.body(eml, 200, {
    'Content-Type': 'message/rfc822',
    'Content-Disposition': 'attachment; filename="zedtwo-signature-email.eml"',
  });
});

app.get('/outlook-addin/manifest.xml', async (c) => {
  const tenant = await d1GetPrimaryTenant(c.env.DB);
  const sideloadTest = c.req.query('sideload') === '1';
  const xml = generateOutlookManifestXml(getBaseUrl(c.req.url), tenant, { sideloadTest });
  return c.body(xml, 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Content-Disposition': 'attachment; filename="zedtwo-mail-addin-manifest.xml"',
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
  });
});

app.get('/outlook-addin/taskpane', (c) => {
  const isPreview = c.req.query('preview') === '1';
  return c.html(renderOutlookTaskpaneHtml(getBaseUrl(c.req.url), isPreview), 200, {
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
  });
});

app.get('/outlook-addin/commands.html', (c) => {
  const ua = c.req.header('user-agent') || '';
  const platform = /iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : /macintosh|darwin/i.test(ua) ? 'Mac-UA' : '';
  const writeTrace = d1RecordAddinTelemetry(c.env.DB, {
    stage: 'commands_html_get',
    platform,
    userAgent: ua,
    detail: 'HTTP GET /outlook-addin/commands.html',
  }).catch(() => {});
  try {
    c.executionCtx.waitUntil(writeTrace);
  } catch {}
  return c.html(renderOutlookCommandsHtml(getBaseUrl(c.req.url)), 200, {
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
  });
});

app.get('/outlook-addin/autorun.js', (c) => {
  const ua = c.req.header('user-agent') || '';
  const platform = /iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : /macintosh|darwin/i.test(ua) ? 'Mac-UA' : '';
  const writeTrace = d1RecordAddinTelemetry(c.env.DB, {
    stage: 'autorun_js_get',
    platform,
    userAgent: ua,
    detail: 'HTTP GET /outlook-addin/autorun.js',
  }).catch(() => {});
  try {
    c.executionCtx.waitUntil(writeTrace);
  } catch {}
  return c.body(renderOutlookAutorunJs(getBaseUrl(c.req.url)), 200, {
    'Content-Type': 'application/javascript; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
  });
});

app.get('/outlook-addin/icon-16.png', () =>
  new Response(getAddinIconPngBytes('16'), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
  })
);

app.get('/outlook-addin/icon-25.png', () =>
  new Response(getAddinIconPngBytes('25'), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
  })
);

app.get('/outlook-addin/icon-32.png', () =>
  new Response(getAddinIconPngBytes('32'), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
  })
);

app.get('/outlook-addin/icon-48.png', () =>
  new Response(getAddinIconPngBytes('48'), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
  })
);

app.get('/outlook-addin/icon-80.png', () =>
  new Response(getAddinIconPngBytes('80'), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
  })
);

app.get('/.well-known/microsoft-officeaddins-allowed.json', (c) =>
  c.json(generateOutlookWellKnownJson(getBaseUrl(c.req.url)), 200, {
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
  })
);

app.post('/api/outlook-addin/compose-signature', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    fromEmail?: string;
    toEmails?: string[];
    subject?: string;
    isReply?: boolean;
    ruleIdOverride?: string;
    clientPlatform?: string;
    clientVersion?: string;
    manifestVersion?: string;
  };
  const tenants = await d1ListTenants(c.env.DB);
  const primaryTenantId = tenants[0]?.id || 'tenant-northwind';
  const fromEmail = (body.fromEmail || '').trim().toLowerCase();
  const domain = fromEmail.split('@')[1] || '';
  const allUsers = await d1ListUsers(c.env.DB);
  const matchedUser = fromEmail ? allUsers.find((u) => u.email.trim().toLowerCase() === fromEmail) : undefined;
  const tenant =
    (domain ? tenants.find((t) => t.primaryDomain.toLowerCase() === domain) : null) ??
    (matchedUser?.tenantId ? tenants.find((t) => t.id === matchedUser.tenantId) : null) ??
    (!fromEmail || tenants.length === 1 ? tenants[0] ?? (await d1GetPrimaryTenant(c.env.DB)) : null);
  if (!tenant) {
    return c.json({
      insert: false,
      disableNative: false,
      ruleId: null,
      ruleName: null,
      html: '',
      plainText: '',
      matchedBy: 'none',
      reason: `No subscribed ZedTwo tenant found for domain ${domain || fromEmail}.`,
    });
  }
  const blockCheck = checkTenantBlocked(tenant, await d1GetPlatformSettings(c.env.DB));
  const effectiveTenant = blockCheck.blocked
    ? { ...tenant, isBlocked: true, blockedReason: blockCheck.reason }
    : tenant;
  const result = await resolveClientComposeSignature(
    {
      fromEmail: body.fromEmail || '',
      toEmails: body.toEmails ?? [],
      subject: body.subject,
      isReply: body.isReply,
      ruleIdOverride: body.ruleIdOverride,
      clientPlatform: body.clientPlatform,
      clientVersion: body.clientVersion,
      manifestVersion: body.manifestVersion,
      baseUrl: getBaseUrl(c.req.url),
    },
    {
      tenant: effectiveTenant,
      rules: filterRulesForTenant(await d1ListRules(c.env.DB), effectiveTenant, primaryTenantId),
      users: allUsers.filter((u) => userBelongsToTenant(u, effectiveTenant, primaryTenantId)),
      conditionals: (await d1ListConditionals(c.env.DB)).filter((cond) =>
        entityBelongsToTenant(cond, effectiveTenant.id, primaryTenantId)
      ),
    }
  );
  if (fromEmail) {
    await recordAddinComposeHeartbeat({
      fromEmail,
      clientPlatform: body.clientPlatform,
      clientVersion: body.clientVersion,
      manifestVersion: body.manifestVersion,
      tenants,
      saveTenant: (t) => d1SaveTenant(c.env.DB, t),
    });
  }
  const ua = c.req.header('user-agent') || '';
  const writeTrace = d1RecordAddinTelemetry(c.env.DB, {
    stage: 'compose_signature',
    platform: body.clientPlatform || (/iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : ''),
    userAgent: ua,
    detail: `insert=${result.insert} rule=${result.ruleName || 'none'} matchedBy=${result.matchedBy} ver=${body.manifestVersion || ''} rev=${result.ruleEditedAt || ''} len=${result.html.length}`,
  }).catch(() => {});
  try {
    c.executionCtx.waitUntil(writeTrace);
  } catch {}
  return c.json(result);
});

app.post('/api/outlook-addin/telemetry', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    stage?: string;
    platform?: string;
    detail?: string;
  };
  await d1RecordAddinTelemetry(c.env.DB, {
    stage: body.stage || 'client_event',
    platform: body.platform || '',
    userAgent: c.req.header('user-agent') || '',
    detail: body.detail || '',
  }).catch(() => {});
  return c.json({ ok: true });
});

app.get('/api/outlook-addin/telemetry', async (c) => {
  const events = await d1ListAddinTelemetry(c.env.DB);
  return c.json({ events });
});

// Serve static SPA assets
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
