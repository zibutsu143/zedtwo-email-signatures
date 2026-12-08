import type {
  DirectoryUser,
  MicrosoftAuthStatus,
  OAuthConnectionRecord,
  OAuthStateRecord,
  Tenant,
} from '../../src/types/models.ts';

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
}): string {
  const parsed = new URL(params.requestUrl);
  // When running Vite dev proxy on port 5173 forwarding /api -> localhost:3488,
  // preserve the browser's localhost:5173 origin so the callback matches the registered redirect URI.
  if (params.referer) {
    try {
      const refOrigin = new URL(params.referer).origin;
      if (
        refOrigin === 'http://localhost:5173' ||
        refOrigin === 'http://127.0.0.1:5173'
      ) {
        return 'http://localhost:5173';
      }
    } catch {
      // Ignore malformed referer
    }
  }
  if (params.forwardedHost) {
    const proto = params.forwardedProto?.split(',')[0]?.trim() || parsed.protocol.replace(':', '');
    return `${proto}://${params.forwardedHost.split(',')[0].trim()}`;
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
    'https://graph.microsoft.com/v1.0/users?$select=id,displayName,givenName,surname,mail,userPrincipalName,jobTitle,department,companyName,officeLocation,businessPhones,mobilePhone,streetAddress,city,state,postalCode,country,faxNumber,otherMails,accountEnabled&$top=999';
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
}): Promise<{ token: string; mode: 'delegated' | 'application'; connection: OAuthConnectionRecord | null }> {
  const { config, connection, saveConnection, preferAppOnly } = params;
  const msTenantId = (connection?.msTenantId || config.tenantId || '').trim();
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
  getConnection: () => Promise<OAuthConnectionRecord | null> | OAuthConnectionRecord | null;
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
  const conn = await adapters.getConnection();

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
  });

  const [orgInfo, rawUsers, groupRes, existingUsers] = await Promise.all([
    fetchGraphOrganization(token),
    fetchGraphUsers(token),
    fetchGraphGroupMembershipMap(token),
    adapters.listUsers(),
  ]);

  const existingByEmail = new Map<string, DirectoryUser>();
  for (const u of existingUsers) {
    existingByEmail.set(u.email.trim().toLowerCase(), u);
  }

  const eligibleUsers = rawUsers.filter((u) => {
    if (u.accountEnabled === false) return false;
    const email = (u.mail || u.userPrincipalName || '').trim();
    if (!email) return false;
    if (email.includes('#EXT#') && !u.mail) return false;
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
      id: prev?.id || `ms-${gUser.id}`,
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
      if (!syncedEmails.has(prev.email.trim().toLowerCase())) {
        await adapters.deleteUser(prev.id);
      }
    }
  }

  const finalUsers = await adapters.listUsers();
  const nextDomain = orgInfo.primaryDomain || tenant.primaryDomain;
  const nextName =
    orgInfo.organizationName &&
    (tenant.name === 'Northwind Traders (Primary)' || tenant.name === tenant.primaryDomain)
      ? orgInfo.organizationName
      : tenant.name;

  const updatedTenant: Tenant = {
    ...tenant,
    name: nextName,
    primaryDomain: nextDomain,
    licensesUsed: finalUsers.length,
    lastEntraSyncAt: new Date().toISOString(),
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

export async function startMicrosoftOAuthLogin(params: {
  config: MicrosoftOAuthConfig;
  tenantId: string;
  requestUrl: string;
  referer?: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  returnTo?: string | null;
  loginHint?: string;
  saveState: (record: OAuthStateRecord) => Promise<void> | void;
}): Promise<{ authorizeUrl: string; redirectUri: string; state: string }> {
  const msTenantId = (params.config.tenantId || '').trim();
  const clientId = (params.config.clientId || '').trim();
  if (!msTenantId || !clientId) {
    throw new Error('Microsoft 365 OAuth is not configured (missing MS_TENANT_ID or MS_CLIENT_ID).');
  }

  const origin = resolveOAuthOrigin({
    requestUrl: params.requestUrl,
    referer: params.referer,
    forwardedProto: params.forwardedProto,
    forwardedHost: params.forwardedHost,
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
    createdAt: new Date().toISOString(),
  });

  const authorizeUrl = buildMicrosoftAuthorizeUrl({
    msTenantId,
    clientId,
    redirectUri,
    state,
    codeChallenge,
    loginHint: params.loginHint,
  });

  return { authorizeUrl, redirectUri, state };
}

export async function completeMicrosoftOAuthCallback(params: {
  config: MicrosoftOAuthConfig;
  code: string;
  state: string;
  consumeState: (state: string) => Promise<OAuthStateRecord | null> | OAuthStateRecord | null;
  getTenantById: (id: string) => Promise<Tenant | null> | Tenant | null;
  adapters: SyncStorageAdapters;
}): Promise<{
  returnTo: string;
  tenantId: string;
  accountEmail: string;
  organizationName: string | null;
  syncedUsers: number;
}> {
  const stored = await params.consumeState(params.state);
  if (!stored) {
    throw new Error('Invalid or expired OAuth state. Please try connecting Microsoft 365 again.');
  }

  const msTenantId = (params.config.tenantId || '').trim();
  const clientId = (params.config.clientId || '').trim();
  const clientSecret = (params.config.clientSecret || '').trim();
  if (!msTenantId || !clientId) {
    throw new Error('Microsoft 365 OAuth credentials are missing on the server.');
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

  const conn: OAuthConnectionRecord = {
    tenantId: stored.tenantId,
    provider: 'microsoft',
    msTenantId: resolvedMsTenantId,
    organizationName: org.organizationName,
    primaryDomain: org.primaryDomain,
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

  let syncedUsers = 0;
  let organizationName: string | null = org.organizationName || null;
  const tenant = await params.getTenantById(stored.tenantId);
  if (tenant) {
    try {
      const syncRes = await performMicrosoftDirectorySync({
        config: params.config,
        tenant,
        adapters: params.adapters,
        preferAppOnly: false,
      });
      syncedUsers = syncRes.syncedUsers;
      organizationName = syncRes.organizationName || organizationName;
    } catch (syncErr) {
      const msg = syncErr instanceof Error ? syncErr.message : 'Initial directory sync warning';
      await params.adapters.saveConnection({ ...conn, lastError: msg });
    }
  }

  return {
    returnTo: stored.returnTo,
    tenantId: stored.tenantId,
    accountEmail,
    organizationName,
    syncedUsers,
  };
}
