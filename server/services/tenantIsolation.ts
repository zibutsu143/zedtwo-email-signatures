import type {
  DirectoryUser,
  PlatformSettings,
  SignatureRule,
  Tenant,
} from '../../src/types/models.ts';

export function userBelongsToTenant(
  user: DirectoryUser,
  tenant: Tenant,
  primaryTenantId: string
): boolean {
  if (user.tenantId) {
    return user.tenantId === tenant.id;
  }
  const email = (user.email || '').trim().toLowerCase();
  const atIdx = email.lastIndexOf('@');
  const emailDomain = atIdx >= 0 ? email.slice(atIdx + 1) : '';
  const tenantDomain = (tenant.primaryDomain || '').trim().toLowerCase();
  if (tenantDomain && emailDomain === tenantDomain) {
    return true;
  }
  if (
    tenant.id === primaryTenantId &&
    tenantDomain === 'northwind.io' &&
    emailDomain === 'northwind.io'
  ) {
    return true;
  }
  return false;
}

export function entityBelongsToTenant<T extends { tenantId?: string }>(
  item: T,
  tenantId: string,
  primaryTenantId: string
): boolean {
  if (item.tenantId) {
    return item.tenantId === tenantId;
  }
  return tenantId === primaryTenantId;
}

export function resolveTenantContext(
  tenants: Tenant[],
  sessionTenantId?: string | null
): { tenant: Tenant; primaryTenantId: string } {
  const primaryTenantId = tenants[0]?.id || 'tenant-northwind';
  const matched =
    (sessionTenantId ? tenants.find((t) => t.id === sessionTenantId) : null) ?? tenants[0];
  return { tenant: matched, primaryTenantId };
}

export function filterRulesForTenant(
  rules: SignatureRule[],
  tenant: Tenant,
  primaryTenantId: string
): SignatureRule[] {
  const domain = (tenant.primaryDomain || '').trim().toLowerCase();
  return rules.filter((r) => {
    if (r.tenantId) return r.tenantId === tenant.id;
    // Legacy rules without explicit tenantId belong only to primary tenant,
    // UNLESS the rule explicitly targets another tenant's domain in senders.include
    if (tenant.id === primaryTenantId) {
      return true;
    }
    if (!domain) return false;
    return r.senders.include.some((c) =>
      c.values.some((v) => v.toLowerCase().includes(`@${domain}`))
    );
  });
}

export function checkTenantBlocked(
  tenant: Tenant | null | undefined,
  platformSettings?: PlatformSettings | null
): { blocked: boolean; reason?: string } {
  if (!tenant) return { blocked: false };
  if (tenant.isBlocked) {
    return {
      blocked: true,
      reason: tenant.blockedReason || 'Organization access has been suspended by a platform administrator.',
    };
  }
  if (
    platformSettings?.enforceBlockOnExpired &&
    (tenant.subscriptionStatus === 'Expired' || tenant.subscriptionStatus === 'Canceled')
  ) {
    return {
      blocked: true,
      reason: `Organization subscription is ${tenant.subscriptionStatus}. Renew or contact platform support to restore service.`,
    };
  }
  return { blocked: false };
}
