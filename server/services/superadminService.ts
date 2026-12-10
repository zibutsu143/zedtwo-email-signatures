import type {
  PlatformAdminPublic,
  PlatformAdminRecord,
  PlatformSessionRecord,
  PlatformSettings,
} from '../../src/types/models.ts';
import { generateOpaqueToken, parseCookieHeader } from './ssoService.ts';

export const SUPERADMIN_COOKIE_NAME = 'zedtwo_superadmin_session';
export const SUPERADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export async function hashPlatformPassword(password: string, existingSaltHex?: string): Promise<string> {
  const saltBytes = existingSaltHex
    ? fromHex(existingSaltHex)
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltCopy = new Uint8Array(saltBytes);
  const enc = new TextEncoder().encode(password);
  const key = await globalThis.crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveBits']);
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return `pbkdf2_sha256$${toHex(saltCopy)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPlatformPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2_sha256') return false;
  const [, saltHex] = parts;
  const candidate = await hashPlatformPassword(password, saltHex);
  if (candidate.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

export async function buildDefaultSuperAdminRecord(): Promise<PlatformAdminRecord> {
  const now = new Date().toISOString();
  return {
    id: 'sup-admin-root',
    username: 'admin',
    displayName: 'Platform Root Administrator',
    email: 'superadmin@zedtwo.local',
    role: 'Super Admin',
    passwordHash: await hashPlatformPassword('password'),
    active: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDefaultPlatformSettings(): PlatformSettings {
  return {
    id: 'global',
    platformName: 'ZedTwo Cloud Platform',
    supportEmail: 'support@zedtwo.local',
    defaultTrialDays: 14,
    defaultTrialSeats: 10,
    maxSeatsPerOrg: 10000,
    billingCurrency: 'MVR',
    allowSelfServeSignup: true,
    enforceBlockOnExpired: false,
    maintenanceBanner: '',
    stripeEnabled: false,
    updatedAt: new Date().toISOString(),
  };
}

export function toPublicPlatformAdmin(admin: PlatformAdminRecord): PlatformAdminPublic {
  return {
    id: admin.id,
    username: admin.username,
    displayName: admin.displayName,
    email: admin.email,
    role: admin.role,
    active: admin.active,
    lastLoginAt: admin.lastLoginAt ?? null,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
  };
}

export function createPlatformSessionRecord(admin: PlatformAdminRecord): PlatformSessionRecord {
  const now = Date.now();
  return {
    id: generateOpaqueToken(32),
    adminId: admin.id,
    username: admin.username,
    displayName: admin.displayName,
    role: admin.role,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SUPERADMIN_SESSION_TTL_MS).toISOString(),
  };
}

export function extractSuperadminSessionId(params: {
  cookieHeader?: string | null;
  authHeader?: string | null;
}): string | null {
  const auth = params.authHeader?.trim() || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookieHeader(params.cookieHeader);
  return cookies[SUPERADMIN_COOKIE_NAME] || null;
}

export function buildSuperadminCookieHeader(sessionId: string, secure: boolean): string {
  const maxAge = Math.floor(SUPERADMIN_SESSION_TTL_MS / 1000);
  return `${SUPERADMIN_COOKIE_NAME}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

export function buildClearSuperadminCookieHeader(secure: boolean): string {
  return `${SUPERADMIN_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}
