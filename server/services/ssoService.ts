import type {
  AdminMember,
  AuthSessionRecord,
  AuthSessionUser,
  DirectoryUser,
  SsoTicketRecord,
  Tenant,
} from '../../src/types/models.ts';
import { entityBelongsToTenant } from './tenantIsolation.ts';

export const SESSION_COOKIE_NAME = 'zedtwo_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SSO_TICKET_TTL_MS = 2 * 60 * 1000;

export function parseCookieHeader(header?: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionIdFromHeaders(params: {
  cookieHeader?: string | null;
  authHeader?: string | null;
}): string | null {
  const auth = params.authHeader?.trim() || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookieHeader(params.cookieHeader);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function isRequestSecure(reqUrl: string, forwardedProto?: string | null): boolean {
  if (forwardedProto?.split(',')[0]?.trim().toLowerCase() === 'https') return true;
  try {
    return new URL(reqUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildSessionCookieHeader(sessionId: string, secure: boolean): string {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

export function buildClearSessionCookieHeader(secure: boolean): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function generateOpaqueToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function resolveSessionUserAccess(params: {
  email: string;
  name: string;
  tenant: Tenant;
  msTenantId?: string;
  admins: AdminMember[];
  users: DirectoryUser[];
  forceOwner?: boolean;
  primaryTenantId?: string;
}): {
  role: AuthSessionRecord['role'];
  isGlobalAdmin: boolean;
  allowedRuleIds: string[];
} {
  const lower = params.email.trim().toLowerCase();
  const primaryId = params.primaryTenantId || params.tenant.id;
  const tenantAdmins = params.admins.filter((a) =>
    entityBelongsToTenant(a, params.tenant.id, primaryId)
  );
  const matchedAdmin = tenantAdmins.find((a) => a.email.trim().toLowerCase() === lower);
  if (matchedAdmin) {
    return {
      role: matchedAdmin.role,
      isGlobalAdmin: matchedAdmin.isGlobalAdmin,
      allowedRuleIds: matchedAdmin.allowedRuleIds,
    };
  }
  if (params.forceOwner) {
    return { role: 'Owner', isGlobalAdmin: true, allowedRuleIds: [] };
  }
  const onlySeedAdmins = tenantAdmins.every((a) => a.email.endsWith('@northwind.io'));
  if (tenantAdmins.length > 0 && onlySeedAdmins && !lower.endsWith('@northwind.io')) {
    return { role: 'Owner', isGlobalAdmin: true, allowedRuleIds: [] };
  }
  return { role: 'Member', isGlobalAdmin: false, allowedRuleIds: [] };
}

export function createSessionRecord(params: {
  userEmail: string;
  userName: string;
  tenant: Tenant;
  msTenantId?: string;
  admins: AdminMember[];
  users: DirectoryUser[];
  forceOwner?: boolean;
  primaryTenantId?: string;
}): AuthSessionRecord {
  const access = resolveSessionUserAccess({
    email: params.userEmail,
    name: params.userName,
    tenant: params.tenant,
    msTenantId: params.msTenantId,
    admins: params.admins,
    users: params.users,
    forceOwner: params.forceOwner,
    primaryTenantId: params.primaryTenantId,
  });
  const now = Date.now();
  return {
    id: generateOpaqueToken(32),
    userEmail: params.userEmail,
    userName: params.userName,
    tenantId: params.tenant.id,
    msTenantId: params.msTenantId,
    role: access.role,
    isGlobalAdmin: access.isGlobalAdmin,
    allowedRuleIds: access.allowedRuleIds,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
}

export function createSsoTicketRecord(params: {
  sessionId: string;
  targetApp: SsoTicketRecord['targetApp'];
  redirectTo?: string;
}): SsoTicketRecord {
  const now = Date.now();
  return {
    ticket: generateOpaqueToken(24),
    sessionId: params.sessionId,
    targetApp: params.targetApp,
    redirectTo: params.redirectTo || '/',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SSO_TICKET_TTL_MS).toISOString(),
  };
}

export function toPublicSessionUser(session: AuthSessionRecord): AuthSessionUser {
  return {
    sessionId: session.id,
    email: session.userEmail,
    name: session.userName,
    tenantId: session.tenantId,
    msTenantId: session.msTenantId,
    role: session.role,
    isGlobalAdmin: session.isGlobalAdmin,
    allowedRuleIds: session.allowedRuleIds,
    authenticatedAt: session.createdAt,
    expiresAt: session.expiresAt,
  };
}

/**
 * Returns true for API routes that are intentionally public without an active M365 SSO session:
 * - Health & runtime subdomain config
 * - Auth lifecycle (login, onboard, callback, session status, logout, sso ticket exchange)
 * - Public billing plan catalog & onboarding signup-intent creation
 * - Outlook Add-in compose endpoint & client-side telemetry beacon
 * - Optional Stripe webhook
 */
export function isPublicApiRoute(method: string, pathname: string): boolean {
  const m = method.toUpperCase();
  if (pathname === '/api/health' || pathname === '/api/runtime-config') return true;
  if (
    pathname === '/api/auth/session' ||
    pathname === '/api/auth/logout' ||
    pathname === '/api/auth/sso/complete' ||
    pathname === '/api/auth/sso/exchange' ||
    pathname === '/api/auth/microsoft/status' ||
    pathname === '/api/auth/microsoft/login' ||
    pathname === '/api/auth/microsoft/onboard' ||
    pathname === '/api/auth/microsoft/callback'
  ) {
    return true;
  }
  if (m === 'GET' && pathname === '/api/billing/plans') return true;
  if (m === 'POST' && pathname === '/api/billing/signup-intent') return true;
  if (m === 'POST' && pathname === '/api/billing/stripe/webhook') return true;
  if (m === 'POST' && pathname === '/api/outlook-addin/compose-signature') return true;
  if (m === 'POST' && pathname === '/api/outlook-addin/telemetry') return true;
  return false;
}
