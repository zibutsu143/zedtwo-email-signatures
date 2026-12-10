import crypto from 'node:crypto';
import { Router } from 'express';
import {
  deleteSubscriptionPlan,
  getDb,
  getPlatformSettings,
  getPrimaryTenant,
  listSubscriptionOrders,
  listSubscriptionPlans,
  listTenants,
  listUsers,
  saveSignupIntent,
  saveSubscriptionOrder,
  saveSubscriptionPlan,
  saveTenant,
} from '../db.ts';
import {
  buildSubscriptionOrderRecord,
  calculateSubscriptionPrice,
  computeTenantLicenseSummary,
  validateSeatsForPlan,
} from '../services/billingService.ts';
import { isAllowedReturnOrigin, resolveAppOriginMap } from '../services/appUrls.ts';
import { resolveOAuthOrigin } from '../services/microsoftGraph.ts';
import { resolveTenantContext, userBelongsToTenant } from '../services/tenantIsolation.ts';
import type { SignupIntentRecord, SubscriptionPlan, Tenant } from '../../src/types/models.ts';

export const billingRouter = Router();

billingRouter.get('/billing/plans', (req, res) => {
  const db = getDb();
  const plans = listSubscriptionPlans(db);
  const includePrivate = req.query.all === '1' && Boolean(res.locals.session);
  res.json({
    plans: includePrivate ? plans : plans.filter((p) => p.isPublic),
  });
});

billingRouter.post('/billing/plans', (req, res) => {
  const db = getDb();
  const body = (req.body ?? {}) as Partial<SubscriptionPlan>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: 'Plan name is required.' });
    return;
  }
  const pricePerSeatMonthly = Math.max(0, Number(body.pricePerSeatMonthly) || 0);
  const minSeats = Math.max(1, Math.floor(Number(body.minSeats) || 1));
  const maxSeats = Math.max(minSeats, Math.floor(Number(body.maxSeats) || 1000));
  const plan: SubscriptionPlan = {
    id: body.id?.trim() || `plan-${crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    tagline: body.tagline?.trim() || 'Custom organization signature plan',
    description:
      body.description?.trim() || 'Tailored subscription tier with Microsoft 365 SSO.',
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
  saveSubscriptionPlan(db, plan);
  res.status(201).json({ plan, plans: listSubscriptionPlans(db) });
});

billingRouter.put('/billing/plans/:id', (req, res) => {
  const db = getDb();
  const plans = listSubscriptionPlans(db);
  const existing = plans.find((p) => p.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Subscription plan not found.' });
    return;
  }
  const body = (req.body ?? {}) as Partial<SubscriptionPlan>;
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
  saveSubscriptionPlan(db, updated);
  res.json({ plan: updated, plans: listSubscriptionPlans(db) });
});

billingRouter.delete('/billing/plans/:id', (req, res) => {
  const db = getDb();
  deleteSubscriptionPlan(db, req.params.id);
  res.json({ ok: true, plans: listSubscriptionPlans(db) });
});

billingRouter.get('/billing/overview', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  const requestedTenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
  if (requestedTenantId && requestedTenantId !== tenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const plans = listSubscriptionPlans(db);
  const orders = listSubscriptionOrders(db, tenant.id);
  const licenseSummary = computeTenantLicenseSummary(tenant, users.length);
  res.json({
    tenant,
    licenseSummary,
    plans,
    orders,
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
  });
});

billingRouter.post('/billing/signup-intent', (req, res) => {
  const db = getDb();
  const settings = getPlatformSettings(db);
  if (!settings.allowSelfServeSignup) {
    res.status(403).json({
      error: 'Self-serve organization sign-up is currently paused by the platform administrator.',
    });
    return;
  }
  const body = (req.body ?? {}) as {
    organizationName?: string;
    billingEmail?: string;
    planId?: string;
    billingCycle?: 'monthly' | 'annual';
    seats?: number;
    startAsTrial?: boolean;
    paymentMethodLabel?: string;
    returnOrigin?: string;
  };
  const plans = listSubscriptionPlans(db);
  const plan = plans.find((p) => p.id === body.planId) ?? plans[0];
  if (!plan) {
    res.status(400).json({ error: 'No subscription plan available.' });
    return;
  }
  const seats = Number(body.seats) || plan.minSeats;
  if (seats > settings.maxSeatsPerOrg) {
    res.status(400).json({
      error: `Requested seat count (${seats}) exceeds platform self-serve cap (${settings.maxSeatsPerOrg}). Contact support for enterprise volume licensing.`,
    });
    return;
  }
  const validation = validateSeatsForPlan(plan, seats);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'annual';
  const startAsTrial = Boolean(body.startAsTrial);

  const reqOrigin = resolveOAuthOrigin({
    requestUrl: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    referer: req.get('referer'),
    forwardedProto: req.get('x-forwarded-proto'),
    forwardedHost: req.get('x-forwarded-host'),
    authBrokerOrigin: process.env.ZEDTWO_AUTH_BROKER_ORIGIN,
  });
  const appUrls = resolveAppOriginMap({
    currentOrigin: reqOrigin,
    adminOrigin: process.env.ZEDTWO_ADMIN_ORIGIN,
    signaturesOrigin: process.env.ZEDTWO_SIGNATURES_ORIGIN,
    hubOrigin: process.env.ZEDTWO_HUB_ORIGIN,
    authBrokerOrigin: process.env.ZEDTWO_AUTH_BROKER_ORIGIN,
  });

  const safeReturnOrigin =
    body.returnOrigin && isAllowedReturnOrigin(body.returnOrigin, appUrls, reqOrigin)
      ? body.returnOrigin
      : appUrls.admin || reqOrigin;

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
  saveSignupIntent(db, intent);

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
  if (intent.billingEmail) {
    params.set('loginHint', intent.billingEmail);
  }

  res.status(201).json({
    intent,
    plan,
    pricing,
    m365OnboardUrl: `${appUrls.authBroker}/api/auth/microsoft/onboard?${params.toString()}`,
  });
});

billingRouter.post('/billing/checkout', async (req, res) => {
  const db = getDb();
  const body = (req.body ?? {}) as {
    tenantId?: string;
    planId?: string;
    billingCycle?: 'monthly' | 'annual';
    seats?: number;
    startAsTrial?: boolean;
    paymentMethod?: string;
    buyerEmail?: string;
    buyerName?: string;
  };
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string; userEmail?: string; userName?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  if (body.tenantId && body.tenantId !== tenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const plans = listSubscriptionPlans(db);
  const plan = plans.find((p) => p.id === body.planId) ?? plans[0];
  if (!plan) {
    res.status(400).json({ error: 'Selected plan does not exist.' });
    return;
  }

  const requestedSeats = Number(body.seats) || Math.max(tenant.licensesTotal, plan.minSeats);
  const seatCheck = validateSeatsForPlan(plan, requestedSeats);
  if (!seatCheck.valid) {
    res.status(400).json({ error: seatCheck.error });
    return;
  }

  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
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

  saveTenant(db, updatedTenant);
  saveSubscriptionOrder(db, order);
  const licenseSummary = computeTenantLicenseSummary(updatedTenant, users.length);

  res.status(201).json({
    ok: true,
    tenant: updatedTenant,
    order,
    licenseSummary,
  });
});

billingRouter.post('/billing/tenants/:id/status', (req, res) => {
  const db = getDb();
  const tenants = listTenants(db);
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant: activeTenant, primaryTenantId } = resolveTenantContext(tenants, session?.tenantId);
  const current = tenants.find((t) => t.id === req.params.id);
  if (!current) {
    res.status(404).json({ error: 'Tenant not found.' });
    return;
  }
  if (current.id !== activeTenant.id) {
    res.status(403).json({ error: 'Access denied for this tenant.' });
    return;
  }
  const body = (req.body ?? {}) as { subscriptionStatus?: Tenant['subscriptionStatus'] };
  const allowed: Tenant['subscriptionStatus'][] = [
    'Active',
    'Trial (14 days left)',
    'Expired',
    'Past Due',
    'Canceled',
  ];
  if (!body.subscriptionStatus || !allowed.includes(body.subscriptionStatus)) {
    res.status(400).json({ error: 'Valid subscriptionStatus is required.' });
    return;
  }
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, current, primaryTenantId));
  const nextTenant: Tenant = {
    ...current,
    subscriptionStatus: body.subscriptionStatus,
  };
  const licenseSummary = computeTenantLicenseSummary(nextTenant, users.length);
  nextTenant.licenseWarning = licenseSummary.warningMessage;
  saveTenant(db, nextTenant);
  res.json({ tenant: nextTenant, licenseSummary });
});
