import type {
  AddinTelemetryEvent,
  AuthSessionRecord,
  LicenseStatusSummary,
  PlatformAdminPublic,
  PlatformAdminRecord,
  PlatformSessionRecord,
  PlatformSettings,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../types/models.ts';

export interface EnrichedTenant extends Tenant {
  licensesUsed: number;
  licenseSummary: LicenseStatusSummary;
  ruleCount: number;
  totalPaidMvr: number;
  orderCount: number;
  oauthAccountEmail: string | null;
  oauthConnected: boolean;
}

export interface SuperadminKpis {
  totalTenants: number;
  activeTenants: number;
  blockedTenants: number;
  totalSeatsPurchased: number;
  totalSeatsUsed: number;
  paidRevenueMvr: number;
  totalOrders: number;
  activeUserSessions: number;
}

export interface SuperadminOverviewResponse {
  kpis: SuperadminKpis;
  tenants: EnrichedTenant[];
  plans: SubscriptionPlan[];
  orders: SubscriptionOrder[];
  activeSessions: AuthSessionRecord[];
  telemetry: AddinTelemetryEvent[];
  admins: PlatformAdminPublic[];
  settings: PlatformSettings;
}

export interface SuperadminSessionResponse {
  authenticated: boolean;
  admin: PlatformSessionRecord | null;
  platformName: string;
}

async function saRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    if (res.status === 401 && url !== '/api/superadmin/session' && url !== '/api/superadmin/login') {
      window.dispatchEvent(new CustomEvent('zedtwo:superadmin-unauthenticated'));
    }
    throw new Error(body.error || body.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const superadminApi = {
  getSession: () => saRequest<SuperadminSessionResponse>('/api/superadmin/session'),

  login: (username: string, password: string) =>
    saRequest<{
      authenticated: boolean;
      admin: PlatformAdminPublic;
      session: PlatformSessionRecord;
    }>('/api/superadmin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () => saRequest<{ ok: boolean }>('/api/superadmin/logout', { method: 'POST' }),

  getOverview: () => saRequest<SuperadminOverviewResponse>('/api/superadmin/overview'),

  createTenant: (payload: Partial<Tenant>) =>
    saRequest<{ tenant: Tenant }>('/api/superadmin/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTenant: (id: string, patch: Partial<Tenant>) =>
    saRequest<{ tenant: Tenant; licenseSummary: LicenseStatusSummary }>(
      `/api/superadmin/tenants/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  blockTenant: (id: string, reason?: string) =>
    saRequest<{ tenant: Tenant }>(`/api/superadmin/tenants/${encodeURIComponent(id)}/block`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  enableTenant: (id: string) =>
    saRequest<{ tenant: Tenant }>(`/api/superadmin/tenants/${encodeURIComponent(id)}/enable`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  chargeTenantBilling: (
    tenantId: string,
    payload: {
      planId: string;
      billingCycle: 'monthly' | 'annual';
      seats: number;
      startAsTrial?: boolean;
      paymentMethod?: string;
      buyerEmail?: string;
      buyerName?: string;
      paymentStatus?: SubscriptionOrder['status'];
    }
  ) =>
    saRequest<{
      tenant: Tenant;
      order: SubscriptionOrder;
      licenseSummary: LicenseStatusSummary;
    }>(`/api/superadmin/tenants/${encodeURIComponent(tenantId)}/billing/charge`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateOrderStatus: (orderId: string, status: SubscriptionOrder['status']) =>
    saRequest<{ order: SubscriptionOrder }>(
      `/api/superadmin/orders/${encodeURIComponent(orderId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  createPlan: (payload: Partial<SubscriptionPlan>) =>
    saRequest<{ plan: SubscriptionPlan; plans: SubscriptionPlan[] }>('/api/superadmin/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePlan: (planId: string, payload: Partial<SubscriptionPlan>) =>
    saRequest<{ plan: SubscriptionPlan; plans: SubscriptionPlan[] }>(
      `/api/superadmin/plans/${encodeURIComponent(planId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  deletePlan: (planId: string) =>
    saRequest<{ ok: boolean; plans: SubscriptionPlan[] }>(
      `/api/superadmin/plans/${encodeURIComponent(planId)}`,
      {
        method: 'DELETE',
      }
    ),

  updateSettings: (patch: Partial<PlatformSettings>) =>
    saRequest<{ settings: PlatformSettings }>('/api/superadmin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  revokeUserSession: (sessionId: string) =>
    saRequest<{ ok: boolean }>(`/api/superadmin/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  createAdmin: (payload: {
    username: string;
    password: string;
    displayName?: string;
    email?: string;
    role?: PlatformAdminRecord['role'];
  }) =>
    saRequest<{ admin: PlatformAdminPublic; admins: PlatformAdminPublic[] }>(
      '/api/superadmin/admins',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  deleteAdmin: (adminId: string) =>
    saRequest<{ ok: boolean; admins: PlatformAdminPublic[] }>(
      `/api/superadmin/admins/${encodeURIComponent(adminId)}`,
      {
        method: 'DELETE',
      }
    ),

  changePassword: (currentPassword: string, newPassword: string) =>
    saRequest<{ ok: boolean }>('/api/superadmin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};
