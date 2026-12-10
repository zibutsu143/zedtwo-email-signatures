import type {
  AdminMember,
  ConditionalPlaceholder,
  DirectoryUser,
  M365ProvisioningState,
  MicrosoftAuthStatus,
  OAuthConnectionRecord,
  OAuthStateRecord,
  SignatureRule,
  SignatureTemplate,
  SignupIntentRecord,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../../src/types/models.ts';
import {
  buildSubscriptionOrderRecord,
  computeTenantLicenseSummary,
} from './billingService.ts';
import { OUTLOOK_ADDIN_MANIFEST_VERSION, resolveClientComposeSignature } from './outlookAddin.ts';
import {
  entityBelongsToTenant,
  filterRulesForTenant,
  userBelongsToTenant,
} from './tenantIsolation.ts';

export class M365OAuthError extends Error {
  returnOrigin?: string;
  constructor(message: string, returnOrigin?: string) {
    super(message);
    this.name = 'M365OAuthError';
    this.returnOrigin = returnOrigin;
  }
}

export interface MicrosoftOAuthConfig {
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
}

export const MS_DELEGATED_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'User.Read',
  'User.Read.All',
  'GroupMember.Read.All',
  'Mail.Send',
];

export function isMicrosoftConfigured(cfg: MicrosoftOAuthConfig): boolean {
  return Boolean(cfg.clientId?.trim() && cfg.tenantId?.trim());
}

export function canSyncWithClientCredentials(cfg: MicrosoftOAuthConfig): boolean {
  return Boolean(cfg.clientId?.trim() && cfg.tenantId?.trim() && cfg.clientSecret?.trim());
}

export function toPublicAuthStatus(
  cfg: MicrosoftOAuthConfig,
  conn: OAuthConnectionRecord | null,
  localTenantId: string
): MicrosoftAuthStatus {
  const configured = isMicrosoftConfigured(cfg);
  const canSyncAppOnly = canSyncWithClientCredentials(cfg);
  if (!conn) {
    return {
      configured,
      connected: false,
      tenantId: localTenantId,
      msTenantId: cfg.tenantId?.trim() || null,
      organizationName: null,
      primaryDomain: null,
      accountName: null,
      accountEmail: null,
      expiresAt: null,
      hasRefreshToken: false,
      scopes: [],
      canSendMail: false,
      canSyncAppOnly,
      connectedAt: null,
      lastSyncAt: null,
      lastSyncCount: 0,
      lastError: null,
    };
  }
  const scopes = conn.scopes ?? [];
  return {
    configured,
    connected: Boolean(conn.accessToken || conn.refreshToken),
    tenantId: conn.tenantId,
    msTenantId: conn.msTenantId,
    organizationName: conn.organizationName || null,
    primaryDomain: conn.primaryDomain || null,
    accountName: conn.accountName || null,
    accountEmail: conn.accountEmail || null,
    expiresAt: conn.expiresAt || null,
    hasRefreshToken: Boolean(conn.refreshToken),
    scopes,
    canSendMail: scopes.some((s) => s.toLowerCase().includes('mail.send')),
    canSyncAppOnly,
    connectedAt: conn.connectedAt || null,
    lastSyncAt: conn.lastSyncAt ?? null,
    lastSyncCount: conn.lastSyncCount ?? 0,
    lastError: conn.lastError ?? null,
  };
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function generateRandomToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function computePkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function parseJwtPayload(token?: string): Record<string, unknown> | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    const padded = pad ? base64 + '='.repeat(4 - pad) : base64;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function resolveOAuthOrigin(params: {
  requestUrl: string;
  referer?: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  authBrokerOrigin?: string | null;
}): string {
  if (params.authBrokerOrigin?.trim()) {
    return params.authBrokerOrigin.trim().replace(/\/$/, '');
  }
  const parsed = new URL(params.requestUrl);
  // Canonicalize *.localhost:5173 (e.g. admin.localhost:5173, signatures.localhost:5173) to http://localhost:5173
  // so OAuth callback matches the registered local redirect URI in Microsoft Entra ID.
  if (params.referer) {
    try {
      const refUrl = new URL(params.referer);
      if (
        refUrl.origin === 'http://localhost:5173' ||
        refUrl.origin === 'http://127.0.0.1:5173' ||
        refUrl.hostname.endsWith('.localhost')
      ) {
        return `${refUrl.protocol}//localhost${refUrl.port ? `:${refUrl.port}` : ''}`;
      }
    } catch {
      // Ignore malformed referer
    }
  }
  if (parsed.hostname.endsWith('.localhost')) {
    return `${parsed.protocol}//localhost${parsed.port ? `:${parsed.port}` : ''}`;
  }
  if (params.forwardedHost) {
    const firstHost = params.forwardedHost.split(',')[0].trim();
    const proto = params.forwardedProto?.split(',')[0]?.trim() || parsed.protocol.replace(':', '');
    if (firstHost.endsWith('.localhost') || firstHost.includes('.localhost:')) {
      const port = firstHost.includes(':') ? `:${firstHost.split(':')[1]}` : '';
      return `${proto}://localhost${port}`;
    }
    return `${proto}://${firstHost}`;
  }
  return parsed.origin;
}

export function sanitizeReturnTo(raw?: string | null): string {
  if (!raw) return '/?app=admin';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  return '/?app=admin';
}

export function buildMicrosoftAuthorizeUrl(params: {
  msTenantId: string;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}): string {
  const url = new URL(
    `https://login.microsoftonline.com/${encodeURIComponent(params.msTenantId)}/oauth2/v2.0/authorize`
  );
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_mode', 'query');
  url.searchParams.set('scope', MS_DELEGATED_SCOPES.join(' '));
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  if (params.loginHint) {
    url.searchParams.set('login_hint', params.loginHint);
  }
  return url.toString();
}

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string[];
  idToken?: string;
}

async function postFormTokenRequest(
  msTenantId: string,
  bodyParams: Record<string, string>
): Promise<TokenExchangeResult> {
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(msTenantId)}/oauth2/v2.0/token`;
  const form = new URLSearchParams(bodyParams);
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error_description || json.error || `Microsoft token exchange failed (HTTP ${res.status})`
    );
  }
  const expiresSec = Number(json.expires_in) || 3600;
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token || '',
    expiresAt: new Date(Date.now() + expiresSec * 1000).toISOString(),
    scopes: (json.scope || '').split(/\s+/).filter(Boolean),
    idToken: json.id_token,
  };
}

export async function exchangeAuthorizationCode(params: {
  msTenantId: string;
  clientId: string;
  clientSecret?: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<TokenExchangeResult> {
  const form: Record<string, string> = {
    client_id: params.clientId,
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
    scope: MS_DELEGATED_SCOPES.join(' '),
  };
  if (params.clientSecret) {
    form.client_secret = params.clientSecret;
  }
  return postFormTokenRequest(params.msTenantId, form);
}

export async function refreshDelegatedToken(params: {
  msTenantId: string;
  clientId: string;
  clientSecret?: string;
  refreshToken: string;
}): Promise<TokenExchangeResult> {
  const form: Record<string, string> = {
    client_id: params.clientId,
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
    scope: MS_DELEGATED_SCOPES.join(' '),
  };
  if (params.clientSecret) {
    form.client_secret = params.clientSecret;
  }
  return postFormTokenRequest(params.msTenantId, form);
}

export async function acquireAppOnlyToken(params: {
  msTenantId: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenExchangeResult> {
  return postFormTokenRequest(params.msTenantId, {
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: 'client_credentials',
    scope: 'https://graph.microsoft.com/.default',
  });
}

async function graphGetJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { code?: string; message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `Microsoft Graph error (HTTP ${res.status})`);
  }
  return json;
}

export interface GraphProfileInfo {
  id: string;
  displayName: string;
  mail: string;
  userPrincipalName: string;
}

export async function fetchGraphMe(accessToken: string): Promise<GraphProfileInfo | null> {
  try {
    return await graphGetJson<GraphProfileInfo>(
      'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName',
      accessToken
    );
  } catch {
    return null;
  }
}

export interface GraphOrgInfo {
  organizationName: string;
  primaryDomain: string;
}

export async function fetchGraphOrganization(accessToken: string): Promise<GraphOrgInfo> {
  try {
    const data = await graphGetJson<{
      value?: {
        id: string;
        displayName?: string;
        verifiedDomains?: { name: string; isDefault?: boolean; isInitial?: boolean }[];
      }[];
    }>('https://graph.microsoft.com/v1.0/organization?$select=id,displayName,verifiedDomains', accessToken);
    const org = data.value?.[0];
    if (!org) return { organizationName: '', primaryDomain: '' };
    const defaultDomain =
      org.verifiedDomains?.find((d) => d.isDefault)?.name ||
      org.verifiedDomains?.find((d) => !d.isInitial)?.name ||
      org.verifiedDomains?.[0]?.name ||
      '';
    return {
      organizationName: org.displayName?.trim() || '',
      primaryDomain: defaultDomain.trim().toLowerCase(),
    };
  } catch {
    return { organizationName: '', primaryDomain: '' };
  }
}

interface RawGraphUser {
  id: string;
  userType?: string;
  displayName?: string;
  givenName?: string;
  surname?: string;
  mail?: string;
  userPrincipalName?: string;
  jobTitle?: string;
  department?: string;
  companyName?: string;
  officeLocation?: string;
  businessPhones?: string[];
  mobilePhone?: string;
  streetAddress?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  faxNumber?: string;
  otherMails?: string[];
  accountEnabled?: boolean;
}

function buildMonogramAvatarSvg(initials: string): string {
  const safe = (initials || 'U').replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || 'U';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84"><rect width="84" height="84" rx="10" fill="#2563eb"/><text x="42" y="51" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="bold" fill="#ffffff">${safe}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

async function fetchGraphUsers(accessToken: string): Promise<RawGraphUser[]> {
  const users: RawGraphUser[] = [];
  let nextUrl: string | undefined =
    'https://graph.microsoft.com/v1.0/users?$select=id,userType,displayName,givenName,surname,mail,userPrincipalName,jobTitle,department,companyName,officeLocation,businessPhones,mobilePhone,streetAddress,city,state,postalCode,country,faxNumber,otherMails,accountEnabled&$top=999';
  let pageCount = 0;

  while (nextUrl && pageCount < 8) {
    const page: { value?: RawGraphUser[]; '@odata.nextLink'?: string } = await graphGetJson(
      nextUrl,
      accessToken
    );
    if (Array.isArray(page.value)) {
      users.push(...page.value);
    }
    nextUrl = page['@odata.nextLink'];
    pageCount += 1;
  }
  return users;
}

async function fetchGraphGroupMembershipMap(accessToken: string): Promise<{
  userGroups: Map<string, string[]>;
  groupCount: number;
}> {
  const userGroups = new Map<string, string[]>();
  try {
    const data = await graphGetJson<{
      value?: {
        id: string;
        displayName?: string;
        members?: { id: string }[];
      }[];
    }>(
      'https://graph.microsoft.com/v1.0/groups?$select=id,displayName&$expand=members($select=id)&$top=200',
      accessToken
    );
    const groups = data.value ?? [];
    for (const grp of groups) {
      const groupName = grp.displayName?.trim();
      if (!groupName || !Array.isArray(grp.members)) continue;
      for (const m of grp.members) {
        if (!m.id) continue;
        const existing = userGroups.get(m.id) ?? [];
        if (!existing.includes(groupName)) existing.push(groupName);
        userGroups.set(m.id, existing);
      }
    }
    return { userGroups, groupCount: groups.length };
  } catch {
    return { userGroups, groupCount: 0 };
  }
}

async function fetchGraphUserPhotoDataUri(
  userId: string,
  accessToken: string
): Promise<string | null> {
  try {
    const res = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(userId)}/photo/$value`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 150_000) return null;
    let bin = '';
    for (let i = 0; i < buf.length; i += 1) bin += String.fromCharCode(buf[i]);
    return `data:${contentType};base64,${btoa(bin)}`;
  } catch {
    return null;
  }
}

export async function resolveActiveGraphToken(params: {
  config: MicrosoftOAuthConfig;
  connection: OAuthConnectionRecord | null;
  saveConnection: (conn: OAuthConnectionRecord) => Promise<unknown> | unknown;
  preferAppOnly?: boolean;
  msTenantOverride?: string;
}): Promise<{ token: string; mode: 'delegated' | 'application'; connection: OAuthConnectionRecord | null }> {
  const { config, connection, saveConnection, preferAppOnly, msTenantOverride } = params;
  const msTenantId = (msTenantOverride || connection?.msTenantId || config.tenantId || '').trim();
  const clientId = (config.clientId || '').trim();
  const clientSecret = (config.clientSecret || '').trim();

  if (!preferAppOnly && connection?.accessToken) {
    const expMs = new Date(connection.expiresAt).getTime();
    const needsRefresh = !Number.isFinite(expMs) || expMs - Date.now() < 180_000;
    if (!needsRefresh) {
      return { token: connection.accessToken, mode: 'delegated', connection };
    }
    if (connection.refreshToken && clientId && msTenantId) {
      try {
        const refreshed = await refreshDelegatedToken({
          msTenantId,
          clientId,
          clientSecret: clientSecret || undefined,
          refreshToken: connection.refreshToken,
        });
        const updated: OAuthConnectionRecord = {
          ...connection,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken || connection.refreshToken,
          expiresAt: refreshed.expiresAt,
          scopes: refreshed.scopes.length ? refreshed.scopes : connection.scopes,
          lastError: null,
        };
        await saveConnection(updated);
        return { token: updated.accessToken, mode: 'delegated', connection: updated };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Token refresh failed';
        await saveConnection({ ...connection, lastError: msg });
        if (!clientSecret) throw err;
      }
    }
  }

  if (clientId && msTenantId && clientSecret) {
    const appTok = await acquireAppOnlyToken({
      msTenantId,
      clientId,
      clientSecret,
    });
    return { token: appTok.accessToken, mode: 'application', connection };
  }

  throw new Error('Microsoft 365 OAuth is not connected and application credentials are missing.');
}

export interface SyncStorageAdapters {
  listUsers: () => Promise<DirectoryUser[]> | DirectoryUser[];
  saveUser: (user: DirectoryUser) => Promise<unknown> | unknown;
  deleteUser: (id: string) => Promise<unknown> | unknown;
  saveTenant: (tenant: Tenant) => Promise<unknown> | unknown;
  getConnection: (tenantId?: string) => Promise<OAuthConnectionRecord | null> | OAuthConnectionRecord | null;
  saveConnection: (conn: OAuthConnectionRecord) => Promise<unknown> | unknown;
}

export async function performMicrosoftDirectorySync(params: {
  config: MicrosoftOAuthConfig;
  tenant: Tenant;
  adapters: SyncStorageAdapters;
  replaceDemoUsers?: boolean;
  preferAppOnly?: boolean;
}): Promise<{
  tenant: Tenant;
  syncedUsers: number;
  groupsSynced: number;
  mode: 'delegated' | 'application' | 'local-cache';
  organizationName: string | null;
  primaryDomain: string | null;
  users: DirectoryUser[];
  message: string;
}> {
  const { config, tenant, adapters, replaceDemoUsers, preferAppOnly } = params;
  const conn = await adapters.getConnection(tenant.id);

  if (!conn?.accessToken && !canSyncWithClientCredentials(config)) {
    const updatedTenant: Tenant = { ...tenant, lastEntraSyncAt: new Date().toISOString() };
    await adapters.saveTenant(updatedTenant);
    const existingUsers = await adapters.listUsers();
    return {
      tenant: updatedTenant,
      syncedUsers: 0,
      groupsSynced: 0,
      mode: 'local-cache',
      organizationName: null,
      primaryDomain: null,
      users: existingUsers,
      message:
        'Local directory cache updated. Click "Connect Microsoft 365" to authenticate and sync live Entra ID users & groups.',
    };
  }

  const { token, mode, connection } = await resolveActiveGraphToken({
    config,
    connection: conn,
    saveConnection: (c) => adapters.saveConnection(c),
    preferAppOnly,
    msTenantOverride: tenant.msTenantId,
  });

  const [orgInfo, rawUsers, groupRes, existingUsers] = await Promise.all([
    fetchGraphOrganization(token),
    fetchGraphUsers(token),
    fetchGraphGroupMembershipMap(token),
    adapters.listUsers(),
  ]);

  const tenantUsersExisting = existingUsers.filter((u) =>
    userBelongsToTenant(u, tenant, tenant.id)
  );
  const existingByEmail = new Map<string, DirectoryUser>();
  for (const u of tenantUsersExisting) {
    existingByEmail.set(u.email.trim().toLowerCase(), u);
  }

  const eligibleUsers = rawUsers.filter((u) => {
    if (u.accountEnabled === false) return false;
    if (u.userType && u.userType.toLowerCase() !== 'member') return false;
    const upn = (u.userPrincipalName || '').trim().toLowerCase();
    const email = (u.mail || u.userPrincipalName || '').trim().toLowerCase();
    if (!email) return false;
    if (upn.includes('#ext#') || email.includes('#ext#')) return false;
    return true;
  });

  // Fetch profile photos for up to 10 synced users safely within Cloudflare subrequest limits
  const photoCandidates = eligibleUsers.slice(0, 10);
  const photoEntries = await Promise.all(
    photoCandidates.map(async (u) => ({
      id: u.id,
      photo: await fetchGraphUserPhotoDataUri(u.id, token),
    }))
  );
  const photoMap = new Map(photoEntries.map((p) => [p.id, p.photo]));

  const syncedEmails = new Set<string>();
  for (const gUser of eligibleUsers) {
    const email = (gUser.mail || gUser.userPrincipalName || '').trim().toLowerCase();
    syncedEmails.add(email);
    const prev = existingByEmail.get(email);
    const displayName =
      gUser.displayName?.trim() ||
      `${gUser.givenName || ''} ${gUser.surname || ''}`.trim() ||
      email.split('@')[0];
    const nameParts = displayName.split(/\s+/).filter(Boolean);
    const firstName = gUser.givenName?.trim() || nameParts[0] || email.split('@')[0];
    const lastName = gUser.surname?.trim() || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '');
    const initials = `${firstName[0] || 'U'}${lastName[0] || ''}`.toUpperCase();
    const groups = groupRes.userGroups.get(gUser.id) ?? prev?.groups ?? ['All Company'];

    const mappedUser: DirectoryUser = {
      id: prev?.id || `ms-${tenant.id.slice(-6)}-${gUser.id}`,
      tenantId: tenant.id,
      firstName,
      lastName,
      displayName,
      initials,
      email,
      title: gUser.jobTitle?.trim() || prev?.title || '',
      department: gUser.department?.trim() || prev?.department || 'General',
      company: gUser.companyName?.trim() || orgInfo.organizationName || prev?.company || tenant.name,
      office: gUser.officeLocation?.trim() || prev?.office || '',
      phone: gUser.businessPhones?.[0]?.trim() || prev?.phone || '',
      mobile: gUser.mobilePhone?.trim() || prev?.mobile || '',
      homePhone: prev?.homePhone || '',
      fax: gUser.faxNumber?.trim() || prev?.fax || '',
      pager: prev?.pager || '',
      street: gUser.streetAddress?.trim() || prev?.street || '',
      city: gUser.city?.trim() || prev?.city || '',
      state: gUser.state?.trim() || prev?.state || '',
      postalCode: gUser.postalCode?.trim() || prev?.postalCode || '',
      country: gUser.country?.trim() || prev?.country || '',
      postOfficeBox: prev?.postOfficeBox || '',
      webPage: prev?.webPage || (orgInfo.primaryDomain ? `https://${orgInfo.primaryDomain}` : ''),
      notes: prev?.notes || `Synced from Microsoft 365 (${mode})`,
      photoUrl: photoMap.get(gUser.id) || prev?.photoUrl || buildMonogramAvatarSvg(initials),
      groups,
      customAttributes: prev?.customAttributes ?? {},
      codeTwoAttributes: prev?.codeTwoAttributes ?? {},
      preferredOutlookSignatureId: prev?.preferredOutlookSignatureId,
    };

    await adapters.saveUser(mappedUser);
  }

  if (replaceDemoUsers) {
    for (const prev of existingUsers) {
      const belongsHere =
        prev.tenantId === tenant.id ||
        (!prev.tenantId &&
          (userBelongsToTenant(prev, tenant, tenant.id) ||
            prev.email.toLowerCase().endsWith('@northwind.io')));
      if (belongsHere && !syncedEmails.has(prev.email.trim().toLowerCase())) {
        await adapters.deleteUser(prev.id);
      }
    }
  }

  const allAfterSync = await adapters.listUsers();
  const nextDomain = orgInfo.primaryDomain || tenant.primaryDomain;
  const tenantAfterSync: Tenant = { ...tenant, primaryDomain: nextDomain };
  const finalUsers = allAfterSync.filter((u) =>
    userBelongsToTenant(u, tenantAfterSync, tenant.id)
  );
  const nextName =
    orgInfo.organizationName &&
    (tenant.name === 'Northwind Traders (Primary)' ||
      tenant.name === 'northwind.io' ||
      tenant.name === tenant.primaryDomain)
      ? orgInfo.organizationName
      : tenant.name;

  const prevProv = tenant.m365Provisioning;
  const nextProv: M365ProvisioningState = {
    msTenantId: tenant.msTenantId || connection?.msTenantId || prevProv?.msTenantId,
    oauthConnected: Boolean(connection?.accessToken || prevProv?.oauthConnected),
    directorySynced: true,
    defaultRulesProvisioned: Boolean(prevProv?.defaultRulesProvisioned),
    addinVerifiedLive: Boolean(prevProv?.addinVerifiedLive),
    lastAddinHeartbeatAt: prevProv?.lastAddinHeartbeatAt ?? null,
    lastAddinSenderEmail: prevProv?.lastAddinSenderEmail ?? null,
    lastAddinPlatform: prevProv?.lastAddinPlatform ?? null,
    lastAddinClientVersion: prevProv?.lastAddinClientVersion ?? null,
    lastProvisionedAt: prevProv?.lastProvisionedAt ?? null,
    deployedVersion: prevProv?.deployedVersion || OUTLOOK_ADDIN_MANIFEST_VERSION,
  };

  const provisionalTenant: Tenant = {
    ...tenant,
    name: nextName,
    primaryDomain: nextDomain,
    msTenantId: tenant.msTenantId || connection?.msTenantId,
    licensesUsed: finalUsers.length,
    lastEntraSyncAt: new Date().toISOString(),
    m365Provisioning: nextProv,
  };
  const licenseSummary = computeTenantLicenseSummary(provisionalTenant, finalUsers.length);
  const updatedTenant: Tenant = {
    ...provisionalTenant,
    licenseWarning: licenseSummary.overLimit ? licenseSummary.warningMessage : null,
  };
  await adapters.saveTenant(updatedTenant);

  if (connection) {
    await adapters.saveConnection({
      ...connection,
      organizationName: orgInfo.organizationName || connection.organizationName,
      primaryDomain: orgInfo.primaryDomain || connection.primaryDomain,
      lastSyncAt: updatedTenant.lastEntraSyncAt,
      lastSyncCount: eligibleUsers.length,
      lastError: null,
    });
  }

  return {
    tenant: updatedTenant,
    syncedUsers: eligibleUsers.length,
    groupsSynced: groupRes.groupCount,
    mode,
    organizationName: orgInfo.organizationName || null,
    primaryDomain: orgInfo.primaryDomain || null,
    users: finalUsers,
    message: `Synced ${eligibleUsers.length} user(s) and ${groupRes.groupCount} group(s) from Microsoft Graph (${mode}).`,
  };
}

export async function sendMailViaMicrosoftGraph(params: {
  config: MicrosoftOAuthConfig;
  connection: OAuthConnectionRecord | null;
  saveConnection: (conn: OAuthConnectionRecord) => Promise<unknown> | unknown;
  to: string[];
  cc?: string[];
  subject: string;
  html: string;
}): Promise<void> {
  const { connection } = params;
  if (!connection?.accessToken && !connection?.refreshToken) {
    throw new Error('Connect Microsoft 365 in Admin Panel first to send email via Microsoft Graph.');
  }
  const { token, mode } = await resolveActiveGraphToken({
    config: params.config,
    connection,
    saveConnection: params.saveConnection,
    preferAppOnly: false,
  });
  if (mode !== 'delegated') {
    throw new Error('Delegated Microsoft 365 sign-in is required to send via /me/sendMail.');
  }

  const payload = {
    message: {
      subject: params.subject,
      body: {
        contentType: 'HTML',
        content: params.html,
      },
      toRecipients: params.to.map((address) => ({ emailAddress: { address } })),
      ...(params.cc && params.cc.length > 0
        ? { ccRecipients: params.cc.map((address) => ({ emailAddress: { address } })) }
        : {}),
    },
    saveToSentItems: true,
  };

  const res = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(err.error?.message || `Microsoft Graph Mail.Send failed (HTTP ${res.status})`);
  }
}

export interface ProvisioningAdapters extends SyncStorageAdapters {
  listTenants: () => Promise<Tenant[]> | Tenant[];
  listRules: () => Promise<SignatureRule[]> | SignatureRule[];
  saveRule: (rule: SignatureRule) => Promise<unknown> | unknown;
  listTemplates: () => Promise<SignatureTemplate[]> | SignatureTemplate[];
  listAdmins: () => Promise<AdminMember[]> | AdminMember[];
  saveAdmin: (admin: AdminMember) => Promise<unknown> | unknown;
}

const FALLBACK_STARTER_HTML = `<table cellspacing="0" cellpadding="0" style="width:460px;border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;color:#111827;">
  <tr>
    <td style="border-left:3px solid #2563eb;padding-left:12px;">
      <div style="font-size:11.5pt;font-weight:bold;color:#0b0e14;">{First name} {Last name}</div>
      <div style="font-size:9.5pt;color:#4b5563;">{Title}{RT} &middot; {Department}{/RT}</div>
      <div style="font-size:9.5pt;font-weight:bold;color:#2563eb;margin-top:2px;">{Company}</div>
      <div style="font-size:9pt;color:#374151;margin-top:6px;">
        {RT}E: <a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a><br/>{/RT}
        {RT}P: {Phone} &nbsp; {/RT}{RT}W: <a href="{Web page}" style="color:#2563eb;text-decoration:none;">{Web page}</a>{/RT}
      </div>
    </td>
  </tr>
</table>`;

function buildStarterSignatureRule(params: {
  tenantId: string;
  kind: 'outlook' | 'cloud';
  tenantName: string;
  primaryDomain: string;
  priority: number;
  isPrimaryTenant: boolean;
  html: string;
  plainText: string;
  author: string;
}): SignatureRule {
  const nowIso = new Date().toISOString();
  const useDomainScope = !params.isPrimaryTenant && Boolean(params.primaryDomain);
  return {
    id: `rule-${params.kind}-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    tenantId: params.tenantId,
    kind: params.kind,
    name:
      params.kind === 'outlook'
        ? `${params.tenantName} — Client Compose Signature`
        : `${params.tenantName} — Cloud Signature`,
    description: `Automatically provisioned during Microsoft 365 onboarding for ${params.primaryDomain}.`,
    published: true,
    priority: params.priority,
    lastEditedAt: nowIso,
    lastEditedBy: params.author,
    senders: {
      include: [
        useDomainScope
          ? {
              id: `snd-${globalThis.crypto.randomUUID().slice(0, 6)}`,
              type: 'email_addresses',
              label: `Domain: *@${params.primaryDomain}`,
              values: [`*@${params.primaryDomain}`],
            }
          : {
              id: `snd-${globalThis.crypto.randomUUID().slice(0, 6)}`,
              type: 'all_senders',
              label: 'All senders',
              values: [],
            },
      ],
      exceptions: [],
    },
    recipients: {
      include: [
        {
          id: `rcp-${globalThis.crypto.randomUUID().slice(0, 6)}`,
          type: params.kind === 'outlook' ? 'all_recipients' : 'external_recipients',
          label: params.kind === 'outlook' ? 'All recipients' : 'External recipients',
          values: [],
        },
      ],
      exceptions: [],
    },
    keywords: { triggers: [], suppressions: [] },
    scheduler: {
      enabled: false,
      startDate: nowIso.slice(0, 10),
      endDate: '2027-12-31',
      daysOfWeek: [1, 2, 3, 4, 5],
      timeFrom: '00:00',
      timeTo: '23:59',
      timezone: 'UTC',
    },
    limiter: { enabled: false, maxCount: 1, perUnit: 'day' },
    logic: {
      ifApplied: 'stop',
      ifNotApplied: 'next',
      defaultForNew: params.kind === 'outlook',
      defaultForReplies: params.kind === 'outlook',
    },
    design: {
      conversationMode: 'same_every',
      convertPlainTextToHtml: true,
      signaturePosition: 'under_latest_reply',
      primaryHtml: params.html,
      primaryPlainText: params.plainText,
      subsequentHtml: '',
      subsequentPlainText: '',
      headerHtml: '',
      leftBannerHtml: '',
      rightBannerHtml: '',
      sectionBehaviors: {
        signature: { enabled: true, repeatMode: 'every_email', position: 'under_latest_reply' },
        header: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        leftBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        rightBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
      },
    },
  };
}

function ruleTargetsTenant(rule: SignatureRule, domain: string, isPrimary: boolean): boolean {
  const lowDomain = domain.trim().toLowerCase();
  return rule.senders.include.some((c) => {
    if (c.type === 'all_senders') return isPrimary;
    return c.values.some((v) => v.toLowerCase().includes(`@${lowDomain}`));
  });
}

function getNextRulePriority(existingRules: SignatureRule[], kind: 'outlook' | 'cloud', isPrimary: boolean): number {
  const sameKind = existingRules.filter((r) => r.kind === kind);
  if (!isPrimary) {
    const minPrio = sameKind.reduce((m, r) => Math.min(m, r.priority), 1);
    return minPrio - 1;
  }
  return sameKind.reduce((m, r) => Math.max(m, r.priority), 0) + 1;
}

export async function provisionMicrosoft365Tenant(params: {
  config: MicrosoftOAuthConfig;
  tenant: Tenant;
  adapters: ProvisioningAdapters;
  adminEmail?: string;
  adminName?: string;
  isPrimaryTenant?: boolean;
  preferAppOnly?: boolean;
}): Promise<{
  tenant: Tenant;
  syncedUsers: number;
  groupsSynced: number;
  rulesCreated: number;
  message: string;
}> {
  const syncRes = await performMicrosoftDirectorySync({
    config: params.config,
    tenant: params.tenant,
    adapters: params.adapters,
    preferAppOnly: params.preferAppOnly ?? false,
  });

  const syncedTenant = syncRes.tenant;
  const domain = syncedTenant.primaryDomain.toLowerCase();
  const isPrimary =
    params.isPrimaryTenant ?? (await params.adapters.listTenants())[0]?.id === syncedTenant.id;
  const [existingAdmins, existingRules, templates, conn] = await Promise.all([
    params.adapters.listAdmins(),
    params.adapters.listRules(),
    params.adapters.listTemplates(),
    params.adapters.getConnection(syncedTenant.id),
  ]);

  // 1. Ensure connecting M365 user is registered as Owner admin for this tenant
  const tenantAdmins = existingAdmins.filter((a) =>
    entityBelongsToTenant(a, syncedTenant.id, isPrimary ? syncedTenant.id : '')
  );
  if (
    params.adminEmail &&
    !tenantAdmins.some((a) => a.email.toLowerCase() === params.adminEmail!.toLowerCase())
  ) {
    await params.adapters.saveAdmin({
      id: `adm-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      tenantId: syncedTenant.id,
      name: params.adminName || params.adminEmail.split('@')[0],
      email: params.adminEmail,
      role: 'Owner',
      isGlobalAdmin: true,
      allowedRuleIds: [],
      createdAt: new Date().toISOString(),
    });
  }

  // 2. Ensure at least one published Client (outlook) rule and Cloud rule cover this tenant's domain
  const scopedRules = filterRulesForTenant(existingRules, syncedTenant, isPrimary ? syncedTenant.id : '');
  const starterTpl = templates.find((t) => t.id === 'tpl-09') || templates[0];
  const tplHtml = starterTpl?.html || FALLBACK_STARTER_HTML;
  const tplPlain = starterTpl?.plainText || '{First name} {Last name}\n{Title} | {Company}\n{E-mail}';
  const author = params.adminName || params.adminEmail || 'M365 Auto-Setup';

  let rulesCreated = 0;
  const hasOutlookRule = scopedRules.some(
    (r) => r.published && r.kind === 'outlook' && ruleTargetsTenant(r, domain, isPrimary)
  );
  if (!hasOutlookRule) {
    await params.adapters.saveRule(
      buildStarterSignatureRule({
        tenantId: syncedTenant.id,
        kind: 'outlook',
        tenantName: syncedTenant.name,
        primaryDomain: domain,
        priority: getNextRulePriority(scopedRules, 'outlook', isPrimary),
        isPrimaryTenant: isPrimary,
        html: tplHtml,
        plainText: tplPlain,
        author,
      })
    );
    rulesCreated += 1;
  }

  const hasCloudRule = scopedRules.some(
    (r) => r.published && r.kind === 'cloud' && ruleTargetsTenant(r, domain, isPrimary)
  );
  if (!hasCloudRule) {
    await params.adapters.saveRule(
      buildStarterSignatureRule({
        tenantId: syncedTenant.id,
        kind: 'cloud',
        tenantName: syncedTenant.name,
        primaryDomain: domain,
        priority: getNextRulePriority(scopedRules, 'cloud', isPrimary),
        isPrimaryTenant: isPrimary,
        html: tplHtml,
        plainText: tplPlain,
        author,
      })
    );
    rulesCreated += 1;
  }

  const nowIso = new Date().toISOString();
  const updatedTenant: Tenant = {
    ...syncedTenant,
    signatureMode: syncedTenant.signatureMode || 'combo',
    outlookAddin: {
      ...syncedTenant.outlookAddin,
      disableNativeSignatures: true,
      allowPreferredSignature: true,
      matchFromAddress: true,
      mobileEnabled: true,
    },
    m365Provisioning: {
      msTenantId: syncedTenant.msTenantId || conn?.msTenantId,
      oauthConnected: Boolean(conn?.accessToken || syncedTenant.m365Provisioning?.oauthConnected),
      directorySynced: syncRes.mode !== 'local-cache',
      defaultRulesProvisioned: true,
      addinVerifiedLive: Boolean(syncedTenant.m365Provisioning?.addinVerifiedLive),
      lastAddinHeartbeatAt: syncedTenant.m365Provisioning?.lastAddinHeartbeatAt ?? null,
      lastAddinSenderEmail: syncedTenant.m365Provisioning?.lastAddinSenderEmail ?? null,
      lastAddinPlatform: syncedTenant.m365Provisioning?.lastAddinPlatform ?? null,
      lastAddinClientVersion: syncedTenant.m365Provisioning?.lastAddinClientVersion ?? null,
      lastProvisionedAt: nowIso,
      deployedVersion: OUTLOOK_ADDIN_MANIFEST_VERSION,
    },
  };
  await params.adapters.saveTenant(updatedTenant);

  return {
    tenant: updatedTenant,
    syncedUsers: syncRes.syncedUsers,
    groupsSynced: syncRes.groupsSynced,
    rulesCreated,
    message: `Provisioned ${updatedTenant.name} (${domain}): synced ${syncRes.syncedUsers} user(s), ${rulesCreated} new starter rule(s) created.`,
  };
}

export function renderPowershellAddinDeployScript(params: {
  baseUrl: string;
  organizationDomain: string;
  tenantName: string;
}): string {
  const cleanBase = params.baseUrl.replace(/\/$/, '');
  const manifestUrl = `${cleanBase}/outlook-addin/manifest.xml`;
  const productId = '8e2f6e1a-5d22-4f9c-b2c1-991a8f347701';
  return `<#
.SYNOPSIS
  Automated ZedTwo Signatures Add-in Deployment for ${params.tenantName} (${params.organizationDomain})
.DESCRIPTION
  Installs or updates ZedTwo Signatures Add-in (Product ID ${productId}) across all Exchange Online
  mailboxes in ${params.organizationDomain} using the live Cloudflare-hosted manifest URL:
  ${manifestUrl}
  Once installed, all rule, template, and script edits deploy automatically with zero re-runs.
#>

$ErrorActionPreference = "Stop"

if (-not (Get-Module -ListAvailable -Name ExchangeOnlineManagement)) {
  Write-Host "Installing ExchangeOnlineManagement module..." -ForegroundColor Cyan
  Install-Module -Name ExchangeOnlineManagement -Scope CurrentUser -Force
}

Import-Module ExchangeOnlineManagement
Write-Host "Connecting to Exchange Online for ${params.organizationDomain}..." -ForegroundColor Cyan
Connect-ExchangeOnline -Organization "${params.organizationDomain}" -ShowBanner:$false

$manifestUrl = "${manifestUrl}"
$productId = "${productId}"

$existing = Get-App -OrganizationApp | Where-Object { $_.AppId -eq $productId }
if ($existing) {
  Write-Host "Updating existing ZedTwo Signatures Add-in ($($existing.AppVersion))..." -ForegroundColor Yellow
  Remove-App -Identity $existing.Identity -Confirm:$false
}

Write-Host "Deploying ZedTwo Signatures Add-in for Everyone..." -ForegroundColor Green
New-App -OrganizationApp -ProvidedTo Everyone -DefaultStateForUser Enabled -Url $manifestUrl

Get-App -OrganizationApp | Where-Object { $_.AppId -eq $productId } | Format-List DisplayName, AppId, AppVersion, Enabled, DefaultStateForUser
Write-Host "Done! Outlook Web and New Outlook automatically fetch live signatures from ${cleanBase}." -ForegroundColor Green
`;
}

export async function startMicrosoftOAuthLogin(params: {
  config: MicrosoftOAuthConfig;
  tenantId: string;
  requestUrl: string;
  referer?: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  authBrokerOrigin?: string | null;
  returnTo?: string | null;
  returnOrigin?: string | null;
  loginHint?: string;
  authority?: 'tenant' | 'organizations';
  onboardNewClient?: boolean;
  sso?: boolean;
  signupIntentId?: string | null;
  saveState: (record: OAuthStateRecord) => Promise<void> | void;
}): Promise<{ authorizeUrl: string; redirectUri: string; state: string; authority: 'tenant' | 'organizations' }> {
  const clientId = (params.config.clientId || '').trim();
  const authorityMode: 'tenant' | 'organizations' =
    params.onboardNewClient ||
    params.sso ||
    params.authority === 'organizations' ||
    !params.config.tenantId?.trim()
      ? 'organizations'
      : 'tenant';
  const msTenantId =
    authorityMode === 'organizations'
      ? 'organizations'
      : (params.config.tenantId || '').trim();

  if (!msTenantId || !clientId) {
    throw new Error('Microsoft 365 OAuth is not configured (missing MS_CLIENT_ID).');
  }

  const origin = resolveOAuthOrigin({
    requestUrl: params.requestUrl,
    referer: params.referer,
    forwardedProto: params.forwardedProto,
    forwardedHost: params.forwardedHost,
    authBrokerOrigin: params.authBrokerOrigin,
  });
  const redirectUri = `${origin}/api/auth/microsoft/callback`;
  const state = generateRandomToken(24);
  const codeVerifier = generateRandomToken(36);
  const codeChallenge = await computePkceChallenge(codeVerifier);

  await params.saveState({
    state,
    codeVerifier,
    tenantId: params.tenantId,
    redirectUri,
    returnTo: sanitizeReturnTo(params.returnTo),
    returnOrigin: params.returnOrigin?.trim() || undefined,
    createdAt: new Date().toISOString(),
    onboardNewClient: Boolean(params.onboardNewClient),
    sso: Boolean(params.sso),
    signupIntentId: params.signupIntentId?.trim() || undefined,
    authority: authorityMode,
  });

  const authorizeUrl = buildMicrosoftAuthorizeUrl({
    msTenantId,
    clientId,
    redirectUri,
    state,
    codeChallenge,
    loginHint: params.loginHint,
  });

  return { authorizeUrl, redirectUri, state, authority: authorityMode };
}

export async function completeMicrosoftOAuthCallback(params: {
  config: MicrosoftOAuthConfig;
  code: string;
  state: string;
  consumeState: (state: string) => Promise<OAuthStateRecord | null> | OAuthStateRecord | null;
  consumeSignupIntent?: (id: string) => Promise<SignupIntentRecord | null> | SignupIntentRecord | null;
  listSubscriptionPlans?: () => Promise<SubscriptionPlan[]> | SubscriptionPlan[];
  saveSubscriptionOrder?: (order: SubscriptionOrder) => Promise<SubscriptionOrder> | SubscriptionOrder;
  getTenantById: (id: string) => Promise<Tenant | null> | Tenant | null;
  adapters: ProvisioningAdapters;
}): Promise<{
  returnTo: string;
  returnOrigin?: string;
  sso: boolean;
  tenantId: string;
  tenant: Tenant | null;
  msTenantId: string;
  accountEmail: string;
  accountName: string;
  organizationName: string | null;
  syncedUsers: number;
  rulesCreated: number;
  createdNewTenant: boolean;
  subscriptionActivated: boolean;
}> {
  const stored = await params.consumeState(params.state);
  if (!stored) {
    throw new M365OAuthError(
      'Invalid or expired OAuth state. Please try connecting Microsoft 365 again.'
    );
  }

  try {
    const signupIntent =
      stored.signupIntentId && params.consumeSignupIntent
        ? await params.consumeSignupIntent(stored.signupIntentId)
        : null;

    const msTenantId =
      stored.authority === 'organizations'
        ? 'organizations'
        : (params.config.tenantId || 'organizations').trim();
    const clientId = (params.config.clientId || '').trim();
    const clientSecret = (params.config.clientSecret || '').trim();
    if (!msTenantId || !clientId) {
      throw new M365OAuthError(
        'Microsoft 365 OAuth credentials are missing on the server.',
        stored.returnOrigin
      );
    }

    const tokens = await exchangeAuthorizationCode({
      msTenantId,
      clientId,
      clientSecret: clientSecret || undefined,
      code: params.code,
      redirectUri: stored.redirectUri,
      codeVerifier: stored.codeVerifier,
    });

    const claims = parseJwtPayload(tokens.idToken);
    const [me, org] = await Promise.all([
      fetchGraphMe(tokens.accessToken),
      fetchGraphOrganization(tokens.accessToken),
    ]);

    const accountEmail =
      me?.mail ||
      me?.userPrincipalName ||
      String(claims?.preferred_username || claims?.email || claims?.upn || '') ||
      '';
    const accountName = me?.displayName || String(claims?.name || accountEmail || 'Microsoft 365 User');
    const accountObjectId = me?.id || String(claims?.oid || '');
    const resolvedMsTenantId = String(claims?.tid || msTenantId);
    const resolvedDomain = (org.primaryDomain || accountEmail.split('@')[1] || '').trim().toLowerCase();

    const existingTenants = await params.adapters.listTenants();
    const isOnboardingOrSignup = Boolean(stored.onboardNewClient || signupIntent);
    const isPlainSsoSignIn = Boolean(stored.sso && !isOnboardingOrSignup);

    let targetTenant =
      existingTenants.find((t) => t.msTenantId && t.msTenantId === resolvedMsTenantId) ||
      existingTenants.find(
        (t) =>
          resolvedDomain &&
          t.primaryDomain.toLowerCase() === resolvedDomain &&
          (!t.msTenantId || t.msTenantId === resolvedMsTenantId)
      ) ||
      null;

    let createdNewTenant = false;
    let subscriptionActivated = false;

    if (isPlainSsoSignIn) {
      if (!targetTenant) {
        throw new M365OAuthError(
          `No ZedTwo subscription found for ${accountEmail} (${resolvedDomain || resolvedMsTenantId}). Please click "Sign up & Buy Subscription" first.`,
          stored.returnOrigin
        );
      }
      if (targetTenant.msTenantId && targetTenant.msTenantId !== resolvedMsTenantId) {
        throw new M365OAuthError(
          `Microsoft account ${accountEmail} belongs to a different Entra tenant than ${targetTenant.name}.`,
          stored.returnOrigin
        );
      }
      if (targetTenant.isBlocked) {
        throw new M365OAuthError(
          `Organization suspended: ${targetTenant.blockedReason || 'Contact platform administrator.'}`,
          stored.returnOrigin
        );
      }
    } else if (!targetTenant && isOnboardingOrSignup) {
      const firstSeeded = existingTenants[0];
      const newTenantId = `tenant-${resolvedMsTenantId.slice(0, 8)}`;
      const fallbackSeats = signupIntent?.seats || 10;
      const isTrial = signupIntent ? signupIntent.startAsTrial : true;
      targetTenant = {
        id: newTenantId,
        name:
          signupIntent?.organizationName?.trim() ||
          org.organizationName ||
          resolvedDomain ||
          'Microsoft 365 Organization',
        primaryDomain: resolvedDomain || 'microsoft365.local',
        msTenantId: resolvedMsTenantId,
        region: firstSeeded?.region || 'US East (Virginia)',
        plan: 'Enterprise Annual',
        planId: signupIntent?.planId || 'plan-enterprise',
        billingCycle: signupIntent?.billingCycle || 'annual',
        billingEmail: signupIntent?.billingEmail || accountEmail,
        subscriptionStatus: isTrial ? 'Trial (14 days left)' : 'Active',
        licensesTotal: fallbackSeats,
        licensesUsed: 1,
        signatureMode: 'combo',
        autoresponderEnabled: true,
        surveysEnabled: true,
        sentItemsUpdateEnabled: true,
        lastEntraSyncAt: new Date().toISOString(),
        outlookAddin: {
          mobileEnabled: true,
          disableNativeSignatures: true,
          matchFromAddress: true,
          allowPreferredSignature: true,
          allowSwitchCloudOutlook: true,
          hideUserInfoLink: false,
          composeNotifications: true,
        },
        smtp: {
          enabled: false,
          host: 'smtp.mailprovider.example',
          port: 587,
          secure: false,
          user: '',
          pass: '',
          fromName: org.organizationName || resolvedDomain || 'Mail Gateway',
          fromEmail: resolvedDomain ? `signatures@${resolvedDomain}` : 'signatures@example.com',
        },
        m365Provisioning: {
          msTenantId: resolvedMsTenantId,
          oauthConnected: true,
          directorySynced: false,
          defaultRulesProvisioned: false,
          addinVerifiedLive: false,
          lastAddinHeartbeatAt: null,
          lastAddinSenderEmail: null,
          lastAddinPlatform: null,
          lastAddinClientVersion: null,
          lastProvisionedAt: null,
          deployedVersion: OUTLOOK_ADDIN_MANIFEST_VERSION,
        },
      };
      await params.adapters.saveTenant(targetTenant);
      createdNewTenant = true;
    } else if (!targetTenant) {
      // Explicit Admin Connect Microsoft 365 for stored.tenantId
      const requestedTenant = (await params.getTenantById(stored.tenantId)) ?? existingTenants[0] ?? null;
      if (!requestedTenant) {
        throw new M365OAuthError('Target organization tenant was not found.', stored.returnOrigin);
      }
      if (requestedTenant.msTenantId && requestedTenant.msTenantId !== resolvedMsTenantId) {
        throw new M365OAuthError(
          `Microsoft account ${accountEmail} belongs to a different Entra tenant than ${requestedTenant.name} (${requestedTenant.primaryDomain}).`,
          stored.returnOrigin
        );
      }
      targetTenant = requestedTenant;
    }

    if (!targetTenant.msTenantId) {
      targetTenant = { ...targetTenant, msTenantId: resolvedMsTenantId };
      await params.adapters.saveTenant(targetTenant);
    }

    if (signupIntent && params.listSubscriptionPlans && params.saveSubscriptionOrder) {
      const plans = await params.listSubscriptionPlans();
      const chosenPlan = plans.find((p) => p.id === signupIntent.planId) ?? plans[0];
      if (chosenPlan) {
        const { order, updatedTenant } = buildSubscriptionOrderRecord({
          id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenant: targetTenant,
          plan: chosenPlan,
          billingCycle: signupIntent.billingCycle,
          seats: signupIntent.seats,
          startAsTrial: signupIntent.startAsTrial,
          paymentMethod: signupIntent.paymentMethodLabel,
          buyerEmail: signupIntent.billingEmail || accountEmail,
          buyerName: accountName,
        });
        targetTenant = updatedTenant;
        await params.adapters.saveTenant(targetTenant);
        await params.saveSubscriptionOrder(order);
        subscriptionActivated = true;
      }
    }

    const finalTenantId = targetTenant.id;
    const existingConn = await params.adapters.getConnection(finalTenantId);
    const hasValidOtherConn =
      Boolean(existingConn?.tenantId === finalTenantId && existingConn.accessToken);
    const shouldPersistConnAndSync =
      !isPlainSsoSignIn || !hasValidOtherConn || Boolean(targetTenant.m365Provisioning?.oauthConnected === false);

    let syncedUsers = 0;
    let rulesCreated = 0;
    let organizationName: string | null = targetTenant.name || org.organizationName || null;

    if (shouldPersistConnAndSync) {
      const conn: OAuthConnectionRecord = {
        tenantId: finalTenantId,
        provider: 'microsoft',
        msTenantId: resolvedMsTenantId,
        organizationName: org.organizationName,
        primaryDomain: resolvedDomain,
        accountObjectId,
        accountName,
        accountEmail,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
        scopes: tokens.scopes.length ? tokens.scopes : MS_DELEGATED_SCOPES,
        connectedAt: new Date().toISOString(),
        lastSyncAt: null,
        lastSyncCount: 0,
        lastError: null,
      };
      await params.adapters.saveConnection(conn);

      try {
        const provRes = await provisionMicrosoft365Tenant({
          config: params.config,
          tenant: targetTenant,
          adapters: {
            ...params.adapters,
            getConnection: (tid) => params.adapters.getConnection(tid || finalTenantId),
            saveConnection: (c) => params.adapters.saveConnection(c),
          },
          adminEmail: accountEmail,
          adminName: accountName,
          isPrimaryTenant: existingTenants[0]?.id === targetTenant.id && !createdNewTenant,
          preferAppOnly: false,
        });
        targetTenant = provRes.tenant;
        syncedUsers = provRes.syncedUsers;
        rulesCreated = provRes.rulesCreated;
        organizationName = provRes.tenant.name || organizationName;
      } catch (syncErr) {
        const msg = syncErr instanceof Error ? syncErr.message : 'Initial provisioning warning';
        await params.adapters.saveConnection({ ...conn, lastError: msg });
      }
    }

    return {
      returnTo: stored.returnTo,
      returnOrigin: stored.returnOrigin,
      sso: Boolean(stored.sso || signupIntent),
      tenantId: finalTenantId,
      tenant: targetTenant,
      msTenantId: resolvedMsTenantId,
      accountEmail,
      accountName,
      organizationName,
      syncedUsers,
      rulesCreated,
      createdNewTenant,
      subscriptionActivated,
    };
  } catch (err) {
    if (err instanceof M365OAuthError) {
      if (!err.returnOrigin && stored.returnOrigin) err.returnOrigin = stored.returnOrigin;
      throw err;
    }
    const msg = err instanceof Error ? err.message : 'Microsoft 365 callback failed';
    throw new M365OAuthError(msg, stored.returnOrigin);
  }
}

export interface ProvisioningCheckItem {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export async function verifyMicrosoftTenantSetup(params: {
  config: MicrosoftOAuthConfig;
  tenant: Tenant;
  connection: OAuthConnectionRecord | null;
  rules: SignatureRule[];
  users: DirectoryUser[];
  conditionals: ConditionalPlaceholder[];
  baseUrl: string;
}): Promise<{
  ok: boolean;
  tenant: Tenant;
  checks: ProvisioningCheckItem[];
  addinManifestUrl: string;
  sampleComposeMatch: { matched: boolean; ruleName: string | null; testedEmail: string };
}> {
  const cleanBase = params.baseUrl.replace(/\/$/, '');
  const domain = params.tenant.primaryDomain.toLowerCase();
  const domainUsers = params.users.filter((u) => u.email.toLowerCase().endsWith(`@${domain}`));
  const sampleEmail = domainUsers[0]?.email || params.connection?.accountEmail || params.users[0]?.email || `user@${domain}`;

  const composeEval = await resolveClientComposeSignature(
    {
      fromEmail: sampleEmail,
      toEmails: [],
      isReply: false,
      baseUrl: cleanBase,
    },
    {
      tenant: params.tenant,
      rules: params.rules,
      users: params.users,
      conditionals: params.conditionals,
    }
  );

  const hasOAuth = Boolean(params.connection?.accessToken || canSyncWithClientCredentials(params.config));
  const hasUsers = domainUsers.length > 0 || Boolean(params.tenant.m365Provisioning?.directorySynced);
  const hasClientRules = composeEval.insert;
  const hasHeartbeat = Boolean(params.tenant.m365Provisioning?.addinVerifiedLive);
  const deployedVer = params.tenant.m365Provisioning?.deployedVersion || '';
  const manifestUpToDate = !deployedVer || deployedVer === OUTLOOK_ADDIN_MANIFEST_VERSION;

  const checks: ProvisioningCheckItem[] = [
    {
      id: 'oauth',
      label: 'Microsoft 365 OAuth & Graph Permissions',
      ok: hasOAuth,
      detail: params.connection?.accountEmail
        ? `Authenticated as ${params.connection.accountEmail} (${params.connection.msTenantId})`
        : hasOAuth
          ? 'App-only credentials active; connect an admin account to enable delegated Mail.Send'
          : 'Not connected yet — click Onboard / Connect Microsoft 365',
    },
    {
      id: 'directory',
      label: `Directory Users Synced (@${domain})`,
      ok: hasUsers,
      detail: `${domainUsers.length} user(s) in @${domain} (${params.users.length} total cached)`,
    },
    {
      id: 'rules',
      label: 'Published Client Compose Signature Rule',
      ok: hasClientRules,
      detail: hasClientRules
        ? `Matched "${composeEval.ruleName}" for ${sampleEmail}`
        : composeEval.reason || 'No active client-side rule matched',
    },
    {
      id: 'auto_sync',
      label: 'Manifest Mobile & Live Rule Sync',
      ok: manifestUpToDate,
      detail: manifestUpToDate
        ? `Manifest v${OUTLOOK_ADDIN_MANIFEST_VERSION} (Desktop + Web + MobileFormFactor iOS/Android) active; rule edits sync live via no-store.`
        : `M365 Integrated Apps is still on v${deployedVer}; upload manifest v${OUTLOOK_ADDIN_MANIFEST_VERSION} (or run PS1) so Outlook on iOS receives <MobileFormFactor>.`,
    },
    {
      id: 'addin_install',
      label: 'Outlook Add-in Client Activation Heartbeat',
      ok: hasHeartbeat,
      detail: hasHeartbeat
        ? `Live activation recorded (${params.tenant.m365Provisioning?.lastAddinSenderEmail || sampleEmail}${params.tenant.m365Provisioning?.lastAddinPlatform ? ` on ${params.tenant.m365Provisioning.lastAddinPlatform}` : ''} at ${params.tenant.m365Provisioning?.lastAddinHeartbeatAt})`
        : 'Pending first Outlook compose event (deploy once via M365 Integrated Apps, AppSource, or the 1-command PowerShell script)',
    },
  ];

  return {
    ok: hasOAuth && hasUsers && hasClientRules,
    tenant: params.tenant,
    checks,
    addinManifestUrl: `${cleanBase}/outlook-addin/manifest.xml`,
    sampleComposeMatch: {
      matched: composeEval.insert,
      ruleName: composeEval.ruleName,
      testedEmail: sampleEmail,
    },
  };
}
