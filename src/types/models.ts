export type AppId =
  | 'signatures'
  | 'admin'
  | 'addin'
  | 'attributes'
  | 'user-info'
  | 'insights'
  | 'delivery';

export type SignatureMode = 'cloud' | 'outlook' | 'combo';
export type RuleKind = 'cloud' | 'outlook' | 'autoresponder';

export interface OutlookAddinSettings {
  mobileEnabled: boolean;
  disableNativeSignatures: boolean;
  matchFromAddress: boolean;
  allowPreferredSignature: boolean;
  allowSwitchCloudOutlook: boolean;
  hideUserInfoLink: boolean;
  composeNotifications: boolean;
}

export interface SmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
}

export interface AddinTelemetryEvent {
  id: string;
  stage: string;
  platform: string;
  userAgent: string;
  detail: string;
  createdAt: string;
}

export interface M365ProvisioningState {
  msTenantId?: string;
  oauthConnected: boolean;
  directorySynced: boolean;
  defaultRulesProvisioned: boolean;
  addinVerifiedLive: boolean;
  lastAddinHeartbeatAt: string | null;
  lastAddinSenderEmail: string | null;
  lastAddinPlatform?: string | null;
  lastAddinClientVersion?: string | null;
  lastProvisionedAt: string | null;
  deployedVersion: string;
}

export interface Tenant {
  id: string;
  name: string;
  primaryDomain: string;
  msTenantId?: string;
  region: string;
  plan: string;
  planId?: string;
  billingCycle?: 'monthly' | 'annual';
  billingEmail?: string;
  subscriptionStatus: 'Active' | 'Trial (14 days left)' | 'Expired' | 'Past Due' | 'Canceled';
  subscriptionExpiresAt?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  licenseWarning?: string | null;
  isBlocked?: boolean;
  blockedReason?: string | null;
  blockedAt?: string | null;
  licensesTotal: number;
  licensesUsed: number;
  signatureMode: SignatureMode;
  autoresponderEnabled: boolean;
  surveysEnabled: boolean;
  sentItemsUpdateEnabled: boolean;
  lastEntraSyncAt: string;
  outlookAddin: OutlookAddinSettings;
  smtp: SmtpConfig;
  m365Provisioning?: M365ProvisioningState;
}

export interface AdminMember {
  id: string;
  tenantId?: string;
  name: string;
  email: string;
  role: 'Owner' | 'Access rights admin' | 'Signature rule admin' | 'Attributes admin';
  isGlobalAdmin: boolean;
  allowedRuleIds: string[];
  createdAt: string;
}

export interface DirectoryUser {
  id: string;
  tenantId?: string;
  firstName: string;
  lastName: string;
  displayName: string;
  initials: string;
  email: string;
  title: string;
  department: string;
  company: string;
  office: string;
  phone: string;
  mobile: string;
  homePhone: string;
  fax: string;
  pager: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  postOfficeBox: string;
  webPage: string;
  notes: string;
  photoUrl: string;
  groups: string[];
  customAttributes: Record<string, string>;
  codeTwoAttributes: Record<string, string>;
  preferredOutlookSignatureId?: string;
}

export interface AttributeConfig {
  key: string;
  label: string;
  source: 'entra' | 'codetwo';
  placeholderTag: string;
  visible: boolean;
  editable: boolean;
  defaultValue?: string;
}

export type SenderConditionType =
  | 'all_senders'
  | 'selected_senders'
  | 'group_members'
  | 'entra_filter'
  | 'email_addresses';

export type RecipientConditionType =
  | 'all_recipients'
  | 'internal_recipients'
  | 'external_recipients'
  | 'group_members'
  | 'email_addresses';

export interface ConditionItem {
  id: string;
  type: SenderConditionType | RecipientConditionType;
  label: string;
  values: string[];
  filterField?: string;
  filterOperator?: 'equals' | 'not_equals' | 'contains' | 'starts_with';
  filterValue?: string;
}

export interface KeywordCondition {
  id: string;
  phrase: string;
  searchIn: 'subject_and_body' | 'subject' | 'body';
  removePhrase: boolean;
}

export interface SchedulerConfig {
  enabled: boolean;
  startDate: string;
  endDate: string;
  daysOfWeek: number[];
  timeFrom: string;
  timeTo: string;
  timezone: string;
}

export type SectionRepeatMode =
  | 'every_email'
  | 'first_only'
  | 'first_and_remove_subsequent'
  | 'every_and_deduplicate';

export type SignaturePosition = 'under_latest_reply' | 'very_bottom';

export interface SectionBehavior {
  enabled: boolean;
  repeatMode: SectionRepeatMode;
  position: SignaturePosition;
}

export interface AutoReplyConfig {
  fromMode: 'original_recipient' | 'custom_address' | 'user';
  fromAddress: string;
  toMode: 'original_sender' | 'custom';
  cc: string;
  bcc: string;
  subject: string;
  originalEmailBehavior: 'keep_below' | 'remove' | 'attach';
}

export interface SignatureRule {
  id: string;
  tenantId?: string;
  kind: RuleKind;
  name: string;
  description: string;
  published: boolean;
  priority: number;
  lastEditedAt: string;
  lastEditedBy: string;
  senders: {
    include: ConditionItem[];
    exceptions: ConditionItem[];
  };
  recipients: {
    include: ConditionItem[];
    exceptions: ConditionItem[];
  };
  keywords: {
    triggers: KeywordCondition[];
    suppressions: KeywordCondition[];
  };
  scheduler: SchedulerConfig;
  limiter: {
    enabled: boolean;
    maxCount: number;
    perUnit: 'day' | 'hour';
  };
  logic: {
    ifApplied: 'stop' | 'next';
    ifNotApplied: 'next' | 'stop';
    defaultForNew: boolean;
    defaultForReplies: boolean;
  };
  design: {
    conversationMode:
      | 'same_every'
      | 'different_first_subsequent'
      | 'first_only'
      | 'custom';
    convertPlainTextToHtml: boolean;
    signaturePosition: SignaturePosition;
    primaryHtml: string;
    primaryPlainText: string;
    subsequentHtml: string;
    subsequentPlainText: string;
    headerHtml: string;
    leftBannerHtml: string;
    rightBannerHtml: string;
    sectionBehaviors: {
      signature: SectionBehavior;
      header: SectionBehavior;
      leftBanner: SectionBehavior;
      rightBanner: SectionBehavior;
    };
    autoReply?: AutoReplyConfig;
  };
}

export interface SignatureTemplate {
  id: string;
  tenantId?: string;
  name: string;
  category:
    | 'Auto reply'
    | 'Banner'
    | 'Disclaimer'
    | 'Layout only'
    | 'Logo'
    | 'Photo'
    | 'Social links'
    | 'Text only'
    | 'Custom';
  tags: string[];
  description: string;
  html: string;
  plainText: string;
  isBuiltIn: boolean;
  createdAt: string;
}

export interface ConditionalRuleBranch {
  id: string;
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'is_empty' | 'is_not_empty';
  value: string;
  outputHtml: string;
}

export interface ConditionalPlaceholder {
  id: string;
  tenantId?: string;
  name: string;
  branches: ConditionalRuleBranch[];
  fallbackHtml: string;
  updatedAt: string;
}

export interface Survey {
  id: string;
  tenantId?: string;
  name: string;
  scale: 3 | 4 | 5;
  iconStyle: 'smileys' | 'stars' | 'thumbs';
  iconSize: number;
  questionText: string;
  labels: string[];
  thankYou: {
    logoUrl: string;
    title: string;
    message: string;
    allowComments: boolean;
    commentPrompt: string;
  };
  notifications: {
    enabled: boolean;
    frequency: 'hourly' | 'daily' | 'weekly' | 'monthly';
    recipients: string[];
    onlyNegativeOrNeutral: boolean;
    onlyWithComments: boolean;
  };
  createdAt: string;
}

export interface SurveyResponse {
  id: string;
  surveyId: string;
  score: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  senderEmail: string;
  senderName: string;
  senderDepartment: string;
  senderTitle: string;
  senderCity: string;
  recipientEmail: string;
  ruleId: string;
  ruleName: string;
  comment: string;
  markedFalse: boolean;
  falseReason: string;
  createdAt: string;
}

export interface TrackedLink {
  id: string;
  tenantId?: string;
  ruleId: string;
  label: string;
  destinationUrl: string;
  trackingProvider: 'none' | 'google_analytics' | 'woopra' | 'matomo';
  utmCampaign: string;
  utmSource: string;
  utmMedium: string;
  utmContent: string;
  utmTerm: string;
  clicks: number;
  lastClickedAt: string | null;
}

export interface MailMessage {
  id: string;
  tenantId?: string;
  fromEmail: string;
  fromName: string;
  toEmails: string[];
  ccEmails: string[];
  subject: string;
  bodyHtml: string;
  bodyPlain: string;
  finalHtml: string;
  finalPlain: string;
  isReply: boolean;
  appliedRuleIds: string[];
  appliedRuleNames: string[];
  autoReplies: { ruleName: string; to: string; subject: string; html: string }[];
  deliveredVia: 'simulator' | 'smtp' | 'microsoft_graph';
  sentAt: string;
}

export interface OAuthStateRecord {
  state: string;
  codeVerifier: string;
  tenantId: string;
  redirectUri: string;
  returnTo: string;
  returnOrigin?: string;
  createdAt: string;
  onboardNewClient?: boolean;
  sso?: boolean;
  signupIntentId?: string;
  authority?: 'tenant' | 'organizations';
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  tagline: string;
  description: string;
  pricePerSeatMonthly: number;
  annualDiscountPercent: number;
  minSeats: number;
  maxSeats: number;
  trialDays: number;
  features: string[];
  isPublic: boolean;
  isCustom?: boolean;
  createdAt: string;
}

export interface SubscriptionOrder {
  id: string;
  tenantId: string;
  tenantName: string;
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  seatsPurchased: number;
  unitPriceMonthly: number;
  totalAmountMvr: number;
  totalAmountUsd?: number;
  currency: 'MVR';
  status: 'paid' | 'trial' | 'pending' | 'failed' | 'refunded';
  paymentMethod: string;
  buyerEmail: string;
  buyerName: string;
  stripeSessionId?: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
}

export interface LicenseStatusSummary {
  tenantId: string;
  tenantName: string;
  planId: string;
  planName: string;
  subscriptionStatus: Tenant['subscriptionStatus'];
  licensesTotal: number;
  licensesUsed: number;
  remainingSeats: number;
  utilizationPercent: number;
  overLimit: boolean;
  atLimit: boolean;
  overageCount: number;
  canAddUsers: boolean;
  warningMessage: string | null;
}

export interface AppOriginMap {
  admin: string;
  signatures: string;
  hub: string;
  authBroker: string;
}

export interface AuthSessionRecord {
  id: string;
  userEmail: string;
  userName: string;
  tenantId: string;
  msTenantId?: string;
  role: AdminMember['role'] | 'Member';
  isGlobalAdmin: boolean;
  allowedRuleIds: string[];
  createdAt: string;
  expiresAt: string;
}

export interface SsoTicketRecord {
  ticket: string;
  sessionId: string;
  targetApp: AppId;
  redirectTo: string;
  createdAt: string;
  expiresAt: string;
}

export interface SignupIntentRecord {
  id: string;
  organizationName: string;
  billingEmail: string;
  planId: string;
  billingCycle: 'monthly' | 'annual';
  seats: number;
  startAsTrial: boolean;
  paymentMethodLabel: string;
  returnOrigin: string;
  createdAt: string;
}

export interface AuthSessionUser {
  sessionId: string;
  email: string;
  name: string;
  tenantId: string;
  msTenantId?: string;
  role: AdminMember['role'] | 'Member';
  isGlobalAdmin: boolean;
  allowedRuleIds: string[];
  authenticatedAt: string;
  expiresAt: string;
}

export interface AuthSessionState {
  authenticated: boolean;
  ssoRequired: boolean;
  msConfigured: boolean;
  tenantBlocked?: boolean;
  blockedReason?: string | null;
  user: AuthSessionUser | null;
  tenant: Tenant | null;
  licenseSummary: LicenseStatusSummary | null;
  appUrls: AppOriginMap;
  currentApp: AppId;
}

export interface PlatformAdminRecord {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: 'Super Admin' | 'Billing Operator' | 'Platform Support';
  passwordHash: string;
  active: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformAdminPublic {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: PlatformAdminRecord['role'];
  active: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSessionRecord {
  id: string;
  adminId: string;
  username: string;
  displayName: string;
  role: PlatformAdminRecord['role'];
  createdAt: string;
  expiresAt: string;
}

export interface PlatformSettings {
  id: 'global';
  platformName: string;
  supportEmail: string;
  defaultTrialDays: number;
  defaultTrialSeats: number;
  maxSeatsPerOrg: number;
  billingCurrency: 'MVR';
  allowSelfServeSignup: boolean;
  enforceBlockOnExpired: boolean;
  maintenanceBanner: string;
  stripeEnabled: boolean;
  updatedAt: string;
}

export interface OAuthConnectionRecord {
  tenantId: string;
  provider: 'microsoft';
  msTenantId: string;
  organizationName: string;
  primaryDomain: string;
  accountObjectId: string;
  accountName: string;
  accountEmail: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string[];
  connectedAt: string;
  lastSyncAt: string | null;
  lastSyncCount: number;
  lastError: string | null;
}

export interface MicrosoftAuthStatus {
  configured: boolean;
  connected: boolean;
  tenantId: string;
  msTenantId: string | null;
  organizationName: string | null;
  primaryDomain: string | null;
  accountName: string | null;
  accountEmail: string | null;
  expiresAt: string | null;
  hasRefreshToken: boolean;
  scopes: string[];
  canSendMail: boolean;
  canSyncAppOnly: boolean;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastSyncCount: number;
  lastError: string | null;
}

export interface SimulationResult {
  matchedRules: {
    ruleId: string;
    ruleName: string;
    kind: RuleKind;
    matched: boolean;
    reasons: string[];
  }[];
  appliedRuleIds: string[];
  appliedRuleNames: string[];
  finalHtml: string;
  finalPlain: string;
  cleanedSubject: string;
  cleanedBodyHtml: string;
  autoReplies: {
    ruleId: string;
    ruleName: string;
    from: string;
    to: string;
    subject: string;
    html: string;
    rateLimited: boolean;
  }[];
  senderUsed: DirectoryUser | null;
}
