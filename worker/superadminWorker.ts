import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  d1DeleteAuthSession,
  d1DeletePlatformAdmin,
  d1DeletePlatformSession,
  d1DeleteSubscriptionPlan,
  d1GetPlatformAdminByUsername,
  d1GetPlatformSession,
  d1GetPlatformSettings,
  d1ListAddinTelemetry,
  d1ListAllAuthSessions,
  d1ListAllOAuthConnections,
  d1ListPlatformAdmins,
  d1ListRules,
  d1ListSubscriptionOrders,
  d1ListSubscriptionPlans,
  d1ListTenants,
  d1ListUsers,
  d1SavePlatformAdmin,
  d1SavePlatformSession,
  d1SavePlatformSettings,
  d1SaveSubscriptionOrder,
  d1SaveSubscriptionPlan,
  d1SaveTenant,
  ensureD1Seeded,
  type D1DatabaseLike,
} from './dbD1.ts';
import {
  authenticateSuperadminRequest,
  handleSuperadminChangePassword,
  handleSuperadminChargeTenantBilling,
  handleSuperadminCreatePlan,
  handleSuperadminCreatePlatformAdmin,
  handleSuperadminCreateTenant,
  handleSuperadminLogin,
  handleSuperadminLogout,
  handleSuperadminOverview,
  handleSuperadminSessionGet,
  handleSuperadminSetTenantBlocked,
  handleSuperadminUpdateOrderStatus,
  handleSuperadminUpdatePlan,
  handleSuperadminUpdateTenant,
  isSuperadminRequestSecure,
  type SuperadminStorageAdapter,
} from '../server/services/superadminCore.ts';
import { toPublicPlatformAdmin } from '../server/services/superadminService.ts';
import type {
  PlatformSessionRecord,
  PlatformSettings,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../src/types/models.ts';

interface SuperadminBindings {
  DB: D1DatabaseLike;
  ASSETS: { fetch: (req: Request) => Promise<Response> };
}

type SuperadminVars = {
  superadminSession?: PlatformSessionRecord | null;
};

function createD1SuperadminAdapter(db: D1DatabaseLike): SuperadminStorageAdapter {
  return {
    listPlatformAdmins: () => d1ListPlatformAdmins(db),
    getPlatformAdminByUsername: (u) => d1GetPlatformAdminByUsername(db, u),
    savePlatformAdmin: (a) => d1SavePlatformAdmin(db, a),
    deletePlatformAdmin: (id) => d1DeletePlatformAdmin(db, id),
    savePlatformSession: (s) => d1SavePlatformSession(db, s),
    getPlatformSession: (id) => d1GetPlatformSession(db, id),
    deletePlatformSession: (id) => d1DeletePlatformSession(db, id),
    getPlatformSettings: () => d1GetPlatformSettings(db),
    savePlatformSettings: (st) => d1SavePlatformSettings(db, st),
    listTenants: () => d1ListTenants(db),
    saveTenant: (t) => d1SaveTenant(db, t),
    listUsers: () => d1ListUsers(db),
    listRules: () => d1ListRules(db),
    listSubscriptionPlans: () => d1ListSubscriptionPlans(db),
    saveSubscriptionPlan: (p) => d1SaveSubscriptionPlan(db, p),
    deleteSubscriptionPlan: (id) => d1DeleteSubscriptionPlan(db, id),
    listSubscriptionOrders: (tid) => d1ListSubscriptionOrders(db, tid),
    saveSubscriptionOrder: (o) => d1SaveSubscriptionOrder(db, o),
    listAllOAuthConnections: () => d1ListAllOAuthConnections(db),
    listAllAuthSessions: () => d1ListAllAuthSessions(db),
    deleteAuthSession: (id) => d1DeleteAuthSession(db, id),
    listAddinTelemetry: () => d1ListAddinTelemetry(db),
  };
}

const app = new Hono<{ Bindings: SuperadminBindings; Variables: SuperadminVars }>();

app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }));
app.use('/api/*', async (c, next) => {
  await ensureD1Seeded(c.env.DB);
  await next();
  try {
    c.res.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    c.res.headers.set('Pragma', 'no-cache');
  } catch {}
});

app.use('/api/superadmin/*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (
    path === '/api/superadmin/session' ||
    path === '/api/superadmin/login' ||
    path === '/api/superadmin/logout'
  ) {
    await next();
    return;
  }
  const adapters = createD1SuperadminAdapter(c.env.DB);
  const session = await authenticateSuperadminRequest(adapters, {
    cookie: c.req.header('cookie'),
    authorization: c.req.header('authorization'),
  });
  if (!session) {
    return c.json(
      { error: 'Platform Super Admin authentication required.', code: 'UNAUTHENTICATED' },
      401
    );
  }
  c.set('superadminSession', session);
  await next();
});

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'ZedTwo Platform Super Admin Console',
    timestamp: new Date().toISOString(),
  })
);

app.get('/api/superadmin/session', async (c) => {
  const result = await handleSuperadminSessionGet(createD1SuperadminAdapter(c.env.DB), {
    cookie: c.req.header('cookie'),
    authorization: c.req.header('authorization'),
  });
  return c.json(result);
});

app.post('/api/superadmin/login', async (c) => {
  const secure = isSuperadminRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
  const body = (await c.req.json().catch(() => ({}))) as { username?: string; password?: string };
  const result = await handleSuperadminLogin(createD1SuperadminAdapter(c.env.DB), body, secure);
  if (result.setCookie) c.header('Set-Cookie', result.setCookie);
  return c.json(result.json, result.status as 200 | 400 | 401);
});

app.post('/api/superadmin/logout', async (c) => {
  const secure = isSuperadminRequestSecure(c.req.url, c.req.header('x-forwarded-proto'));
  const result = await handleSuperadminLogout(
    createD1SuperadminAdapter(c.env.DB),
    { cookie: c.req.header('cookie'), authorization: c.req.header('authorization') },
    secure
  );
  c.header('Set-Cookie', result.setCookie);
  return c.json(result.json);
});

app.get('/api/superadmin/overview', async (c) =>
  c.json(await handleSuperadminOverview(createD1SuperadminAdapter(c.env.DB)))
);

app.post('/api/superadmin/tenants', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<Tenant>;
  const res = await handleSuperadminCreateTenant(createD1SuperadminAdapter(c.env.DB), body);
  return c.json(res.json, res.status as 201 | 400);
});

app.patch('/api/superadmin/tenants/:id', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<Tenant>;
  const res = await handleSuperadminUpdateTenant(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    body
  );
  return c.json(res.json, res.status as 200 | 404);
});

app.post('/api/superadmin/tenants/:id/block', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
  const res = await handleSuperadminSetTenantBlocked(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    true,
    body.reason
  );
  return c.json(res.json, res.status as 200 | 404);
});

app.post('/api/superadmin/tenants/:id/enable', async (c) => {
  const res = await handleSuperadminSetTenantBlocked(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    false
  );
  return c.json(res.json, res.status as 200 | 404);
});

app.post('/api/superadmin/tenants/:id/billing/charge', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Parameters<
    typeof handleSuperadminChargeTenantBilling
  >[2];
  const res = await handleSuperadminChargeTenantBilling(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    body
  );
  return c.json(res.json, res.status as 201 | 400 | 404);
});

app.patch('/api/superadmin/orders/:id', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { status: SubscriptionOrder['status'] };
  const res = await handleSuperadminUpdateOrderStatus(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    body.status
  );
  return c.json(res.json, res.status as 200 | 400 | 404);
});

app.post('/api/superadmin/plans', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<SubscriptionPlan>;
  const res = await handleSuperadminCreatePlan(createD1SuperadminAdapter(c.env.DB), body);
  return c.json(res.json, res.status as 201 | 400);
});

app.put('/api/superadmin/plans/:id', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<SubscriptionPlan>;
  const res = await handleSuperadminUpdatePlan(
    createD1SuperadminAdapter(c.env.DB),
    c.req.param('id'),
    body
  );
  return c.json(res.json, res.status as 200 | 404);
});

app.delete('/api/superadmin/plans/:id', async (c) => {
  const adapters = createD1SuperadminAdapter(c.env.DB);
  await adapters.deleteSubscriptionPlan(c.req.param('id'));
  return c.json({ ok: true, plans: await adapters.listSubscriptionPlans() });
});

app.put('/api/superadmin/settings', async (c) => {
  const adapters = createD1SuperadminAdapter(c.env.DB);
  const current = await adapters.getPlatformSettings();
  const patch = (await c.req.json().catch(() => ({}))) as Partial<PlatformSettings>;
  const saved = await adapters.savePlatformSettings({
    ...current,
    ...patch,
    id: 'global',
    billingCurrency: 'MVR',
  });
  return c.json({ settings: saved });
});

app.delete('/api/superadmin/sessions/:id', async (c) => {
  const adapters = createD1SuperadminAdapter(c.env.DB);
  await adapters.deleteAuthSession(c.req.param('id'));
  return c.json({ ok: true });
});

app.post('/api/superadmin/admins', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Parameters<
    typeof handleSuperadminCreatePlatformAdmin
  >[1];
  const res = await handleSuperadminCreatePlatformAdmin(createD1SuperadminAdapter(c.env.DB), body);
  return c.json(res.json, res.status as 201 | 400 | 409);
});

app.delete('/api/superadmin/admins/:id', async (c) => {
  const adapters = createD1SuperadminAdapter(c.env.DB);
  const session = c.get('superadminSession')!;
  if (session.adminId === c.req.param('id')) {
    return c.json({ error: 'Cannot delete the currently logged-in super admin.' }, 400);
  }
  await adapters.deletePlatformAdmin(c.req.param('id'));
  const all = await adapters.listPlatformAdmins();
  return c.json({ ok: true, admins: all.map(toPublicPlatformAdmin) });
});

app.post('/api/superadmin/change-password', async (c) => {
  const session = c.get('superadminSession')!;
  const body = (await c.req.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };
  const res = await handleSuperadminChangePassword(
    createD1SuperadminAdapter(c.env.DB),
    session,
    body
  );
  return c.json(res.json, res.status as 200 | 400 | 401 | 404);
});

app.all('*', async (c) => {
  // Dedicated Super Admin worker always serves superadmin.html as SPA fallback
  const url = new URL(c.req.url);
  if (url.pathname === '/' || !url.pathname.includes('.')) {
    const assetReq = new Request(new URL('/superadmin.html', url.origin).toString(), c.req.raw);
    return c.env.ASSETS.fetch(assetReq);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
