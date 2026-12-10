import type {
  AddinTelemetryEvent,
  AdminMember,
  AppId,
  AppOriginMap,
  AttributeConfig,
  AuthSessionState,
  ConditionalPlaceholder,
  DirectoryUser,
  LicenseStatusSummary,
  MailMessage,
  MicrosoftAuthStatus,
  RuleKind,
  SignatureRule,
  SignatureTemplate,
  SimulationResult,
  SubscriptionOrder,
  SubscriptionPlan,
  Survey,
  SurveyResponse,
  Tenant,
  TrackedLink,
} from '../types/models.ts';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({ error: res.statusText }))) as {
      error?: string;
      message?: string;
      code?: string;
    };
    if (res.status === 401 && url !== '/api/auth/session') {
      window.dispatchEvent(new CustomEvent('zedtwo:unauthenticated'));
    }
    throw new Error(errBody.error || errBody.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth SSO & Subdomain Navigation
  getSession: () => request<AuthSessionState>('/api/auth/session'),
  getRuntimeConfig: () =>
    request<{
      currentApp: AppId;
      appUrls: AppOriginMap;
      msConfigured: boolean;
      stripeConfigured: boolean;
    }>('/api/runtime-config'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  exchangeSsoTicket: (ssoTicket: string) =>
    request<{ ok: boolean }>('/api/auth/sso/exchange', {
      method: 'POST',
      body: JSON.stringify({ ssoTicket }),
    }),
  createSsoHandoff: (targetApp: AppId, nav?: string) =>
    request<{ url: string; targetOrigin: string }>('/api/auth/sso/handoff', {
      method: 'POST',
      body: JSON.stringify({ targetApp, nav }),
    }),

  // Billing & Subscriptions
  listPublicPlans: () => request<{ plans: SubscriptionPlan[] }>('/api/billing/plans'),
  getBillingOverview: (tenantId?: string) =>
    request<{
      tenant: Tenant;
      licenseSummary: LicenseStatusSummary;
      plans: SubscriptionPlan[];
      orders: SubscriptionOrder[];
      stripeConfigured: boolean;
    }>(tenantId ? `/api/billing/overview?tenantId=${encodeURIComponent(tenantId)}` : '/api/billing/overview'),
  createSubscriptionPlan: (body: Partial<SubscriptionPlan>) =>
    request<{ plan: SubscriptionPlan; plans: SubscriptionPlan[] }>('/api/billing/plans', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSubscriptionPlan: (id: string, body: Partial<SubscriptionPlan>) =>
    request<{ plan: SubscriptionPlan; plans: SubscriptionPlan[] }>(`/api/billing/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteSubscriptionPlan: (id: string) =>
    request<{ ok: boolean; plans: SubscriptionPlan[] }>(`/api/billing/plans/${id}`, {
      method: 'DELETE',
    }),
  createSignupIntent: (body: {
    organizationName: string;
    billingEmail: string;
    planId: string;
    billingCycle: 'monthly' | 'annual';
    seats: number;
    startAsTrial: boolean;
    paymentMethodLabel?: string;
    returnOrigin?: string;
  }) =>
    request<{
      intent: { id: string };
      plan: SubscriptionPlan;
      pricing: { unitPriceMonthly: number; monthlySubtotal: number; totalAmountMvr: number; annualSavingsMvr: number; currency: 'MVR' };
      m365OnboardUrl: string;
    }>('/api/billing/signup-intent', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  checkoutSubscription: (body: {
    tenantId?: string;
    planId: string;
    billingCycle: 'monthly' | 'annual';
    seats: number;
    startAsTrial?: boolean;
    paymentMethod?: string;
    buyerEmail?: string;
    buyerName?: string;
  }) =>
    request<{
      ok: boolean;
      tenant: Tenant;
      order: SubscriptionOrder;
      licenseSummary: LicenseStatusSummary;
    }>('/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSubscriptionStatus: (tenantId: string, subscriptionStatus: Tenant['subscriptionStatus']) =>
    request<{ tenant: Tenant; licenseSummary: LicenseStatusSummary }>(
      `/api/billing/tenants/${tenantId}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ subscriptionStatus }),
      }
    ),

  // Health & Tenants
  health: () => request<{ ok: boolean; regions: { name: string; status: string; latencyMs: number }[]; timestamp: string }>('/api/health'),
  listTenants: () => request<{ tenants: Tenant[] }>('/api/tenants'),
  createTenant: (body: Partial<Tenant>) =>
    request<{ tenant: Tenant }>('/api/tenants', { method: 'POST', body: JSON.stringify(body) }),
  updateTenant: (id: string, patch: Partial<Tenant>) =>
    request<{ tenant: Tenant; licenseSummary?: LicenseStatusSummary }>(`/api/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  syncDirectory: (id: string, opts?: { replaceDemoUsers?: boolean; preferAppOnly?: boolean }) =>
    request<{
      tenant: Tenant;
      syncedUsers?: number;
      groupsSynced?: number;
      mode?: string;
      organizationName?: string | null;
      primaryDomain?: string | null;
      users?: DirectoryUser[];
      message: string;
    }>(`/api/tenants/${id}/sync-directory`, {
      method: 'POST',
      body: JSON.stringify(opts ?? {}),
    }),
  syncGlobalDirectory: (opts?: { tenantId?: string; replaceDemoUsers?: boolean; preferAppOnly?: boolean }) =>
    request<{
      tenant: Tenant;
      syncedUsers: number;
      groupsSynced: number;
      mode: string;
      organizationName: string | null;
      primaryDomain: string | null;
      users: DirectoryUser[];
      message: string;
    }>('/api/directory/sync', {
      method: 'POST',
      body: JSON.stringify(opts ?? {}),
    }),
  getMicrosoftAuthStatus: (tenantId?: string) =>
    request<{ status: MicrosoftAuthStatus }>(
      tenantId ? `/api/auth/microsoft/status?tenantId=${encodeURIComponent(tenantId)}` : '/api/auth/microsoft/status'
    ),
  disconnectMicrosoft: (tenantId?: string) =>
    request<{ ok: boolean; status: MicrosoftAuthStatus }>('/api/auth/microsoft/disconnect', {
      method: 'POST',
      body: JSON.stringify(tenantId ? { tenantId } : {}),
    }),
  getMicrosoftLoginUrl: (tenantId?: string, returnTo = '/?app=admin') => {
    const params = new URLSearchParams();
    if (tenantId) params.set('tenantId', tenantId);
    if (returnTo) params.set('returnTo', returnTo);
    return `/api/auth/microsoft/login?${params.toString()}`;
  },
  getMicrosoftOnboardUrl: (returnTo = '/?app=admin') => {
    const params = new URLSearchParams();
    if (returnTo) params.set('returnTo', returnTo);
    return `/api/auth/microsoft/onboard?${params.toString()}`;
  },
  provisionTenant: (id: string, opts?: { preferAppOnly?: boolean }) =>
    request<{
      tenant: Tenant;
      syncedUsers: number;
      groupsSynced: number;
      rulesCreated: number;
      message: string;
    }>(`/api/tenants/${id}/provision`, {
      method: 'POST',
      body: JSON.stringify(opts ?? {}),
    }),
  verifyTenantProvisioning: (id: string) =>
    request<{
      ok: boolean;
      tenant: Tenant;
      checks: { id: string; label: string; ok: boolean; detail: string }[];
      addinManifestUrl: string;
      sampleComposeMatch: { matched: boolean; ruleName: string | null; testedEmail: string };
    }>(`/api/tenants/${id}/verify-provisioning`, { method: 'POST' }),
  getPowershellDeployUrl: (id: string) => `/api/tenants/${id}/deploy-addin.ps1`,
  testSmtp: (id: string, smtp: Tenant['smtp']) =>
    request<{ ok: boolean; message: string }>(`/api/tenants/${id}/test-smtp`, {
      method: 'POST',
      body: JSON.stringify({ smtp }),
    }),

  // Admins
  listAdmins: () => request<{ admins: AdminMember[] }>('/api/admins'),
  createAdmin: (body: Partial<AdminMember>) =>
    request<{ admin: AdminMember }>('/api/admins', { method: 'POST', body: JSON.stringify(body) }),
  updateAdmin: (id: string, patch: Partial<AdminMember>) =>
    request<{ admin: AdminMember }>(`/api/admins/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteAdmin: (id: string) => request<{ ok: boolean }>(`/api/admins/${id}`, { method: 'DELETE' }),

  // Rules
  listRules: () => request<{ rules: SignatureRule[] }>('/api/rules'),
  createRule: (body: Partial<SignatureRule> & { kind: RuleKind }) =>
    request<{ rule: SignatureRule }>('/api/rules', { method: 'POST', body: JSON.stringify(body) }),
  updateRule: (id: string, rule: Partial<SignatureRule>) =>
    request<{ rule: SignatureRule }>(`/api/rules/${id}`, { method: 'PUT', body: JSON.stringify(rule) }),
  deleteRule: (id: string) => request<{ ok: boolean }>(`/api/rules/${id}`, { method: 'DELETE' }),
  cloneRule: (id: string) => request<{ rule: SignatureRule }>(`/api/rules/${id}/clone`, { method: 'POST' }),
  convertRule: (id: string) => request<{ rule: SignatureRule }>(`/api/rules/${id}/convert`, { method: 'POST' }),
  reorderRules: (orderedIds: string[]) =>
    request<{ rules: SignatureRule[] }>('/api/rules/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),
  importRules: (rules: SignatureRule[]) =>
    request<{ imported: SignatureRule[]; rules: SignatureRule[] }>('/api/rules/import', {
      method: 'POST',
      body: JSON.stringify({ rules }),
    }),
  renderRuleForUser: (
    id: string,
    params: { userEmail?: string; htmlOverride?: string; plainOverride?: string; subject?: string; recipientEmail?: string }
  ) =>
    request<{ html: string; plainText: string; user: DirectoryUser | null }>(`/api/rules/${id}/render`, {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  simulateRules: (params: {
    fromEmail: string;
    toEmails: string[];
    subject: string;
    bodyHtml: string;
    isReply?: boolean;
    sendAt?: string;
    modeFilter?: 'cloud' | 'outlook' | 'autoresponder' | 'all';
  }) => request<SimulationResult>('/api/rules/simulate', { method: 'POST', body: JSON.stringify(params) }),

  // Templates & Editor tools
  listTemplates: () => request<{ templates: SignatureTemplate[] }>('/api/templates'),
  createTemplate: (tpl: Partial<SignatureTemplate>) =>
    request<{ template: SignatureTemplate }>('/api/templates', { method: 'POST', body: JSON.stringify(tpl) }),
  deleteTemplate: (id: string) => request<{ ok: boolean }>(`/api/templates/${id}`, { method: 'DELETE' }),
  htmlToText: (html: string) =>
    request<{ plainText: string }>('/api/editor/html-to-text', { method: 'POST', body: JSON.stringify({ html }) }),
  previewHtml: (params: { html: string; plainText?: string; userEmail?: string; subject?: string; recipientEmail?: string }) =>
    request<{ html: string; plainText: string; user: DirectoryUser | null }>('/api/editor/preview-html', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  generateQr: (text: string) =>
    request<{ dataUri: string }>('/api/editor/qr', { method: 'POST', body: JSON.stringify({ text }) }),

  // Conditionals
  listConditionals: () => request<{ conditionals: ConditionalPlaceholder[] }>('/api/conditionals'),
  createConditional: (cp: Partial<ConditionalPlaceholder>) =>
    request<{ conditional: ConditionalPlaceholder }>('/api/conditionals', {
      method: 'POST',
      body: JSON.stringify(cp),
    }),
  updateConditional: (id: string, cp: Partial<ConditionalPlaceholder>) =>
    request<{ conditional: ConditionalPlaceholder }>(`/api/conditionals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(cp),
    }),
  deleteConditional: (id: string) =>
    request<{ ok: boolean }>(`/api/conditionals/${id}`, { method: 'DELETE' }),

  // Directory & Attributes
  listUsers: () =>
    request<{ users: DirectoryUser[]; groups: string[]; licenseSummary?: LicenseStatusSummary }>(
      '/api/directory/users'
    ),
  createUser: (u: Partial<DirectoryUser> & { tenantId?: string }) =>
    request<{ user: DirectoryUser; licenseSummary?: LicenseStatusSummary }>('/api/directory/users', {
      method: 'POST',
      body: JSON.stringify(u),
    }),
  updateUser: (id: string, u: Partial<DirectoryUser>) =>
    request<{ user: DirectoryUser }>(`/api/directory/users/${id}`, { method: 'PUT', body: JSON.stringify(u) }),
  updateMyInfo: (
    id: string,
    payload: {
      fields?: Record<string, string>;
      codeTwoAttributes?: Record<string, string>;
      photoUrl?: string;
      preferredOutlookSignatureId?: string;
    }
  ) =>
    request<{ user: DirectoryUser }>(`/api/directory/my-info/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteUser: (id: string) =>
    request<{ ok: boolean; licenseSummary?: LicenseStatusSummary }>(`/api/directory/users/${id}`, {
      method: 'DELETE',
    }),
  listAttributes: () => request<{ attributes: AttributeConfig[] }>('/api/directory/attributes'),
  createAttribute: (attr: Partial<AttributeConfig>) =>
    request<{ attribute: AttributeConfig; attributes: AttributeConfig[] }>('/api/directory/attributes', {
      method: 'POST',
      body: JSON.stringify(attr),
    }),
  updateAttribute: (key: string, patch: Partial<AttributeConfig>) =>
    request<{ attribute: AttributeConfig }>(`/api/directory/attributes/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  importUsersCsv: (csvText: string, mode: 'selective' | 'overwrite') =>
    request<{ updatedCount: number; users: DirectoryUser[] }>('/api/directory/import.csv', {
      method: 'POST',
      body: JSON.stringify({ csvText, mode }),
    }),

  // Surveys & Insights
  listSurveys: () => request<{ surveys: Survey[] }>('/api/surveys'),
  createSurvey: (s: Partial<Survey>) =>
    request<{ survey: Survey }>('/api/surveys', { method: 'POST', body: JSON.stringify(s) }),
  updateSurvey: (id: string, s: Partial<Survey>) =>
    request<{ survey: Survey }>(`/api/surveys/${id}`, { method: 'PUT', body: JSON.stringify(s) }),
  cloneSurvey: (id: string) => request<{ survey: Survey }>(`/api/surveys/${id}/clone`, { method: 'POST' }),
  deleteSurvey: (id: string) => request<{ ok: boolean }>(`/api/surveys/${id}`, { method: 'DELETE' }),
  getInsights: (surveyId: string, days = 30) =>
    request<{
      survey: Survey;
      summary: {
        totalValid: number;
        totalAll: number;
        positiveCount: number;
        neutralCount: number;
        negativeCount: number;
        csatPercent: number;
      };
      feed: SurveyResponse[];
      byPerson: { label: string; positive: number; neutral: number; negative: number; total: number; csatPercent: number }[];
      byDepartment: { label: string; positive: number; neutral: number; negative: number; total: number; csatPercent: number }[];
      byTitle: { label: string; positive: number; neutral: number; negative: number; total: number; csatPercent: number }[];
      byCity: { label: string; positive: number; neutral: number; negative: number; total: number; csatPercent: number }[];
    }>(`/api/insights/${surveyId}?days=${days}`),
  markSurveyResponseFalse: (id: string, markedFalse: boolean, reason?: string) =>
    request<{ response: SurveyResponse }>(`/api/insights/responses/${id}/false`, {
      method: 'PATCH',
      body: JSON.stringify({ markedFalse, reason }),
    }),

  // Tracked Links & Mail Delivery
  listTrackedLinks: () => request<{ links: TrackedLink[] }>('/api/links'),
  createTrackedLink: (link: Partial<TrackedLink>) =>
    request<{ link: TrackedLink; finalUrl: string }>('/api/links', {
      method: 'POST',
      body: JSON.stringify(link),
    }),
  listMessages: () => request<{ messages: MailMessage[] }>('/api/mail/messages'),
  sendMail: (params: {
    fromEmail: string;
    toEmails: string[];
    ccEmails?: string[];
    subject: string;
    bodyHtml: string;
    isReply?: boolean;
    modeFilter?: 'cloud' | 'outlook' | 'all';
    deliverVia: 'simulator' | 'smtp' | 'microsoft_graph';
  }) =>
    request<{ message: MailMessage; evaluation: SimulationResult }>('/api/mail/send', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  listAddinTelemetry: () =>
    request<{ events: AddinTelemetryEvent[] }>('/api/outlook-addin/telemetry'),
};
