import type {
  DirectoryUser,
  LicenseStatusSummary,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../../src/types/models.ts';

export function buildDefaultSubscriptionPlans(): SubscriptionPlan[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'plan-starter',
      name: 'Starter',
      tagline: 'Essential centralized signatures for growing teams',
      description:
        'Automated Microsoft 365 Outlook Add-in & cloud signatures with standard HTML templates.',
      pricePerSeatMonthly: 25.0,
      annualDiscountPercent: 20,
      minSeats: 1,
      maxSeats: 25,
      trialDays: 14,
      features: [
        'Client (Outlook Web, Mac, iOS, Android) signatures',
        'Cloud server-side signature injection',
        'Active Directory / Entra ID sync',
        'Up to 25 licensed mailboxes',
      ],
      isPublic: true,
      createdAt: now,
    },
    {
      id: 'plan-business',
      name: 'Business',
      tagline: 'Full signature, autoresponder & CSAT automation',
      description:
        'Everything in Starter plus Combo mode, one-click CSAT surveys, link analytics, and autoresponders.',
      pricePerSeatMonthly: 42.0,
      annualDiscountPercent: 20,
      minSeats: 5,
      maxSeats: 250,
      trialDays: 14,
      features: [
        'Combo mode (Client + Cloud fallback)',
        'One-click CSAT surveys & Insights dashboard',
        'Autoresponder & campaign scheduling rules',
        'UTM campaign & tracked click analytics',
      ],
      isPublic: true,
      createdAt: now,
    },
    {
      id: 'plan-enterprise',
      name: 'Enterprise Annual',
      tagline: 'Multi-tenant organization suite & custom attributes',
      description:
        'Unlimited signature rule workflows, multi-tenant management, custom attribute portals, and priority SLA.',
      pricePerSeatMonthly: 62.0,
      annualDiscountPercent: 25,
      minSeats: 10,
      maxSeats: 10000,
      trialDays: 14,
      features: [
        'Unlimited rule groups & conditional placeholders',
        'Self-service user attribute management portal',
        'Multi-tenant M365 client provisioning',
        'Dedicated SMTP relay & priority support SLA',
      ],
      isPublic: true,
      createdAt: now,
    },
  ];
}

export function calculateSubscriptionPrice(params: {
  plan: SubscriptionPlan;
  billingCycle: 'monthly' | 'annual';
  seats: number;
  startAsTrial?: boolean;
}): {
  unitPriceMonthly: number;
  monthlySubtotal: number;
  totalAmountMvr: number;
  annualSavingsMvr: number;
  currency: 'MVR';
} {
  const seats = Math.max(1, Math.floor(params.seats));
  const rawPrice = Number(params.plan.pricePerSeatMonthly);
  const baseUnit = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 25.0;
  const discountFactor =
    params.billingCycle === 'annual'
      ? Math.max(0, 1 - (params.plan.annualDiscountPercent || 0) / 100)
      : 1;
  const unitPriceMonthly = Number((baseUnit * discountFactor).toFixed(2));
  const monthlySubtotal = Number((unitPriceMonthly * seats).toFixed(2));
  if (params.startAsTrial) {
    return {
      unitPriceMonthly,
      monthlySubtotal,
      totalAmountMvr: 0,
      annualSavingsMvr: 0,
      currency: 'MVR',
    };
  }
  const months = params.billingCycle === 'annual' ? 12 : 1;
  const totalAmountMvr = Number((monthlySubtotal * months).toFixed(2));
  const fullAnnual = baseUnit * seats * 12;
  const annualSavingsMvr =
    params.billingCycle === 'annual' ? Number((fullAnnual - totalAmountMvr).toFixed(2)) : 0;
  return {
    unitPriceMonthly,
    monthlySubtotal,
    totalAmountMvr,
    annualSavingsMvr,
    currency: 'MVR',
  };
}

export function validateSeatsForPlan(
  plan: SubscriptionPlan,
  seats: number
): { valid: boolean; error?: string; normalizedSeats: number } {
  const n = Math.floor(Number(seats) || 0);
  if (!Number.isFinite(n) || n < 1) {
    return { valid: false, error: 'Seat count must be at least 1.', normalizedSeats: 1 };
  }
  if (n < plan.minSeats) {
    return {
      valid: false,
      error: `${plan.name} plan requires at least ${plan.minSeats} licensed seats.`,
      normalizedSeats: n,
    };
  }
  if (n > plan.maxSeats) {
    return {
      valid: false,
      error: `${plan.name} plan supports up to ${plan.maxSeats} seats. Choose a higher plan for ${n} seats.`,
      normalizedSeats: n,
    };
  }
  return { valid: true, normalizedSeats: n };
}

export function computeTenantLicenseSummary(
  tenant: Tenant,
  actualUserCount?: number
): LicenseStatusSummary {
  const licensesUsed = Math.max(
    0,
    typeof actualUserCount === 'number' ? actualUserCount : Number(tenant.licensesUsed) || 0
  );
  const licensesTotal = Math.max(1, Number(tenant.licensesTotal) || 1);
  const remainingSeats = Math.max(0, licensesTotal - licensesUsed);
  const overLimit = licensesUsed > licensesTotal;
  const atLimit = licensesUsed >= licensesTotal;
  const overageCount = Math.max(0, licensesUsed - licensesTotal);
  const utilizationPercent = Math.min(100, Math.round((licensesUsed / licensesTotal) * 100));
  const inactive = tenant.subscriptionStatus === 'Expired' || tenant.subscriptionStatus === 'Canceled';
  const canAddUsers = !inactive && licensesUsed < licensesTotal;

  let warningMessage: string | null = null;
  if (inactive) {
    warningMessage = `Subscription is ${tenant.subscriptionStatus}. Existing signatures continue working with a warning, and adding new users is disabled until renewed.`;
  } else if (overLimit) {
    warningMessage = `Directory has ${licensesUsed} users (${overageCount} over your ${licensesTotal}-seat ${tenant.plan} limit). Existing signatures remain active, but adding new users is blocked until you upgrade seats.`;
  } else if (atLimit) {
    warningMessage = `All ${licensesTotal} of ${licensesTotal} licensed seats are in use. Purchase additional seats in Billing before adding more users.`;
  }

  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    planId: tenant.planId || inferPlanIdFromName(tenant.plan),
    planName: tenant.plan,
    subscriptionStatus: tenant.subscriptionStatus,
    licensesTotal,
    licensesUsed,
    remainingSeats,
    utilizationPercent,
    overLimit,
    atLimit,
    overageCount,
    canAddUsers,
    warningMessage,
  };
}

export function inferPlanIdFromName(planName?: string): string {
  const lower = (planName || '').toLowerCase();
  if (lower.includes('starter')) return 'plan-starter';
  if (lower.includes('business')) return 'plan-business';
  return 'plan-enterprise';
}

export function checkCanAddDirectoryUsers(params: {
  tenant: Tenant;
  existingUsers: DirectoryUser[];
  incomingEmails: string[];
}): {
  allowed: boolean;
  status: number;
  code?: 'LICENSE_LIMIT_EXCEEDED' | 'SUBSCRIPTION_INACTIVE';
  error?: string;
  licenseSummary: LicenseStatusSummary;
} {
  const existingSet = new Set(params.existingUsers.map((u) => u.email.trim().toLowerCase()));
  const distinctNew = new Set<string>();
  for (const raw of params.incomingEmails) {
    const clean = raw.trim().toLowerCase();
    if (clean && !existingSet.has(clean)) {
      distinctNew.add(clean);
    }
  }
  const summary = computeTenantLicenseSummary(params.tenant, params.existingUsers.length);
  if (distinctNew.size === 0) {
    return { allowed: true, status: 200, licenseSummary: summary };
  }

  if (
    params.tenant.subscriptionStatus === 'Expired' ||
    params.tenant.subscriptionStatus === 'Canceled'
  ) {
    return {
      allowed: false,
      status: 402,
      code: 'SUBSCRIPTION_INACTIVE',
      error: `Subscription is ${params.tenant.subscriptionStatus}. Renew your subscription in Billing before adding new users.`,
      licenseSummary: summary,
    };
  }

  if (params.existingUsers.length + distinctNew.size > summary.licensesTotal) {
    return {
      allowed: false,
      status: 403,
      code: 'LICENSE_LIMIT_EXCEEDED',
      error: `License limit reached (${params.existingUsers.length}/${summary.licensesTotal} seats used on ${summary.planName}). Upgrade your subscription to add ${distinctNew.size} new user${distinctNew.size > 1 ? 's' : ''}.`,
      licenseSummary: summary,
    };
  }

  return { allowed: true, status: 200, licenseSummary: summary };
}

export function buildSubscriptionOrderRecord(params: {
  id: string;
  tenant: Tenant;
  plan: SubscriptionPlan;
  billingCycle: 'monthly' | 'annual';
  seats: number;
  startAsTrial?: boolean;
  paymentMethod?: string;
  buyerEmail: string;
  buyerName: string;
  stripeSessionId?: string;
}): {
  order: SubscriptionOrder;
  updatedTenant: Tenant;
} {
  const now = new Date();
  const pricing = calculateSubscriptionPrice({
    plan: params.plan,
    billingCycle: params.billingCycle,
    seats: params.seats,
    startAsTrial: params.startAsTrial,
  });

  const periodEnd = new Date(now);
  if (params.startAsTrial) {
    periodEnd.setDate(periodEnd.getDate() + (params.plan.trialDays || 14));
  } else if (params.billingCycle === 'annual') {
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
  } else {
    periodEnd.setMonth(periodEnd.getMonth() + 1);
  }

  const order: SubscriptionOrder = {
    id: params.id,
    tenantId: params.tenant.id,
    tenantName: params.tenant.name,
    planId: params.plan.id,
    planName: params.plan.name,
    billingCycle: params.billingCycle,
    seatsPurchased: params.seats,
    unitPriceMonthly: pricing.unitPriceMonthly,
    totalAmountMvr: pricing.totalAmountMvr,
    currency: 'MVR',
    status: params.startAsTrial ? 'trial' : 'paid',
    paymentMethod: params.startAsTrial
      ? `${params.plan.trialDays || 14}-Day Free Trial`
      : params.paymentMethod?.trim() || 'Corporate Card •••• 4242',
    buyerEmail: params.buyerEmail,
    buyerName: params.buyerName,
    stripeSessionId: params.stripeSessionId,
    periodStart: now.toISOString(),
    periodEnd: periodEnd.toISOString(),
    createdAt: now.toISOString(),
  };

  const summaryAfter = computeTenantLicenseSummary(
    {
      ...params.tenant,
      plan: params.plan.name,
      planId: params.plan.id,
      billingCycle: params.billingCycle,
      subscriptionStatus: params.startAsTrial
        ? 'Trial (14 days left)'
        : 'Active',
      licensesTotal: params.seats,
      subscriptionExpiresAt: periodEnd.toISOString(),
      billingEmail: params.buyerEmail || params.tenant.billingEmail,
    },
    params.tenant.licensesUsed
  );

  const updatedTenant: Tenant = {
    ...params.tenant,
    plan: params.plan.name,
    planId: params.plan.id,
    billingCycle: params.billingCycle,
    billingEmail: params.buyerEmail || params.tenant.billingEmail,
    subscriptionStatus: params.startAsTrial ? 'Trial (14 days left)' : 'Active',
    subscriptionExpiresAt: periodEnd.toISOString(),
    licensesTotal: params.seats,
    licenseWarning: summaryAfter.overLimit ? summaryAfter.warningMessage : null,
  };

  return { order, updatedTenant };
}
