import type {
  AddinTelemetryEvent,
  AuthSessionRecord,
  DirectoryUser,
  OAuthConnectionRecord,
  PlatformAdminPublic,
  PlatformAdminRecord,
  PlatformSessionRecord,
  PlatformSettings,
  SignatureRule,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../../src/types/models.ts';
import { getOrderAmountMvr, PLATFORM_CURRENCY } from '../../src/utils/currency.ts';
import {
  buildSubscriptionOrderRecord,
  computeTenantLicenseSummary,
  validateSeatsForPlan,
} from './billingService.ts';
import { userBelongsToTenant, filterRulesForTenant } from './tenantIsolation.ts';
import {
  buildClearSuperadminCookieHeader,
  buildSuperadminCookieHeader,
  createPlatformSessionRecord,
  extractSuperadminSessionId,
  hashPlatformPassword,
  toPublicPlatformAdmin,
  verifyPlatformPassword,
} from './superadminService.ts';

export interface SuperadminStorageAdapter {
  listPlatformAdmins: () => Promise<PlatformAdminRecord[]> | PlatformAdminRecord[];
  getPlatformAdminByUsername: (
    username: string
  ) => Promise<PlatformAdminRecord | null> | PlatformAdminRecord | null;
  savePlatformAdmin: (admin: PlatformAdminRecord) => Promise<unknown> | unknown;
  deletePlatformAdmin: (id: string) => Promise<void> | void;
  savePlatformSession: (session: PlatformSessionRecord) => Promise<unknown> | unknown;
  getPlatformSession: (id: string) => Promise<PlatformSessionRecord | null> | PlatformSessionRecord | null;
  deletePlatformSession: (id: string) => Promise<void> | void;
  getPlatformSettings: () => Promise<PlatformSettings> | PlatformSettings;
  savePlatformSettings: (settings: PlatformSettings) => Promise<PlatformSettings> | PlatformSettings;
  listTenants: () => Promise<Tenant[]> | Tenant[];
  saveTenant: (tenant: Tenant) => Promise<unknown> | unknown;
  listUsers: () => Promise<DirectoryUser[]> | DirectoryUser[];
  listRules: () => Promise<SignatureRule[]> | SignatureRule[];
  listSubscriptionPlans: () => Promise<SubscriptionPlan[]> | SubscriptionPlan[];
  saveSubscriptionPlan: (plan: SubscriptionPlan) => Promise<unknown> | unknown;
  deleteSubscriptionPlan: (id: string) => Promise<void> | void;
  listSubscriptionOrders: (tenantId?: string) => Promise<SubscriptionOrder[]> | SubscriptionOrder[];
  saveSubscriptionOrder: (order: SubscriptionOrder) => Promise<unknown> | unknown;
  listAllOAuthConnections: () => Promise<OAuthConnectionRecord[]> | OAuthConnectionRecord[];
  listAllAuthSessions: () => Promise<AuthSessionRecord[]> | AuthSessionRecord[];
  deleteAuthSession: (id: string) => Promise<void> | void;
  listAddinTelemetry: () => Promise<AddinTelemetryEvent[]> | AddinTelemetryEvent[];
}

export function isSuperadminRequestSecure(reqUrl: string, forwardedProto?: string | null): boolean {
  if (forwardedProto?.split(',')[0]?.trim().toLowerCase() === 'https') return true;
  try {
    return new URL(reqUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function authenticateSuperadminRequest(
  adapters: SuperadminStorageAdapter,
  headers: { cookie?: string | null; authorization?: string | null }
): Promise<PlatformSessionRecord | null> {
  const sid = extractSuperadminSessionId({
    cookieHeader: headers.cookie,
    authHeader: headers.authorization,
  });
  if (!sid) return null;
  return adapters.getPlatformSession(sid);
}

export async function handleSuperadminSessionGet(
  adapters: SuperadminStorageAdapter,
  headers: { cookie?: string | null; authorization?: string | null }
) {
  const session = await authenticateSuperadminRequest(adapters, headers);
  const settings = await adapters.getPlatformSettings();
  if (!session) {
    return {
      authenticated: false,
      admin: null,
      platformName: settings.platformName,
    };
  }
  return {
    authenticated: true,
    admin: session,
    platformName: settings.platformName,
  };
}

export async function handleSuperadminLogin(
  adapters: SuperadminStorageAdapter,
  body: { username?: string; password?: string },
  secure: boolean
): Promise<{ status: number; json: Record<string, unknown>; setCookie?: string }> {
  const username = body.username?.trim().toLowerCase() || '';
  const password = body.password ?? '';
  if (!username || !password) {
    return { status: 400, json: { error: 'Username and password are required.' } };
  }
  const admin = await adapters.getPlatformAdminByUsername(username);
  if (!admin || !admin.active) {
    return { status: 401, json: { error: 'Invalid super admin credentials.' } };
  }
  const valid = await verifyPlatformPassword(password, admin.passwordHash);
  if (!valid) {
    return { status: 401, json: { error: 'Invalid super admin credentials.' } };
  }

  const nowIso = new Date().toISOString();
  await adapters.savePlatformAdmin({ ...admin, lastLoginAt: nowIso, updatedAt: nowIso });
  const session = createPlatformSessionRecord(admin);
  await adapters.savePlatformSession(session);

  return {
    status: 200,
    json: {
      authenticated: true,
      admin: toPublicPlatformAdmin({ ...admin, lastLoginAt: nowIso }),
      session,
    },
    setCookie: buildSuperadminCookieHeader(session.id, secure),
  };
}

export async function handleSuperadminLogout(
  adapters: SuperadminStorageAdapter,
  headers: { cookie?: string | null; authorization?: string | null },
  secure: boolean
) {
  const sid = extractSuperadminSessionId({
    cookieHeader: headers.cookie,
    authHeader: headers.authorization,
  });
  if (sid) await adapters.deletePlatformSession(sid);
  return {
    status: 200,
    json: { ok: true },
    setCookie: buildClearSuperadminCookieHeader(secure),
  };
}

export async function handleSuperadminOverview(adapters: SuperadminStorageAdapter) {
  const [
    tenants,
    users,
    rules,
    plans,
    orders,
    oauthConnections,
    activeSessions,
    telemetry,
    platformAdmins,
    settings,
  ] = await Promise.all([
    adapters.listTenants(),
    adapters.listUsers(),
    adapters.listRules(),
    adapters.listSubscriptionPlans(),
    adapters.listSubscriptionOrders(),
    adapters.listAllOAuthConnections(),
    adapters.listAllAuthSessions(),
    adapters.listAddinTelemetry(),
    adapters.listPlatformAdmins(),
    adapters.getPlatformSettings(),
  ]);

  const primaryTenantId = tenants[0]?.id || 'tenant-northwind';
  const connByTenant = new Map(oauthConnections.map((c) => [c.tenantId, c]));

  const enrichedTenants = tenants.map((t) => {
    const scopedUsers = users.filter((u) => userBelongsToTenant(u, t, primaryTenantId));
    const scopedRules = filterRulesForTenant(rules, t, primaryTenantId);
    const licenseSummary = computeTenantLicenseSummary(t, scopedUsers.length);
    const conn = connByTenant.get(t.id) ?? null;
    const tenantOrders = orders.filter((o) => o.tenantId === t.id);
    const totalPaidMvr = tenantOrders
      .filter((o) => o.status === 'paid')
      .reduce((sum, o) => sum + getOrderAmountMvr(o), 0);
    return {
      ...t,
      licensesUsed: scopedUsers.length,
      licenseSummary,
      ruleCount: scopedRules.length,
      totalPaidMvr: Number(totalPaidMvr.toFixed(2)),
      orderCount: tenantOrders.length,
      oauthAccountEmail: conn?.accountEmail ?? null,
      oauthConnected: Boolean(conn?.accessToken || t.m365Provisioning?.oauthConnected),
    };
  });

  const paidRevenueMvr = Number(
    orders
      .filter((o) => o.status === 'paid')
      .reduce((sum, o) => sum + getOrderAmountMvr(o), 0)
      .toFixed(2)
  );
  const blockedCount = tenants.filter((t) => t.isBlocked).length;
  const activeCount = tenants.filter((t) => !t.isBlocked && t.subscriptionStatus === 'Active').length;
  const totalSeatsPurchased = tenants.reduce((s, t) => s + (Number(t.licensesTotal) || 0), 0);
  const totalSeatsUsed = enrichedTenants.reduce((s, t) => s + t.licensesUsed, 0);

  return {
    kpis: {
      totalTenants: tenants.length,
      activeTenants: activeCount,
      blockedTenants: blockedCount,
      totalSeatsPurchased,
      totalSeatsUsed,
      paidRevenueMvr,
      totalOrders: orders.length,
      activeUserSessions: activeSessions.length,
    },
    tenants: enrichedTenants,
    plans,
    orders,
    activeSessions,
    telemetry,
    admins: platformAdmins.map(toPublicPlatformAdmin),
    settings: { ...settings, billingCurrency: PLATFORM_CURRENCY },
  };
}

export async function handleSuperadminCreateTenant(
  adapters: SuperadminStorageAdapter,
  body: Partial<Tenant>
) {
  if (!body.name?.trim()) {
    return { status: 400, json: { error: 'Tenant name is required.' } };
  }
  const existing = (await adapters.listTenants())[0];
  const domain = body.primaryDomain?.trim().toLowerCase() || `${body.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
  const tenant: Tenant = {
    id: body.id?.trim() || `tenant-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    primaryDomain: domain,
    msTenantId: body.msTenantId?.trim() || undefined,
    region: body.region || 'US East (Virginia)',
    plan: body.plan || 'Enterprise Annual',
    planId: body.planId || 'plan-enterprise',
    billingCycle: body.billingCycle || 'annual',
    billingEmail: body.billingEmail?.trim() || `billing@${domain}`,
    subscriptionStatus: body.subscriptionStatus || 'Trial (14 days left)',
    licensesTotal: Math.max(1, Number(body.licensesTotal) || 25),
    licensesUsed: 0,
    signatureMode: body.signatureMode || 'combo',
    autoresponderEnabled: body.autoresponderEnabled ?? true,
    surveysEnabled: body.surveysEnabled ?? true,
    sentItemsUpdateEnabled: body.sentItemsUpdateEnabled ?? true,
    lastEntraSyncAt: new Date().toISOString(),
    isBlocked: Boolean(body.isBlocked),
    blockedReason: body.isBlocked ? body.blockedReason || 'Created in blocked state' : null,
    blockedAt: body.isBlocked ? new Date().toISOString() : null,
    outlookAddin: existing?.outlookAddin ?? {
      mobileEnabled: true,
      disableNativeSignatures: true,
      matchFromAddress: true,
      allowPreferredSignature: true,
      allowSwitchCloudOutlook: true,
      hideUserInfoLink: false,
      composeNotifications: true,
    },
    smtp: body.smtp ?? {
      enabled: false,
      host: 'smtp.mailprovider.example',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      fromName: body.name.trim(),
      fromEmail: `signatures@${domain}`,
    },
  };
  await adapters.saveTenant(tenant);
  return { status: 201, json: { tenant } };
}

export async function handleSuperadminUpdateTenant(
  adapters: SuperadminStorageAdapter,
  tenantId: string,
  patch: Partial<Tenant>
) {
  const tenants = await adapters.listTenants();
  const current = tenants.find((t) => t.id === tenantId);
  if (!current) return { status: 404, json: { error: 'Tenant not found.' } };
  const primaryId = tenants[0]?.id || 'tenant-northwind';
  const usersCount = (await adapters.listUsers()).filter((u) =>
    userBelongsToTenant(u, current, primaryId)
  ).length;
  const updated: Tenant = {
    ...current,
    ...patch,
    id: current.id,
    outlookAddin: patch.outlookAddin
      ? { ...current.outlookAddin, ...patch.outlookAddin }
      : current.outlookAddin,
    smtp: patch.smtp ? { ...current.smtp, ...patch.smtp } : current.smtp,
  };
  const summary = computeTenantLicenseSummary(updated, usersCount);
  updated.licensesUsed = usersCount;
  updated.licenseWarning = summary.overLimit ? summary.warningMessage : null;
  await adapters.saveTenant(updated);
  return { status: 200, json: { tenant: updated, licenseSummary: summary } };
}

export async function handleSuperadminSetTenantBlocked(
  adapters: SuperadminStorageAdapter,
  tenantId: string,
  blocked: boolean,
  reason?: string
) {
  const tenants = await adapters.listTenants();
  const current = tenants.find((t) => t.id === tenantId);
  if (!current) return { status: 404, json: { error: 'Tenant not found.' } };
  const updated: Tenant = {
    ...current,
    isBlocked: blocked,
    blockedReason: blocked ? reason?.trim() || 'Suspended by platform administrator.' : null,
    blockedAt: blocked ? new Date().toISOString() : null,
  };
  await adapters.saveTenant(updated);
  return { status: 200, json: { tenant: updated } };
}

export async function handleSuperadminChargeTenantBilling(
  adapters: SuperadminStorageAdapter,
  tenantId: string,
  body: {
    planId?: string;
    billingCycle?: 'monthly' | 'annual';
    seats?: number;
    startAsTrial?: boolean;
    paymentMethod?: string;
    buyerEmail?: string;
    buyerName?: string;
    paymentStatus?: SubscriptionOrder['status'];
  }
) {
  const tenants = await adapters.listTenants();
  const current = tenants.find((t) => t.id === tenantId);
  if (!current) return { status: 404, json: { error: 'Tenant not found.' } };
  const plans = await adapters.listSubscriptionPlans();
  const plan = plans.find((p) => p.id === body.planId) ?? plans[0];
  if (!plan) return { status: 400, json: { error: 'Subscription plan not found.' } };

  const requestedSeats = Number(body.seats) || Math.max(current.licensesTotal, plan.minSeats);
  const seatCheck = validateSeatsForPlan(plan, requestedSeats);
  if (!seatCheck.valid) return { status: 400, json: { error: seatCheck.error } };

  const primaryId = tenants[0]?.id || 'tenant-northwind';
  const usersCount = (await adapters.listUsers()).filter((u) =>
    userBelongsToTenant(u, current, primaryId)
  ).length;
  const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'annual';

  const { order, updatedTenant } = buildSubscriptionOrderRecord({
    id: `ord-${Date.now()}-${globalThis.crypto.randomUUID().slice(0, 6)}`,
    tenant: { ...current, licensesUsed: usersCount },
    plan,
    billingCycle,
    seats: seatCheck.normalizedSeats,
    startAsTrial: Boolean(body.startAsTrial),
    paymentMethod: body.paymentMethod?.trim() || 'Platform Admin Invoice / Wire',
    buyerEmail: body.buyerEmail?.trim() || current.billingEmail || `billing@${current.primaryDomain}`,
    buyerName: body.buyerName?.trim() || current.name,
  });

  if (body.paymentStatus) {
    order.status = body.paymentStatus;
  }
  await adapters.saveTenant(updatedTenant);
  await adapters.saveSubscriptionOrder(order);
  return {
    status: 201,
    json: {
      tenant: updatedTenant,
      order,
      licenseSummary: computeTenantLicenseSummary(updatedTenant, usersCount),
    },
  };
}

export async function handleSuperadminUpdateOrderStatus(
  adapters: SuperadminStorageAdapter,
  orderId: string,
  status: SubscriptionOrder['status']
) {
  const valid: SubscriptionOrder['status'][] = ['paid', 'trial', 'pending', 'failed', 'refunded'];
  if (!valid.includes(status)) {
    return { status: 400, json: { error: 'Invalid payment status.' } };
  }
  const orders = await adapters.listSubscriptionOrders();
  const target = orders.find((o) => o.id === orderId);
  if (!target) return { status: 404, json: { error: 'Payment order not found.' } };
  const updated: SubscriptionOrder = { ...target, status };
  await adapters.saveSubscriptionOrder(updated);
  return { status: 200, json: { order: updated } };
}

export async function handleSuperadminCreatePlan(
  adapters: SuperadminStorageAdapter,
  body: Partial<SubscriptionPlan>
) {
  if (!body.name?.trim()) return { status: 400, json: { error: 'Plan name is required.' } };
  const pricePerSeatMonthly = Math.max(0, Number(body.pricePerSeatMonthly) || 0);
  const minSeats = Math.max(1, Math.floor(Number(body.minSeats) || 1));
  const maxSeats = Math.max(minSeats, Math.floor(Number(body.maxSeats) || 1000));
  const plan: SubscriptionPlan = {
    id: body.id?.trim() || `plan-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    tagline: body.tagline?.trim() || 'Platform subscription plan',
    description: body.description?.trim() || 'Configured in ZedTwo Super Admin Console.',
    pricePerSeatMonthly,
    annualDiscountPercent: Math.min(80, Math.max(0, Number(body.annualDiscountPercent) || 0)),
    minSeats,
    maxSeats,
    trialDays: Math.max(0, Math.floor(Number(body.trialDays) || 0)),
    features:
      Array.isArray(body.features) && body.features.length
        ? body.features.map((f) => String(f).trim()).filter(Boolean)
        : ['Microsoft 365 SSO', 'Client & Cloud Email Signatures'],
    isPublic: body.isPublic ?? true,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };
  await adapters.saveSubscriptionPlan(plan);
  return { status: 201, json: { plan, plans: await adapters.listSubscriptionPlans() } };
}

export async function handleSuperadminUpdatePlan(
  adapters: SuperadminStorageAdapter,
  planId: string,
  body: Partial<SubscriptionPlan>
) {
  const existing = (await adapters.listSubscriptionPlans()).find((p) => p.id === planId);
  if (!existing) return { status: 404, json: { error: 'Subscription plan not found.' } };
  const minSeats =
    body.minSeats !== undefined ? Math.max(1, Math.floor(Number(body.minSeats) || 1)) : existing.minSeats;
  const maxSeats =
    body.maxSeats !== undefined ? Math.max(minSeats, Math.floor(Number(body.maxSeats) || minSeats)) : existing.maxSeats;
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
  await adapters.saveSubscriptionPlan(updated);
  return { status: 200, json: { plan: updated, plans: await adapters.listSubscriptionPlans() } };
}

export async function handleSuperadminCreatePlatformAdmin(
  adapters: SuperadminStorageAdapter,
  body: {
    username?: string;
    password?: string;
    displayName?: string;
    email?: string;
    role?: PlatformAdminRecord['role'];
  }
) {
  const username = body.username?.trim().toLowerCase() || '';
  const password = body.password || '';
  if (!username || password.length < 4) {
    return {
      status: 400,
      json: { error: 'Username and password (at least 4 characters) are required.' },
    };
  }
  const existing = await adapters.getPlatformAdminByUsername(username);
  if (existing) {
    return { status: 409, json: { error: `Platform user "${username}" already exists.` } };
  }
  const now = new Date().toISOString();
  const record: PlatformAdminRecord = {
    id: `sup-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    username,
    displayName: body.displayName?.trim() || username,
    email: body.email?.trim() || `${username}@zedtwo.local`,
    role: body.role || 'Super Admin',
    passwordHash: await hashPlatformPassword(password),
    active: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await adapters.savePlatformAdmin(record);
  const all = await adapters.listPlatformAdmins();
  return {
    status: 201,
    json: { admin: toPublicPlatformAdmin(record), admins: all.map(toPublicPlatformAdmin) },
  };
}

export async function handleSuperadminChangePassword(
  adapters: SuperadminStorageAdapter,
  session: PlatformSessionRecord,
  body: { currentPassword?: string; newPassword?: string }
) {
  const current = await adapters.getPlatformAdminByUsername(session.username);
  if (!current) return { status: 404, json: { error: 'Platform admin record not found.' } };
  if (!body.currentPassword || !body.newPassword || body.newPassword.length < 4) {
    return {
      status: 400,
      json: { error: 'Current password and new password (min 4 chars) are required.' },
    };
  }
  const ok = await verifyPlatformPassword(body.currentPassword, current.passwordHash);
  if (!ok) return { status: 401, json: { error: 'Current password is incorrect.' } };
  await adapters.savePlatformAdmin({
    ...current,
    passwordHash: await hashPlatformPassword(body.newPassword),
    updatedAt: new Date().toISOString(),
  });
  return { status: 200, json: { ok: true } };
}
