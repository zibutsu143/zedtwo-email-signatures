import { Router } from 'express';
import crypto from 'node:crypto';
import {
  deleteAdmin,
  deleteUser,
  getDb,
  getOAuthConnection,
  listAdmins,
  listConditionalPlaceholders,
  listRules,
  listTemplates,
  listTenants,
  listUsers,
  saveAdmin,
  saveOAuthConnection,
  saveRule,
  saveTenant,
  saveUser,
} from '../db.ts';
import { testSmtpConnection } from '../services/mailer.ts';
import { computeTenantLicenseSummary } from '../services/billingService.ts';
import {
  entityBelongsToTenant,
  filterRulesForTenant,
  resolveTenantContext,
  userBelongsToTenant,
} from '../services/tenantIsolation.ts';
import {
  performMicrosoftDirectorySync,
  provisionMicrosoft365Tenant,
  renderPowershellAddinDeployScript,
  verifyMicrosoftTenantSetup,
} from '../services/microsoftGraph.ts';
import { getNodeMicrosoftConfig } from './auth.ts';
import type { AdminMember, Tenant } from '../../src/types/models.ts';

export const tenantsRouter = Router();

tenantsRouter.get('/tenants', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const tenants = listTenants(db);
  const { tenant } = resolveTenantContext(tenants, session?.tenantId);
  res.json({ tenants: tenant ? [tenant] : [] });
});

tenantsRouter.post('/tenants', (req, res) => {
  const db = getDb();
  const body = req.body as Partial<Tenant>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: 'Tenant name is required' });
    return;
  }
  const existing = listTenants(db)[0];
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
      fromEmail: `signatures@${body.primaryDomain?.trim() || body.name.trim()}`,
    },
  };
  saveTenant(db, tenant);
  res.status(201).json({ tenant });
});

tenantsRouter.patch('/tenants/:id', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).json({ error: 'Tenant not found' });
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const patch = req.body as Partial<Tenant>;
  const usersCount = listUsers(db).filter((u) =>
    userBelongsToTenant(u, current, primaryTenantId)
  ).length;
  const merged: Tenant = {
    ...current,
    ...patch,
    outlookAddin: patch.outlookAddin ? { ...current.outlookAddin, ...patch.outlookAddin } : current.outlookAddin,
    smtp: patch.smtp ? { ...current.smtp, ...patch.smtp } : current.smtp,
  };
  const summary = computeTenantLicenseSummary(merged, usersCount);
  merged.licenseWarning = summary.overLimit ? summary.warningMessage : null;
  saveTenant(db, merged);
  res.json({ tenant: merged, licenseSummary: summary });
});

tenantsRouter.post('/tenants/:id/sync-directory', async (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).json({ error: 'Tenant not found' });
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  try {
    const body = (req.body ?? {}) as { replaceDemoUsers?: boolean; preferAppOnly?: boolean };
    const result = await performMicrosoftDirectorySync({
      config: getNodeMicrosoftConfig(),
      tenant: current,
      replaceDemoUsers: Boolean(body.replaceDemoUsers),
      preferAppOnly: Boolean(body.preferAppOnly),
      adapters: {
        listUsers: () => listUsers(db),
        saveUser: (u) => saveUser(db, u),
        deleteUser: (id) => deleteUser(db, id),
        saveTenant: (t) => saveTenant(db, t),
        getConnection: () => getOAuthConnection(db, current.id),
        saveConnection: (c) => saveOAuthConnection(db, c),
      },
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Directory synchronization failed';
    res.status(502).json({ error: message });
  }
});

tenantsRouter.post('/tenants/:id/provision', async (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).json({ error: 'Tenant not found' });
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  try {
    const body = (req.body ?? {}) as { preferAppOnly?: boolean };
    const conn = getOAuthConnection(db, current.id);
    const result = await provisionMicrosoft365Tenant({
      config: getNodeMicrosoftConfig(),
      tenant: current,
      isPrimaryTenant: tenants[0]?.id === current.id,
      preferAppOnly: Boolean(body.preferAppOnly),
      adminEmail: conn?.accountEmail,
      adminName: conn?.accountName,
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
        getConnection: () => getOAuthConnection(db, current.id),
        saveConnection: (c) => saveOAuthConnection(db, c),
      },
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tenant provisioning failed';
    res.status(502).json({ error: message });
  }
});

tenantsRouter.post('/tenants/:id/verify-provisioning', async (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).json({ error: 'Tenant not found' });
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const report = await verifyMicrosoftTenantSetup({
    config: getNodeMicrosoftConfig(),
    tenant: current,
    connection: getOAuthConnection(db, current.id),
    rules: filterRulesForTenant(listRules(db), current, primaryTenantId),
    users: listUsers(db).filter((u) => userBelongsToTenant(u, current, primaryTenantId)),
    conditionals: listConditionalPlaceholders(db).filter((c) =>
      entityBelongsToTenant(c, current.id, primaryTenantId)
    ),
    baseUrl,
  });
  res.json(report);
});

tenantsRouter.get('/tenants/:id/deploy-addin.ps1', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).send('Tenant not found');
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).send('Access denied for this tenant.');
    return;
  }
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const script = renderPowershellAddinDeployScript({
    baseUrl,
    organizationDomain: current.primaryDomain,
    tenantName: current.name,
  });
  const slug = current.primaryDomain.replace(/[^a-z0-9.-]/gi, '-');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="deploy-zedtwo-m365-${slug}.ps1"`);
  res.send(script);
});

tenantsRouter.post('/tenants/:id/test-smtp', async (req, res) => {
  const db = getDb();
  const current = listTenants(db).find((t) => t.id === req.params.id);
  const smtp = req.body?.smtp ?? current?.smtp;
  if (!smtp) {
    res.status(400).json({ ok: false, message: 'SMTP config missing' });
    return;
  }
  const result = await testSmtpConnection(smtp);
  res.json(result);
});

tenantsRouter.get('/admins', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  res.json({
    admins: listAdmins(db).filter((a) => entityBelongsToTenant(a, tenant.id, primaryTenantId)),
  });
});

tenantsRouter.post('/admins', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant } = resolveTenantContext(listTenants(db), session?.tenantId);
  const body = req.body as Partial<AdminMember>;
  if (!body.email?.trim()) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }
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
  saveAdmin(db, admin);
  res.status(201).json({ admin });
});

tenantsRouter.patch('/admins/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = listAdmins(db).find(
    (a) => a.id === req.params.id && entityBelongsToTenant(a, tenant.id, primaryTenantId)
  );
  if (!existing) {
    res.status(404).json({ error: 'Admin not found' });
    return;
  }
  const updated = { ...existing, ...(req.body as Partial<AdminMember>), tenantId: tenant.id };
  saveAdmin(db, updated);
  res.json({ admin: updated });
});

tenantsRouter.delete('/admins/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = listAdmins(db).find(
    (a) => a.id === req.params.id && entityBelongsToTenant(a, tenant.id, primaryTenantId)
  );
  if (!existing) {
    res.status(404).json({ error: 'Admin not found' });
    return;
  }
  deleteAdmin(db, req.params.id);
  res.json({ ok: true });
});
