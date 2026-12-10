import { Router } from 'express';
import {
  deleteAuthSession,
  deletePlatformAdmin,
  deletePlatformSession,
  deleteSubscriptionPlan,
  getDb,
  getPlatformAdminByUsername,
  getPlatformSession,
  getPlatformSettings,
  listAddinTelemetry,
  listAllAuthSessions,
  listAllOAuthConnections,
  listPlatformAdmins,
  listRules,
  listSubscriptionOrders,
  listSubscriptionPlans,
  listTenants,
  listUsers,
  savePlatformAdmin,
  savePlatformSession,
  savePlatformSettings,
  saveSubscriptionOrder,
  saveSubscriptionPlan,
  saveTenant,
} from '../db.ts';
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
} from '../services/superadminCore.ts';
import { toPublicPlatformAdmin } from '../services/superadminService.ts';
import type {
  PlatformSessionRecord,
  PlatformSettings,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../../src/types/models.ts';

function createExpressSuperadminAdapter(): SuperadminStorageAdapter {
  const db = getDb();
  return {
    listPlatformAdmins: () => listPlatformAdmins(db),
    getPlatformAdminByUsername: (u) => getPlatformAdminByUsername(db, u),
    savePlatformAdmin: (a) => savePlatformAdmin(db, a),
    deletePlatformAdmin: (id) => deletePlatformAdmin(db, id),
    savePlatformSession: (s) => savePlatformSession(db, s),
    getPlatformSession: (id) => getPlatformSession(db, id),
    deletePlatformSession: (id) => deletePlatformSession(db, id),
    getPlatformSettings: () => getPlatformSettings(db),
    savePlatformSettings: (st) => savePlatformSettings(db, st),
    listTenants: () => listTenants(db),
    saveTenant: (t) => saveTenant(db, t),
    listUsers: () => listUsers(db),
    listRules: () => listRules(db),
    listSubscriptionPlans: () => listSubscriptionPlans(db),
    saveSubscriptionPlan: (p) => saveSubscriptionPlan(db, p),
    deleteSubscriptionPlan: (id) => deleteSubscriptionPlan(db, id),
    listSubscriptionOrders: (tid) => listSubscriptionOrders(db, tid),
    saveSubscriptionOrder: (o) => saveSubscriptionOrder(db, o),
    listAllOAuthConnections: () => listAllOAuthConnections(db),
    listAllAuthSessions: () => listAllAuthSessions(db),
    deleteAuthSession: (id) => deleteAuthSession(db, id),
    listAddinTelemetry: () => listAddinTelemetry(db),
  };
}

export const superadminRouter = Router();

superadminRouter.use('/superadmin', async (req, res, next) => {
  if (
    req.path === '/session' ||
    req.path === '/login' ||
    req.path === '/logout'
  ) {
    next();
    return;
  }
  const adapters = createExpressSuperadminAdapter();
  const session = await authenticateSuperadminRequest(adapters, {
    cookie: req.get('cookie'),
    authorization: req.get('authorization'),
  });
  if (!session) {
    res.status(401).json({ error: 'Platform Super Admin authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }
  res.locals.superadminSession = session;
  next();
});

superadminRouter.get('/superadmin/session', async (req, res) => {
  const result = await handleSuperadminSessionGet(createExpressSuperadminAdapter(), {
    cookie: req.get('cookie'),
    authorization: req.get('authorization'),
  });
  res.json(result);
});

superadminRouter.post('/superadmin/login', async (req, res) => {
  const secure = isSuperadminRequestSecure(
    `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    req.get('x-forwarded-proto')
  );
  const result = await handleSuperadminLogin(
    createExpressSuperadminAdapter(),
    (req.body ?? {}) as { username?: string; password?: string },
    secure
  );
  if (result.setCookie) res.setHeader('Set-Cookie', result.setCookie);
  res.status(result.status).json(result.json);
});

superadminRouter.post('/superadmin/logout', async (req, res) => {
  const secure = isSuperadminRequestSecure(
    `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    req.get('x-forwarded-proto')
  );
  const result = await handleSuperadminLogout(
    createExpressSuperadminAdapter(),
    { cookie: req.get('cookie'), authorization: req.get('authorization') },
    secure
  );
  res.setHeader('Set-Cookie', result.setCookie);
  res.status(result.status).json(result.json);
});

superadminRouter.get('/superadmin/overview', async (_req, res) => {
  res.json(await handleSuperadminOverview(createExpressSuperadminAdapter()));
});

superadminRouter.post('/superadmin/tenants', async (req, res) => {
  const result = await handleSuperadminCreateTenant(
    createExpressSuperadminAdapter(),
    (req.body ?? {}) as Partial<Tenant>
  );
  res.status(result.status).json(result.json);
});

superadminRouter.patch('/superadmin/tenants/:id', async (req, res) => {
  const result = await handleSuperadminUpdateTenant(
    createExpressSuperadminAdapter(),
    req.params.id,
    (req.body ?? {}) as Partial<Tenant>
  );
  res.status(result.status).json(result.json);
});

superadminRouter.post('/superadmin/tenants/:id/block', async (req, res) => {
  const body = (req.body ?? {}) as { reason?: string };
  const result = await handleSuperadminSetTenantBlocked(
    createExpressSuperadminAdapter(),
    req.params.id,
    true,
    body.reason
  );
  res.status(result.status).json(result.json);
});

superadminRouter.post('/superadmin/tenants/:id/enable', async (req, res) => {
  const result = await handleSuperadminSetTenantBlocked(
    createExpressSuperadminAdapter(),
    req.params.id,
    false
  );
  res.status(result.status).json(result.json);
});

superadminRouter.post('/superadmin/tenants/:id/billing/charge', async (req, res) => {
  const result = await handleSuperadminChargeTenantBilling(
    createExpressSuperadminAdapter(),
    req.params.id,
    (req.body ?? {}) as Parameters<typeof handleSuperadminChargeTenantBilling>[2]
  );
  res.status(result.status).json(result.json);
});

superadminRouter.patch('/superadmin/orders/:id', async (req, res) => {
  const body = (req.body ?? {}) as { status: SubscriptionOrder['status'] };
  const result = await handleSuperadminUpdateOrderStatus(
    createExpressSuperadminAdapter(),
    req.params.id,
    body.status
  );
  res.status(result.status).json(result.json);
});

superadminRouter.post('/superadmin/plans', async (req, res) => {
  const result = await handleSuperadminCreatePlan(
    createExpressSuperadminAdapter(),
    (req.body ?? {}) as Partial<SubscriptionPlan>
  );
  res.status(result.status).json(result.json);
});

superadminRouter.put('/superadmin/plans/:id', async (req, res) => {
  const result = await handleSuperadminUpdatePlan(
    createExpressSuperadminAdapter(),
    req.params.id,
    (req.body ?? {}) as Partial<SubscriptionPlan>
  );
  res.status(result.status).json(result.json);
});

superadminRouter.delete('/superadmin/plans/:id', async (req, res) => {
  const adapters = createExpressSuperadminAdapter();
  await adapters.deleteSubscriptionPlan(req.params.id);
  res.json({ ok: true, plans: await adapters.listSubscriptionPlans() });
});

superadminRouter.put('/superadmin/settings', async (req, res) => {
  const adapters = createExpressSuperadminAdapter();
  const current = await adapters.getPlatformSettings();
  const patch = (req.body ?? {}) as Partial<PlatformSettings>;
  const saved = await adapters.savePlatformSettings({
    ...current,
    ...patch,
    id: 'global',
    billingCurrency: 'MVR',
  });
  res.json({ settings: saved });
});

superadminRouter.delete('/superadmin/sessions/:id', async (req, res) => {
  const adapters = createExpressSuperadminAdapter();
  await adapters.deleteAuthSession(req.params.id);
  res.json({ ok: true });
});

superadminRouter.post('/superadmin/admins', async (req, res) => {
  const result = await handleSuperadminCreatePlatformAdmin(
    createExpressSuperadminAdapter(),
    (req.body ?? {}) as Parameters<typeof handleSuperadminCreatePlatformAdmin>[1]
  );
  res.status(result.status).json(result.json);
});

superadminRouter.delete('/superadmin/admins/:id', async (req, res) => {
  const adapters = createExpressSuperadminAdapter();
  const session = res.locals.superadminSession as PlatformSessionRecord;
  if (session.adminId === req.params.id) {
    res.status(400).json({ error: 'Cannot delete the currently logged-in super admin.' });
    return;
  }
  await adapters.deletePlatformAdmin(req.params.id);
  const all = await adapters.listPlatformAdmins();
  res.json({ ok: true, admins: all.map(toPublicPlatformAdmin) });
});

superadminRouter.post('/superadmin/change-password', async (req, res) => {
  const session = res.locals.superadminSession as PlatformSessionRecord;
  const result = await handleSuperadminChangePassword(
    createExpressSuperadminAdapter(),
    session,
    (req.body ?? {}) as { currentPassword?: string; newPassword?: string }
  );
  res.status(result.status).json(result.json);
});
