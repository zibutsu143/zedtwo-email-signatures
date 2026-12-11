import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  Link2,
  LogOut,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type { AdminMember, AppId, MicrosoftAuthStatus, SignatureMode, Tenant } from '../../types/models.ts';
import { BillingSubscriptionsPanel } from './BillingSubscriptionsPanel.tsx';

interface AdminPanelAppProps {
  activeNav: string;
  tenants: Tenant[];
  admins: AdminMember[];
  onRefresh: () => Promise<void>;
  onNavigateApp: (app: AppId, nav?: string) => void;
}

export const AdminPanelApp: React.FC<AdminPanelAppProps> = ({
  activeNav,
  tenants,
  admins,
  onRefresh,
  onNavigateApp,
}) => {
  const [search, setSearch] = useState('');
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [drawerTab, setDrawerTab] = useState<
    | 'subscription'
    | 'licenses'
    | 'entra'
    | 'mode'
    | 'smtp'
    | 'outlook_addin'
    | 'siu'
    | 'autoresponder'
    | 'surveys'
  >('mode');
  const [addTenantOpen, setAddTenantOpen] = useState(false);
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantDomain, setNewTenantDomain] = useState('');
  const [newTenantRegion, setNewTenantRegion] = useState('US East (Virginia)');
  const [rowMenu, setRowMenu] = useState<{
    tenant: Tenant;
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);
  const [smtpDraft, setSmtpDraft] = useState<Tenant['smtp'] | null>(null);
  const [smtpTestResult, setSmtpTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [verifyReport, setVerifyReport] = useState<{
    ok: boolean;
    checks: { id: string; label: string; ok: boolean; detail: string }[];
    addinManifestUrl: string;
    sampleComposeMatch: { matched: boolean; ruleName: string | null; testedEmail: string };
  } | null>(null);
  const [replaceDemoOnSync, setReplaceDemoOnSync] = useState(false);
  const [msStatus, setMsStatus] = useState<MicrosoftAuthStatus | null>(null);
  const [oauthBanner, setOauthBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [regions, setRegions] = useState<{ name: string; status: string; latencyMs: number }[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminMember['role']>('Signature rule admin');

  const refreshMsStatus = async (tenantId?: string) => {
    const id = tenantId || selectedTenant?.id || tenants[0]?.id;
    if (!id) return;
    try {
      const res = await api.getMicrosoftAuthStatus(id);
      setMsStatus(res.status);
    } catch {
      // ignore transient status errors
    }
  };

  useEffect(() => {
    api.health().then((h) => setRegions(h.regions)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshMsStatus().catch(() => {});
  }, [tenants[0]?.id, selectedTenant?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const m365 = params.get('m365');
    if (!m365) return;
    if (m365 === 'connected') {
      const email = params.get('m365_email') || '';
      const synced = params.get('m365_synced') || '0';
      const rulesCreated = params.get('m365_rules_created') || '0';
      setOauthBanner({
        type: 'success',
        text: `Microsoft 365 provisioned${email ? ` (${email})` : ''} — synced ${synced} user(s) and ensured ${rulesCreated} new signature rule(s).`,
      });
      refreshMsStatus(params.get('m365_tenant_id') || undefined).catch(() => {});
      onRefresh().catch(() => {});
    } else if (m365 === 'error') {
      const msg = params.get('m365_message') || 'Microsoft 365 authorization failed.';
      setOauthBanner({ type: 'error', text: msg });
    }
    params.delete('m365');
    params.delete('m365_email');
    params.delete('m365_synced');
    params.delete('m365_rules_created');
    params.delete('m365_tenant_id');
    params.delete('m365_message');
    const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    window.history.replaceState({}, '', clean);
  }, []);

  useEffect(() => {
    if (selectedTenant) {
      const latest = tenants.find((t) => t.id === selectedTenant.id);
      if (latest) {
        setSelectedTenant(latest);
        setSmtpDraft(latest.smtp);
      }
    }
  }, [tenants]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRowMenu(null);
        setAddTenantOpen(false);
        setSelectedTenant(null);
      }
    };
    const closeMenu = () => setRowMenu(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, []);

  const openManageDrawer = (tenant: Tenant, tab: typeof drawerTab = 'mode') => {
    setSelectedTenant(tenant);
    setSmtpDraft(tenant.smtp);
    setSmtpTestResult(null);
    setDrawerTab(tab);
    setRowMenu(null);
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    await api.createTenant({
      name: newTenantName.trim(),
      primaryDomain: newTenantDomain.trim() || newTenantName.trim(),
      region: newTenantRegion,
    });
    setNewTenantName('');
    setNewTenantDomain('');
    setAddTenantOpen(false);
    await onRefresh();
  };

  const handleSyncTenant = async (tenantId: string) => {
    setSyncing(true);
    setSyncError(null);
    setSyncMsg(null);
    try {
      const r = await api.syncDirectory(tenantId, { replaceDemoUsers: replaceDemoOnSync });
      setSyncMsg(r.message);
      await Promise.all([onRefresh(), refreshMsStatus(tenantId)]);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Directory synchronization failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnectMicrosoft = async (tenantId: string) => {
    setSyncError(null);
    setSyncMsg(null);
    try {
      const res = await api.disconnectMicrosoft(tenantId);
      setMsStatus(res.status);
      setSyncMsg('Disconnected Microsoft 365 OAuth session.');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to disconnect.');
    }
  };

  const handleProvisionAndVerify = async (tenantId: string) => {
    setProvisioning(true);
    setSyncError(null);
    setSyncMsg(null);
    try {
      const prov = await api.provisionTenant(tenantId);
      const report = await api.verifyTenantProvisioning(tenantId);
      setVerifyReport(report);
      setSyncMsg(prov.message);
      await Promise.all([onRefresh(), refreshMsStatus(tenantId)]);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Automated Microsoft 365 provisioning failed.');
    } finally {
      setProvisioning(false);
    }
  };

  const handlePatchTenant = async (patch: Partial<Tenant>) => {
    if (!selectedTenant) return;
    await api.updateTenant(selectedTenant.id, patch);
    await onRefresh();
  };

  const filteredTenants = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.primaryDomain.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-4 sm:p-6 max-w-6xl space-y-6">
      {oauthBanner && (
        <div
          role={oauthBanner.type === 'error' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            oauthBanner.type === 'success'
              ? 'bg-[#DCFCE7] border-[#15803D]/40 text-[#166534]'
              : 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]'
          }`}
        >
          <span className="font-medium">{oauthBanner.text}</span>
          <button
            type="button"
            onClick={() => setOauthBanner(null)}
            aria-label="Dismiss notification"
            className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeNav === 'tenants' && (
        <div className="space-y-5">
          {tenants[0] && (
            <div className="zt-card overflow-hidden">
              <div className="bg-[#FFFFFF] text-[#0B0B0D] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#C2D5DC]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EBF3F5] border border-[#38A1DB] flex items-center justify-center text-[#192F60] shrink-0">
                    <Cloud className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xs font-bold tracking-wide uppercase text-[#0B0B0D]">
                      Microsoft 365 OAuth &amp; Graph Directory Sync
                    </div>
                    <div className="text-[11px] text-[#53727D] mt-0.5">
                      {msStatus?.connected
                        ? `Connected as ${msStatus.accountName || msStatus.accountEmail} (${msStatus.accountEmail}) · ${msStatus.organizationName || msStatus.primaryDomain || 'Microsoft 365'}`
                        : msStatus?.configured
                          ? 'OAuth credentials configured — connect a Microsoft 365 admin account to sync users, groups & enable Graph Mail.Send'
                          : 'Configure MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET to enable live OAuth 2.0'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={api.getMicrosoftOnboardUrl('/?app=admin')}
                    className="zt-btn-primary"
                    title="Sign in with a new client's Microsoft 365 Global Admin account to automatically create their tenant, sync directory users, and provision starter rules"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Onboard New Client (M365)
                  </a>
                  <a
                    href={api.getMicrosoftLoginUrl(tenants[0].id, '/?app=admin')}
                    className="zt-btn-secondary border-[#53727D]"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" />
                    {msStatus?.connected ? 'Reconnect M365' : 'Connect Microsoft 365'}
                  </a>
                  <button
                    type="button"
                    disabled={syncing || provisioning}
                    onClick={() => handleProvisionAndVerify(tenants[0].id)}
                    className="zt-btn-secondary"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${(syncing || provisioning) ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {provisioning ? 'Provisioning...' : 'Auto-Configure & Verify'}
                  </button>
                  <a
                    href={api.getPowershellDeployUrl(tenants[0].id)}
                    download
                    className="zt-btn-secondary"
                    title="Download 1-command Exchange Online PowerShell script to install ZedTwo Signatures Add-in across a client's Microsoft 365 tenant"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    PS1 Deploy Script
                  </a>
                  {msStatus?.connected && (
                    <button
                      type="button"
                      onClick={() => handleDisconnectMicrosoft(tenants[0].id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 bg-[#FFFFFF] hover:bg-[#FEE2E2] border border-[#53727D]/70 hover:border-[#B91C1C]/60 text-[#1E293B] hover:text-[#991B1B] text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
              <div className="px-4 py-2.5 bg-[#EBF3F5] text-[11px] text-[#1E293B] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Status:{' '}
                    <b className={msStatus?.connected ? 'text-[#166534]' : 'text-[#0B0B0D]'}>
                      {msStatus?.connected ? 'Connected (Delegated + App Sync)' : msStatus?.canSyncAppOnly ? 'Ready (App-Only Sync Available)' : 'Not connected'}
                    </b>
                  </span>
                  {msStatus?.lastSyncAt && (
                    <span>
                      Last Graph Sync: <b className="text-[#0B0B0D]">{new Date(msStatus.lastSyncAt).toLocaleString()}</b> ({msStatus.lastSyncCount} users)
                    </span>
                  )}
                  {msStatus?.canSendMail && (
                    <span className="px-2 py-0.5 rounded-md bg-[#38A1DB]/20 border border-[#38A1DB] text-[#0B0B0D] font-semibold">
                      Mail.Send Active
                    </span>
                  )}
                </div>
                <label htmlFor="admin-replace-demo" className="inline-flex items-center gap-1.5 cursor-pointer text-[#1E293B]">
                  <input
                    id="admin-replace-demo"
                    name="replaceDemoOnSync"
                    type="checkbox"
                    checked={replaceDemoOnSync}
                    onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                    className="accent-[#192F60]"
                  />
                  Replace local sample users during sync
                </label>
              </div>
              {(syncMsg || syncError || msStatus?.lastError || verifyReport || tenants[0]?.m365Provisioning?.addinVerifiedLive) && (
                <div className="px-4 py-3 bg-[#F8FBF8] border-t border-[#C2D5DC] text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#1E293B]">
                    <span className="inline-flex flex-wrap items-center gap-1 text-[#166534] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Live Rule &amp; JS Auto-Sync Active (
                      <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-[#FFFFFF] border border-[#15803D]/30 whitespace-nowrap">no-store</code>)
                    </span>
                    {tenants[0]?.m365Provisioning?.addinVerifiedLive ? (
                      <span className="inline-flex items-center gap-1 text-[#166534] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Client Add-in Heartbeat Active ({tenants[0].m365Provisioning.lastAddinSenderEmail}
                        {tenants[0].m365Provisioning.lastAddinPlatform ? ` · ${tenants[0].m365Provisioning.lastAddinPlatform}` : ''}
                        {tenants[0].m365Provisioning.deployedVersion ? ` · v${tenants[0].m365Provisioning.deployedVersion}` : ''})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#92400E]">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#B45309]" aria-hidden="true" /> Initial M365 Tenant Add-in Install: deploy once via Integrated Apps / AppSource / PS1 script; all rule edits auto-update afterward
                      </span>
                    )}
                    {tenants[0]?.m365Provisioning?.deployedVersion &&
                      tenants[0].m365Provisioning.deployedVersion !== '1.0.5.0' && (
                        <span className="inline-flex items-center gap-1 text-[#92400E] font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#B45309]" aria-hidden="true" /> M365 Integrated Apps on v{tenants[0].m365Provisioning.deployedVersion} &mdash; update to v1.0.5.0 for Outlook on iOS
                        </span>
                      )}
                  </div>
                  {verifyReport && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      {verifyReport.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className={`px-3 py-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                            chk.ok
                              ? 'bg-[#DCFCE7] border-[#15803D]/40 text-[#166534]'
                              : 'bg-[#FEF3C7] border-[#B45309]/40 text-[#92400E]'
                          }`}
                        >
                          {chk.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] mt-0.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-[#B45309] mt-0.5 shrink-0" aria-hidden="true" />
                          )}
                          <div>
                            <div className="font-semibold">{chk.label}</div>
                            <div className="text-[10px] opacity-90">{chk.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {syncMsg && <div className="text-[#166534] font-medium">{syncMsg}</div>}
                  {(syncError || msStatus?.lastError) && (
                    <div className="text-[#991B1B] font-medium">{syncError || msStatus?.lastError}</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={api.getMicrosoftOnboardUrl('/?app=admin')}
                className="zt-btn-secondary border-[#53727D] py-2.5 tracking-wide"
              >
                <Sparkles className="w-4 h-4 text-[#155E8A]" aria-hidden="true" />
                ONBOARD CLIENT VIA MICROSOFT 365
              </a>
              <button
                type="button"
                onClick={() => setAddTenantOpen(true)}
                className="zt-btn-primary py-2.5 tracking-wide"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                ADD TENANT
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#53727D] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="admin-tenant-search"
                name="adminTenantSearch"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tenants..."
                aria-label="Search tenants"
                className="zt-input pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="zt-table-wrap overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="zt-table-head">
                    <th className="py-3 px-4">Tenant name &uarr;</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Subscription plan</th>
                    <th className="py-3 px-4">Subscription status</th>
                    <th className="py-3 px-4">Licenses</th>
                    <th className="py-3 px-4">Region</th>
                    <th className="py-3 px-4 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C2D5DC]/80">
                  {filteredTenants.map((tenant) => (
                    <tr key={tenant.id} className="hover:bg-[#EBF3F5]/65 transition-colors">
                      <td className="py-4 px-4 font-semibold text-[#0B0B0D]">
                        <button
                          type="button"
                          onClick={() => openManageDrawer(tenant, 'mode')}
                          className="hover:text-[#155E8A] cursor-pointer text-left transition-colors"
                        >
                          {tenant.name}
                        </button>
                        <div className="text-[11px] font-normal text-[#53727D] mt-0.5">
                          <span className="font-mono text-[#1E293B]">{tenant.primaryDomain}</span> &middot; Mode:{' '}
                          {tenant.signatureMode.toUpperCase()} &middot;{' '}
                          {tenant.m365Provisioning?.addinVerifiedLive
                            ? 'Live Add-in Verified'
                            : tenant.m365Provisioning?.defaultRulesProvisioned
                              ? 'Auto-Provisioned'
                              : tenant.smtp.enabled
                                ? 'SMTP Connected'
                                : 'Cloud/Client Ready'}
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        {tenant.isBlocked ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEE2E2] border border-[#B91C1C]/40 text-[#991B1B] font-semibold text-xs whitespace-nowrap">
                            <AlertCircle className="w-3.5 h-3.5 text-[#991B1B] shrink-0" aria-hidden="true" />
                            Blocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#15803D]/40 text-[#166534] font-semibold text-xs whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
                            OK
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-[#1E293B]">{tenant.plan}</td>
                      <td className="py-4 px-4">
                        <span
                          className={`font-medium text-xs whitespace-nowrap ${
                            tenant.subscriptionStatus === 'Expired' || tenant.subscriptionStatus === 'Canceled'
                              ? 'text-[#991B1B]'
                              : tenant.subscriptionStatus.startsWith('Trial') || tenant.subscriptionStatus === 'Past Due'
                              ? 'text-[#92400E]'
                              : 'text-[#166534]'
                          }`}
                        >
                          {tenant.subscriptionStatus}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-[#1E293B] font-medium tabular-nums whitespace-nowrap">
                        {tenant.licensesUsed} / {tenant.licensesTotal}
                      </td>
                      <td className="py-4 px-4 text-[#1E293B] text-xs">{tenant.region}</td>
                      <td className="py-4 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            if (rowMenu?.tenant.id === tenant.id) {
                              setRowMenu(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const openUpward = window.innerHeight - rect.bottom < 200;
                            setRowMenu({
                              tenant,
                              ...(openUpward
                                ? { bottom: window.innerHeight - rect.top + 6 }
                                : { top: rect.bottom + 6 }),
                              right: Math.max(12, window.innerWidth - rect.right),
                            });
                          }}
                          aria-label={`Actions for ${tenant.name}`}
                          aria-expanded={rowMenu?.tenant.id === tenant.id}
                          className="p-1.5 rounded-lg hover:bg-[#EBF3F5] cursor-pointer text-[#53727D] hover:text-[#0B0B0D] transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddTenantOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-dashed border-[#53727D] rounded-lg text-xs text-[#192F60] hover:border-[#192F60] hover:bg-[#EBF3F5] cursor-pointer transition-colors font-medium"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add tenant
          </button>

          {rowMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setRowMenu(null)} />
              <div
                style={{ top: rowMenu.top, bottom: rowMenu.bottom, right: rowMenu.right }}
                className="fixed z-50 w-64 max-w-[calc(100vw-24px)] bg-[#FFFFFF] border border-[#53727D]/70 rounded-xl shadow-xl py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setRowMenu(null);
                    onNavigateApp('signatures');
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#0B0B0D] cursor-pointer"
                >
                  Manage signatures &amp; auto replies
                </button>
                <button
                  type="button"
                  onClick={() => openManageDrawer(rowMenu.tenant, 'mode')}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#0B0B0D] cursor-pointer"
                >
                  Tenant &amp; subscription settings
                </button>
                <button
                  type="button"
                  onClick={() => openManageDrawer(rowMenu.tenant, 'entra')}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#0B0B0D] cursor-pointer"
                >
                  Microsoft 365 OAuth &amp; Directory Sync
                </button>
                <button
                  type="button"
                  onClick={() => openManageDrawer(rowMenu.tenant, 'smtp')}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#0B0B0D] cursor-pointer"
                >
                  Configure SMTP mail gateway
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeNav === 'billing' && (
        <BillingSubscriptionsPanel tenants={tenants} onRefresh={onRefresh} />
      )}

      {activeNav === 'service-status' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Service status &amp; Regional Health</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {regions.map((r) => (
              <div key={r.name} className="zt-card p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#DCFCE7] border border-[#15803D]/40 flex items-center justify-center">
                    <Activity className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-[#0B0B0D]">{r.name}</div>
                    <div className="text-xs text-[#53727D]">Cloud Relay &amp; Signature Engine</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] border border-[#15803D]/40 text-[#166534] text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#166534]" aria-hidden="true" />
                    {r.status}
                  </span>
                  <div className="text-[11px] font-mono text-[#53727D] mt-1 tabular-nums">{r.latencyMs} ms</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeNav === 'account-admins' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Account &amp; admins</h2>
              <p className="text-xs text-[#53727D] mt-0.5">
                Delegate signature management, attribute updates, or full tenant administration.
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!inviteEmail.trim()) return;
              await api.createAdmin({ name: inviteName.trim(), email: inviteEmail.trim(), role: inviteRole });
              setInviteName('');
              setInviteEmail('');
              await onRefresh();
            }}
            className="zt-card p-3.5 flex flex-wrap gap-2.5"
          >
            <input
              id="admin-invite-name"
              name="inviteName"
              aria-label="Full name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full name"
              className="zt-input py-2 text-xs w-full sm:w-48"
            />
            <input
              id="admin-invite-email"
              name="inviteEmail"
              aria-label="Admin email address"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Admin email address"
              type="email"
              required
              className="zt-input py-2 text-xs flex-1 min-w-[200px]"
            />
            <select
              id="admin-invite-role"
              name="inviteRole"
              aria-label="Admin role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as AdminMember['role'])}
              className="zt-input py-2 text-xs w-full sm:w-48"
            >
              <option value="Owner">Owner</option>
              <option value="Signature rule admin">Signature rule admin</option>
              <option value="Access rights admin">Access rights admin</option>
              <option value="Attributes admin">Attributes admin</option>
            </select>
            <button type="submit" className="zt-btn-primary">
              INVITE ADMIN
            </button>
          </form>

          <div className="zt-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="zt-table-head">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C2D5DC]/80 text-xs">
                {admins.map((a) => (
                  <tr key={a.id} className="hover:bg-[#EBF3F5]/65">
                    <td className="py-3 px-4 font-semibold text-[#0B0B0D]">{a.name}</td>
                    <td className="py-3 px-4 font-mono text-[#1E293B]">{a.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EBF3F5] border border-[#53727D]/55 text-[#192F60] text-xs font-medium">
                        {a.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!a.isGlobalAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAdmin(a.id);
                            await onRefresh();
                          }}
                          className="text-[#53727D] hover:text-[#991B1B] cursor-pointer p-1 rounded"
                          title="Remove admin"
                          aria-label={`Remove ${a.email}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeNav === 'apps' && (
        <div>
          <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight mb-4">Connected ZedTwo Apps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { id: 'signatures' as AppId, title: 'Signatures', desc: 'Rule management, WYSIWYG Ribbon Editor, and rule tester.' },
              { id: 'attributes' as AppId, title: 'Attributes manager', desc: 'Manage directory fields, CSV imports, and custom attributes.' },
              { id: 'user-info' as AppId, title: 'My user info', desc: 'Self-service employee profile and personal signature copy.' },
              { id: 'insights' as AppId, title: 'Insights', desc: 'One-click CSAT survey feedback & link click analytics.' },
              { id: 'addin' as AppId, title: 'Mail Client Add-in', desc: 'Download manifest.xml and preview client-side taskpane.' },
              { id: 'delivery' as AppId, title: 'Mail & Delivery Hub', desc: 'Copy formatted signatures, download HTML/EML, or send via SMTP.' },
            ].map((card) => (
              <div key={card.id} className="zt-card p-5 flex flex-col justify-between hover:border-[#53727D] transition-colors">
                <div>
                  <div className="font-bold text-sm text-[#0B0B0D]">{card.title}</div>
                  <p className="text-xs text-[#53727D] mt-1.5 leading-relaxed">{card.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateApp(card.id)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#155E8A] hover:text-[#192F60] hover:underline cursor-pointer w-fit"
                >
                  Open app <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Tenant Modal */}
      {addTenantOpen && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-[#0B0B0D]">Add tenant</h3>
              <button
                type="button"
                onClick={() => setAddTenantOpen(false)}
                aria-label="Close Add tenant dialog"
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateTenant} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="admin-add-tenant-name" className="block font-semibold text-[#1E293B] mb-1">Organization / Tenant name</label>
                <input
                  id="admin-add-tenant-name"
                  name="newTenantName"
                  value={newTenantName}
                  onChange={(e) => setNewTenantName(e.target.value)}
                  placeholder="e.g. Acme Corp"
                  required
                  className="zt-input"
                />
              </div>
              <div>
                <label htmlFor="admin-add-tenant-domain" className="block font-semibold text-[#1E293B] mb-1">Primary email domain (for internal vs external rules)</label>
                <input
                  id="admin-add-tenant-domain"
                  name="newTenantDomain"
                  value={newTenantDomain}
                  onChange={(e) => setNewTenantDomain(e.target.value)}
                  placeholder="e.g. acme-corp.example"
                  className="zt-input"
                />
              </div>
              <div>
                <label htmlFor="admin-add-tenant-region" className="block font-semibold text-[#1E293B] mb-1">Processing Region</label>
                <select
                  id="admin-add-tenant-region"
                  name="newTenantRegion"
                  value={newTenantRegion}
                  onChange={(e) => setNewTenantRegion(e.target.value)}
                  className="zt-input"
                >
                  <option>US East (Virginia)</option>
                  <option>North Europe (Dublin)</option>
                  <option>UAE North (Dubai)</option>
                  <option>Australia East (Sydney)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddTenantOpen(false)}
                  className="zt-btn-secondary"
                >
                  CANCEL
                </button>
                <button type="submit" className="zt-btn-primary">
                  CREATE TENANT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Tenant Slide-over Drawer */}
      {selectedTenant && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-[#F8FBF8] border-l border-[#53727D]/70 w-full max-w-4xl h-full shadow-2xl flex flex-col text-[#0B0B0D]">
            <div className="px-6 py-4 border-b border-[#C2D5DC] bg-[#FFFFFF] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B0B0D]">
                Manage tenant {selectedTenant.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTenant(null)}
                aria-label="Close drawer"
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1 rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col md:flex-row flex-1 min-h-0">
              <div className="w-full md:w-60 bg-[#EBF3F5] border-b md:border-b-0 md:border-r border-[#C2D5DC] p-2.5 md:p-3 overflow-x-auto md:overflow-y-auto text-sm flex md:flex-col gap-1 shrink-0">
                <div className="hidden md:block px-3 py-1.5 text-[11px] font-bold text-[#53727D] uppercase tracking-wider">
                  TENANT SETTINGS
                </div>
                {[
                  { id: 'subscription', label: 'Subscription' },
                  { id: 'licenses', label: 'Licenses' },
                  { id: 'entra', label: 'User directory attributes' },
                  { id: 'mode', label: 'Signature mode' },
                  { id: 'smtp', label: 'SMTP & Mail Gateway' },
                ].map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setDrawerTab(item.id as typeof drawerTab)}
                    className={`md:w-full text-left px-3 py-2 rounded-lg text-[13px] cursor-pointer border transition-colors whitespace-nowrap shrink-0 ${
                      drawerTab === item.id
                        ? 'bg-[#192F60] border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border-transparent text-[#1E293B] hover:bg-[#DCE8EC] hover:text-[#0B0B0D]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <div className="hidden md:block px-3 pt-4 pb-1.5 text-[11px] font-bold text-[#53727D] uppercase tracking-wider">
                  FEATURE SETTINGS
                </div>
                {[
                  { id: 'outlook_addin', label: 'Mail client add-in' },
                  { id: 'siu', label: 'Sent Items Update (SIU)' },
                  { id: 'autoresponder', label: 'Autoresponder' },
                  { id: 'surveys', label: 'One-click surveys' },
                ].map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setDrawerTab(item.id as typeof drawerTab)}
                    className={`md:w-full text-left px-3 py-2 rounded-lg text-[13px] cursor-pointer border transition-colors whitespace-nowrap shrink-0 ${
                      drawerTab === item.id
                        ? 'bg-[#192F60] border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border-transparent text-[#1E293B] hover:bg-[#DCE8EC] hover:text-[#0B0B0D]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 p-6 overflow-y-auto bg-[#F8FBF8]">
                {drawerTab === 'mode' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Signature mode</h4>
                    <p className="text-xs text-[#53727D]">
                      The service can work in three different modes. Choose one that works best for your organization.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[
                        {
                          mode: 'cloud' as SignatureMode,
                          title: 'Cloud (server-side)',
                          bullets: [
                            'Works with all email clients & devices',
                            'Signatures added in the cloud after an email is sent',
                            'Routes outgoing mail via SMTP relay / transport rule',
                          ],
                        },
                        {
                          mode: 'outlook' as SignatureMode,
                          title: 'Client (add-in)',
                          bullets: [
                            'Works with Desktop Mail, Webmail, iOS & Android',
                            'Signatures added directly via Web Add-in as users type',
                            'Supports copy/paste & preferred user signatures',
                          ],
                        },
                        {
                          mode: 'combo' as SignatureMode,
                          title: 'Combo',
                          bullets: [
                            'Works with all email clients & devices',
                            'Added directly in compose add-in, or in the cloud for other apps',
                            'Best coverage across desktop & mobile teams',
                          ],
                        },
                      ].map((card) => {
                        const active = selectedTenant.signatureMode === card.mode;
                        return (
                          <button
                            type="button"
                            key={card.mode}
                            onClick={() => handlePatchTenant({ signatureMode: card.mode })}
                            className={`text-left border rounded-xl p-4 transition-all cursor-pointer ${
                              active
                                ? 'border-[#192F60] ring-2 ring-[#38A1DB]/50 bg-[#FFFFFF] shadow-sm'
                                : 'border-[#C2D5DC] bg-[#EBF3F5] hover:border-[#53727D]'
                            }`}
                          >
                            <div className="font-bold text-sm text-center text-[#0B0B0D] pb-2.5 border-b border-[#C2D5DC] mb-3">
                              {card.title}
                            </div>
                            <ul className="space-y-2 text-xs text-[#1E293B] list-disc pl-4">
                              {card.bullets.map((b) => (
                                <li key={b}>{b}</li>
                              ))}
                            </ul>
                            <div className="mt-4 text-center">
                              <span
                                className={`inline-block text-[11px] px-3 py-1 rounded-md ${
                                  active
                                    ? 'bg-[#192F60] text-[#F8FBF8] font-bold'
                                    : 'bg-[#F8FBF8] text-[#192F60] font-semibold border border-[#C2D5DC]'
                                }`}
                              >
                                {active ? 'Active Mode' : 'Select Mode'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {drawerTab === 'smtp' && smtpDraft && (
                  <div className="space-y-4 max-w-xl">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-base font-bold text-[#0B0B0D] flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#192F60]" aria-hidden="true" />
                          SMTP &amp; Live Mail Delivery Gateway
                        </h4>
                        <p className="text-xs text-[#53727D] mt-0.5">
                          Connect Gmail, Resend, Postmark, or any custom SMTP server to send real stamped emails directly from the studio.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#0B0B0D] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={smtpDraft.enabled}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, enabled: e.target.checked })}
                          className="accent-[#192F60]"
                        />
                        Enable SMTP
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">SMTP Host</label>
                        <input
                          value={smtpDraft.host}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, host: e.target.value })}
                          placeholder="smtp.mailprovider.example"
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Port</label>
                        <input
                          type="number"
                          value={smtpDraft.port}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, port: Number(e.target.value) })}
                          className="zt-input tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Username / Email</label>
                        <input
                          value={smtpDraft.user}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, user: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Password / App Password</label>
                        <input
                          type="password"
                          value={smtpDraft.pass}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, pass: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Default From Name</label>
                        <input
                          value={smtpDraft.fromName}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromName: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Default From Email</label>
                        <input
                          value={smtpDraft.fromEmail}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromEmail: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#1E293B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={smtpDraft.secure}
                        onChange={(e) => setSmtpDraft({ ...smtpDraft, secure: e.target.checked })}
                        className="accent-[#192F60]"
                      />
                      Use implicit SSL/TLS (port 465)
                    </label>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await handlePatchTenant({ smtp: smtpDraft });
                          setSmtpTestResult({ ok: true, message: 'SMTP settings saved.' });
                        }}
                        className="zt-btn-primary"
                      >
                        SAVE SMTP CONFIG
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setSmtpTestResult(null);
                          const res = await api.testSmtp(selectedTenant.id, smtpDraft);
                          setSmtpTestResult(res);
                        }}
                        className="zt-btn-secondary"
                      >
                        TEST CONNECTION
                      </button>
                    </div>

                    {smtpTestResult && (
                      <div
                        className={`p-3 rounded-lg text-xs font-medium border ${
                          smtpTestResult.ok
                            ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/40'
                            : 'bg-[#FEE2E2] text-[#991B1B] border-[#B91C1C]/40'
                        }`}
                      >
                        {smtpTestResult.message}
                      </div>
                    )}
                  </div>
                )}

                {drawerTab === 'entra' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Microsoft 365 Authorization &amp; Directory Cache</h4>
                    <p className="text-xs text-[#53727D]">
                      Authenticate via Microsoft OAuth 2.0 (PKCE) to synchronize real directory users, group memberships, profile attributes, and organization domains directly from Microsoft Graph.
                    </p>

                    <div className="p-4 rounded-xl border border-[#C2D5DC] bg-[#EBF3F5] text-[#0B0B0D] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-[#192F60]">
                            OAuth 2.0 Connection
                          </div>
                          <div className="text-sm font-semibold mt-0.5">
                            {msStatus?.connected
                              ? `${msStatus.accountName || msStatus.accountEmail} (${msStatus.accountEmail})`
                              : 'Not authenticated'}
                          </div>
                          {msStatus?.msTenantId && (
                            <div className="text-[11px] font-mono text-[#53727D] mt-0.5">
                              Directory ID: {msStatus.msTenantId}
                              {msStatus.organizationName ? ` · Org: ${msStatus.organizationName}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={api.getMicrosoftLoginUrl(selectedTenant.id, '/?app=admin')}
                            className="zt-btn-primary"
                          >
                            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                            {msStatus?.connected ? 'Reconnect OAuth' : 'Connect Microsoft 365'}
                          </a>
                          {msStatus?.connected && (
                            <button
                              type="button"
                              onClick={() => handleDisconnectMicrosoft(selectedTenant.id)}
                              className="zt-btn-secondary hover:border-[#B91C1C]/60 hover:text-[#991B1B]"
                            >
                              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Disconnect
                            </button>
                          )}
                        </div>
                      </div>
                      {msStatus?.connected && msStatus.scopes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#C2D5DC]">
                          {msStatus.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-2 py-0.5 rounded bg-[#FFFFFF] border border-[#C2D5DC] text-[10px] font-mono text-[#1E293B]"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-[#C2D5DC] bg-[#EBF3F5] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#1E293B]">
                        <div>
                          Last sync:{' '}
                          <span className="font-semibold text-[#0B0B0D]">
                            {new Date(selectedTenant.lastEntraSyncAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[#53727D] mt-0.5">
                          Primary domain for internal/external checks: <b className="font-mono text-[#1E293B]">{selectedTenant.primaryDomain}</b>
                        </div>
                        <label className="inline-flex items-center gap-1.5 mt-2 cursor-pointer text-[#1E293B]">
                          <input
                            type="checkbox"
                            checked={replaceDemoOnSync}
                            onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                            className="accent-[#192F60]"
                          />
                          Replace non-Entra sample users on sync
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={syncing || provisioning}
                          onClick={() => handleProvisionAndVerify(selectedTenant.id)}
                          className="zt-btn-secondary"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" />
                          {provisioning ? 'Provisioning...' : 'Auto-Configure & Verify'}
                        </button>
                        <button
                          type="button"
                          disabled={syncing}
                          onClick={() => handleSyncTenant(selectedTenant.id)}
                          className="zt-btn-primary"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                          {syncing ? 'Syncing Graph...' : 'Sync Microsoft Graph'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl border border-[#C2D5DC] bg-[#EBF3F5] text-xs">
                      <a
                        href={api.getPowershellDeployUrl(selectedTenant.id)}
                        download
                        className="zt-btn-secondary"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download PowerShell Deploy Script (.ps1)
                      </a>
                      <a
                        href="https://admin.cloud.microsoft/#/Settings/IntegratedApps"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#155E8A] font-semibold hover:underline"
                      >
                        Open M365 Integrated Apps <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    {syncMsg && <div className="text-xs text-[#166534] font-medium">{syncMsg}</div>}
                    {syncError && <div className="text-xs text-[#991B1B] font-medium">{syncError}</div>}
                    <div className="flex gap-4 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('attributes');
                        }}
                        className="text-xs font-semibold text-[#155E8A] hover:underline cursor-pointer"
                      >
                        Open Attributes manager &rarr;
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('user-info');
                        }}
                        className="text-xs font-semibold text-[#155E8A] hover:underline cursor-pointer"
                      >
                        Open My user info &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {drawerTab === 'outlook_addin' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Mail Client Add-in Settings</h4>
                    <div className="space-y-2.5 text-xs">
                      {[
                        { key: 'mobileEnabled', label: 'Add ZedTwo signatures in iOS and Android mail apps' },
                        { key: 'disableNativeSignatures', label: 'Always disable native client signatures' },
                        { key: 'matchFromAddress', label: 'Match signature to From address' },
                        { key: 'allowPreferredSignature', label: 'Allow users to set preferred client signatures' },
                        { key: 'allowSwitchCloudOutlook', label: 'Allow switching between Cloud and Client signatures' },
                        { key: 'hideUserInfoLink', label: 'Hide "Your personal info is not up to date?" link' },
                        { key: 'composeNotifications', label: 'Show compose-mode signature notifications' },
                      ].map((opt) => (
                        <label
                          key={opt.key}
                          className="flex items-center gap-2.5 cursor-pointer text-[#1E293B] rounded-lg border border-[#C2D5DC] bg-[#EBF3F5] px-3.5 py-2.5 hover:border-[#53727D]"
                        >
                          <input
                            type="checkbox"
                            checked={
                              selectedTenant.outlookAddin[opt.key as keyof Tenant['outlookAddin']]
                            }
                            onChange={(e) =>
                              handlePatchTenant({
                                outlookAddin: {
                                  ...selectedTenant.outlookAddin,
                                  [opt.key]: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#192F60]"
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <a
                        href="/outlook-addin/manifest.xml"
                        download="zedtwo-mail-addin-manifest.xml"
                        className="zt-btn-primary"
                      >
                        Download Add-in Manifest (.xml)
                      </a>
                      <a
                        href="/outlook-addin/taskpane"
                        target="_blank"
                        rel="noreferrer"
                        className="zt-btn-secondary"
                      >
                        Open Add-in Taskpane
                      </a>
                    </div>
                  </div>
                )}

                {drawerTab === 'siu' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Sent Items Update (SIU)</h4>
                    <p className="text-xs text-[#53727D]">
                      Automatically mirrors cloud-stamped signatures back into each user&apos;s Sent Items log across desktop and mobile mail.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E293B] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.sentItemsUpdateEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ sentItemsUpdateEnabled: e.target.checked })
                        }
                        className="accent-[#192F60]"
                      />
                      Enable Sent Items Update
                    </label>
                  </div>
                )}

                {drawerTab === 'autoresponder' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Autoresponder</h4>
                    <p className="text-xs text-[#53727D]">
                      Allow automatic out-of-office, support acknowledgement, and keyword-triggered replies in Signatures.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E293B] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.autoresponderEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ autoresponderEnabled: e.target.checked })
                        }
                        className="accent-[#192F60]"
                      />
                      Enable Autoresponder rules
                    </label>
                  </div>
                )}

                {drawerTab === 'surveys' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#0B0B0D]">One-click CSAT surveys</h4>
                    <p className="text-xs text-[#53727D]">
                      Unlock one-click customer satisfaction surveys inside the Signature Template Editor and ZedTwo Insights.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E293B] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.surveysEnabled}
                        onChange={(e) => handlePatchTenant({ surveysEnabled: e.target.checked })}
                        className="accent-[#192F60]"
                      />
                      Unlock One-click surveys
                    </label>
                  </div>
                )}

                {(drawerTab === 'subscription' || drawerTab === 'licenses') && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#0B0B0D]">Subscription &amp; License Limit Settings</h4>
                    <div className="p-4 rounded-xl border border-[#C2D5DC] bg-[#EBF3F5] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-[#1E293B] tabular-nums">
                        <span className="font-bold text-[#0B0B0D]">
                          {selectedTenant.licensesUsed} / {selectedTenant.licensesTotal} seats used
                        </span>{' '}
                        ({selectedTenant.subscriptionStatus})
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(null);
                          window.dispatchEvent(new CustomEvent('zedtwo:navigate-admin-billing'));
                        }}
                        className="zt-btn-primary py-1.5"
                      >
                        Buy / Upgrade Plan &rarr;
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs max-w-lg">
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Tenant Name</label>
                        <input
                          value={selectedTenant.name}
                          onChange={(e) => handlePatchTenant({ name: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Primary Domain</label>
                        <input
                          value={selectedTenant.primaryDomain}
                          onChange={(e) => handlePatchTenant({ primaryDomain: e.target.value })}
                          className="zt-input font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Total Licenses</label>
                        <input
                          type="number"
                          min={1}
                          value={selectedTenant.licensesTotal}
                          onChange={(e) => {
                            void handlePatchTenant({ licensesTotal: Number(e.target.value) || 1 });
                            window.dispatchEvent(new CustomEvent('zedtwo:session-refresh'));
                          }}
                          className="zt-input tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#1E293B] mb-1">Plan</label>
                        <input
                          value={selectedTenant.plan}
                          onChange={(e) => handlePatchTenant({ plan: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                    </div>
                    {selectedTenant.licensesUsed > selectedTenant.licensesTotal ? (
                      <div className="flex items-center gap-2 text-xs text-[#991B1B] bg-[#FEE2E2] border border-[#B91C1C]/40 rounded-lg p-3">
                        <AlertCircle className="w-4 h-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                        Directory exceeds licensed seats ({selectedTenant.licensesUsed}/
                        {selectedTenant.licensesTotal}). Adding new users is blocked until seats are upgraded.
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[#166534] bg-[#DCFCE7] border border-[#15803D]/40 rounded-lg p-3">
                        <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                        Within licensed seat limit ({selectedTenant.licensesTotal - selectedTenant.licensesUsed} seats remaining).
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
