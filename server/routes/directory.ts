import { Router } from 'express';
import crypto from 'node:crypto';
import {
  deleteUser,
  getDb,
  getOAuthConnection,
  getPrimaryTenant,
  listAttributes,
  listTenants,
  listUsers,
  saveAttribute,
  saveOAuthConnection,
  saveTenant,
  saveUser,
} from '../db.ts';
import { performMicrosoftDirectorySync } from '../services/microsoftGraph.ts';
import {
  checkCanAddDirectoryUsers,
  computeTenantLicenseSummary,
} from '../services/billingService.ts';
import { resolveTenantContext, userBelongsToTenant } from '../services/tenantIsolation.ts';
import { getNodeMicrosoftConfig } from './auth.ts';
import type { AttributeConfig, DirectoryUser } from '../../src/types/models.ts';

export const directoryRouter = Router();

directoryRouter.post('/directory/sync', async (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant } = resolveTenantContext(listTenants(db), session?.tenantId);
  const body = (req.body ?? {}) as {
    tenantId?: string;
    replaceDemoUsers?: boolean;
    preferAppOnly?: boolean;
  };
  if (body.tenantId && body.tenantId !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const tenant = activeTenant;
  try {
    const result = await performMicrosoftDirectorySync({
      config: getNodeMicrosoftConfig(),
      tenant,
      replaceDemoUsers: Boolean(body.replaceDemoUsers),
      preferAppOnly: Boolean(body.preferAppOnly),
      adapters: {
        listUsers: () => listUsers(db),
        saveUser: (u) => saveUser(db, u),
        deleteUser: (id) => deleteUser(db, id),
        saveTenant: (t) => saveTenant(db, t),
        getConnection: () => getOAuthConnection(db, tenant.id),
        saveConnection: (c) => saveOAuthConnection(db, c),
      },
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microsoft Graph directory sync failed';
    res.status(502).json({ error: message });
  }
});

directoryRouter.get('/directory/users', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const groups = Array.from(new Set(users.flatMap((u) => u.groups))).sort();
  const licenseSummary = computeTenantLicenseSummary(tenant, users.length);
  res.json({ users, groups, licenseSummary });
});

directoryRouter.post('/directory/users', (req, res) => {
  const db = getDb();
  const body = req.body as Partial<DirectoryUser> & { tenantId?: string };
  if (!body.email?.trim()) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  if (body.tenantId && body.tenantId !== tenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const existingUsers = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const limitCheck = checkCanAddDirectoryUsers({
    tenant,
    existingUsers,
    incomingEmails: [body.email.trim()],
  });
  if (!limitCheck.allowed) {
    res.status(limitCheck.status).json({
      error: limitCheck.error,
      code: limitCheck.code,
      licenseSummary: limitCheck.licenseSummary,
    });
    return;
  }
  const first = body.firstName?.trim() || '';
  const last = body.lastName?.trim() || '';
  const display = body.displayName?.trim() || `${first} ${last}`.trim() || body.email.split('@')[0];
  const initials =
    body.initials?.trim() ||
    `${first[0] ?? display[0] ?? 'U'}${last[0] ?? ''}`.toUpperCase();
  const avatarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84"><rect width="84" height="84" rx="8" fill="#4a89dc"/><text x="42" y="50" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="bold" fill="#ffffff">${initials}</text></svg>`;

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
  saveUser(db, user);
  const updatedUsers = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const nextSummary = computeTenantLicenseSummary(tenant, updatedUsers.length);
  saveTenant(db, {
    ...tenant,
    licensesUsed: updatedUsers.length,
    licenseWarning: nextSummary.warningMessage,
  });
  res.status(201).json({ user, licenseSummary: nextSummary });
});

directoryRouter.put('/directory/users/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = listUsers(db).find(
    (u) => u.id === req.params.id && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const patch = req.body as Partial<DirectoryUser>;
  const updated: DirectoryUser = {
    ...existing,
    ...patch,
    id: existing.id,
    tenantId: tenant.id,
    customAttributes: { ...existing.customAttributes, ...(patch.customAttributes ?? {}) },
    codeTwoAttributes: { ...existing.codeTwoAttributes, ...(patch.codeTwoAttributes ?? {}) },
  };
  saveUser(db, updated);
  res.json({ user: updated });
});

directoryRouter.patch('/directory/my-info/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = listUsers(db).find(
    (u) => u.id === req.params.id && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const attrs = listAttributes(db);
  const editableKeys = new Set(attrs.filter((a) => a.editable).map((a) => a.key));
  const payload = req.body as {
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
      if (editableKeys.has(k)) {
        next.codeTwoAttributes[k] = v;
      }
    }
  }
  if (typeof payload.photoUrl === 'string') {
    next.photoUrl = payload.photoUrl;
  }
  if (typeof payload.preferredOutlookSignatureId === 'string') {
    next.preferredOutlookSignatureId = payload.preferredOutlookSignatureId;
  }
  saveUser(db, next);
  res.json({ user: next });
});

directoryRouter.delete('/directory/users/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const target = listUsers(db).find(
    (u) => u.id === req.params.id && userBelongsToTenant(u, tenant, primaryTenantId)
  );
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  deleteUser(db, req.params.id);
  const remaining = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const nextSummary = computeTenantLicenseSummary(tenant, remaining.length);
  saveTenant(db, {
    ...tenant,
    licensesUsed: remaining.length,
    licenseWarning: nextSummary.overLimit ? nextSummary.warningMessage : null,
  });
  res.json({ ok: true, licenseSummary: nextSummary });
});

directoryRouter.get('/directory/attributes', (_req, res) => {
  const db = getDb();
  res.json({ attributes: listAttributes(db) });
});

directoryRouter.post('/directory/attributes', (req, res) => {
  const db = getDb();
  const body = req.body as Partial<AttributeConfig>;
  const rawKey = body.key?.trim().replace(/[^a-zA-Z0-9_]/g, '') || '';
  if (!rawKey) {
    res.status(400).json({ error: 'Attribute key is required' });
    return;
  }
  const attr: AttributeConfig = {
    key: rawKey,
    label: body.label?.trim() || rawKey,
    source: 'codetwo',
    placeholderTag: `{ZedTwo.${rawKey}}`,
    visible: body.visible ?? true,
    editable: body.editable ?? true,
    defaultValue: body.defaultValue ?? '',
  };
  saveAttribute(db, attr);
  res.status(201).json({ attribute: attr, attributes: listAttributes(db) });
});

directoryRouter.patch('/directory/attributes/:key', (req, res) => {
  const db = getDb();
  const existing = listAttributes(db).find((a) => a.key === req.params.key);
  if (!existing) {
    res.status(404).json({ error: 'Attribute not found' });
    return;
  }
  const updated = { ...existing, ...(req.body as Partial<AttributeConfig>), key: existing.key };
  saveAttribute(db, updated);
  res.json({ attribute: updated });
});

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replaceAll('"', '""')}"`;
  }
  return val;
}

directoryRouter.get('/directory/export.csv', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const codeTwoAttrs = listAttributes(db)
    .filter((a) => a.source === 'codetwo')
    .map((a) => a.key);
  const baseCols = [
    'email',
    'firstName',
    'lastName',
    'displayName',
    'title',
    'department',
    'company',
    'office',
    'phone',
    'mobile',
    'street',
    'city',
    'state',
    'postalCode',
    'country',
    'webPage',
  ];
  const headers = [...baseCols, ...codeTwoAttrs.map((k) => `ZedTwo.${k}`)];
  const lines = [headers.join(',')];
  for (const u of users) {
    const row = [
      ...baseCols.map((c) => escapeCsvCell(String((u as unknown as Record<string, unknown>)[c] ?? ''))),
      ...codeTwoAttrs.map((k) => escapeCsvCell(u.codeTwoAttributes[k] ?? '')),
    ];
    lines.push(row.join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="zedtwo-directory-attributes.csv"');
  res.send(lines.join('\n'));
});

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

directoryRouter.post('/directory/import.csv', (req, res) => {
  const db = getDb();
  const { csvText, mode } = req.body as { csvText: string; mode: 'selective' | 'overwrite' };
  if (!csvText?.trim()) {
    res.status(400).json({ error: 'csvText is required' });
    return;
  }
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    res.status(400).json({ error: 'CSV must include header row and at least 1 data row' });
    return;
  }
  const headers = parseCsvLine(lines[0]);
  const emailIdx = headers.findIndex((h) => h.trim().toLowerCase() === 'email');
  if (emailIdx === -1) {
    res.status(400).json({ error: 'CSV must include an "email" column' });
    return;
  }
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existingUsers = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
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
    saveUser(db, copy);
    updatedCount += 1;
  }

  res.json({
    updatedCount,
    users: listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId)),
  });
});
