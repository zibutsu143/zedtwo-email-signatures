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
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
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

  const openManageDrawer = (tenant: Tenant, tab: typeof drawerTab = 'mode') => {
    setSelectedTenant(tenant);
    setSmtpDraft(tenant.smtp);
    setSmtpTestResult(null);
    setDrawerTab(tab);
    setRowMenuId(null);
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
              ? 'bg-[#232B45] border-[#34D399]/55 text-[#6EE7B7]'
              : 'bg-[#232B45] border-[#F87171]/60 text-[#FCA5A5]'
          }`}
        >
          <span className="font-medium">{oauthBanner.text}</span>
          <button
            type="button"
            onClick={() => setOauthBanner(null)}
            aria-label="Dismiss notification"
            className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeNav === 'tenants' && (
        <div className="space-y-5">
          {tenants[0] && (
            <div className="zt-card overflow-hidden">
              <div className="bg-[#12143D] text-[#FFFFFB] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#33A6B8]/50">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#232B45] border border-[#33A6B8]/60 flex items-center justify-center text-[#5EC4D4] shrink-0">
                    <Cloud className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xs font-bold tracking-wide uppercase text-[#FFFFFB]">
                      Microsoft 365 OAuth &amp; Graph Directory Sync
                    </div>
                    <div className="text-[11px] text-[#E6ECEE] mt-0.5">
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
                    className="zt-btn-secondary border-[#33A6B8]/60"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#5EC4D4]" aria-hidden="true" />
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 bg-transparent hover:bg-[#232B45] border border-[#80989B]/60 hover:border-[#F87171]/60 text-[#E6ECEE] hover:text-[#FCA5A5] text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
              <div className="px-4 py-2.5 bg-[#232B45] text-[11px] text-[#E6ECEE] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Status:{' '}
                    <b className={msStatus?.connected ? 'text-[#34D399]' : 'text-[#FFFFFB]'}>
                      {msStatus?.connected ? 'Connected (Delegated + App Sync)' : msStatus?.canSyncAppOnly ? 'Ready (App-Only Sync Available)' : 'Not connected'}
                    </b>
                  </span>
                  {msStatus?.lastSyncAt && (
                    <span>
                      Last Graph Sync: <b className="text-[#FFFFFB]">{new Date(msStatus.lastSyncAt).toLocaleString()}</b> ({msStatus.lastSyncCount} users)
                    </span>
                  )}
                  {msStatus?.canSendMail && (
                    <span className="px-2 py-0.5 rounded-md bg-[#2792C3]/25 border border-[#33A6B8]/60 text-[#5EC4D4] font-semibold">
                      Mail.Send Active
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#E6ECEE]">
                  <input
                    type="checkbox"
                    checked={replaceDemoOnSync}
                    onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                    className="accent-[#2792C3]"
                  />
                  Replace local sample users during sync
                </label>
              </div>
              {(syncMsg || syncError || msStatus?.lastError || verifyReport || tenants[0]?.m365Provisioning?.addinVerifiedLive) && (
                <div className="px-4 py-3 bg-[#2B374B] border-t border-[#3D4F69] text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#E6ECEE]">
                    <span className="inline-flex items-center gap-1 text-[#34D399] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Live Rule &amp; JS Auto-Sync Active (`no-store`)
                    </span>
                    {tenants[0]?.m365Provisioning?.addinVerifiedLive ? (
                      <span className="inline-flex items-center gap-1 text-[#34D399] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Client Add-in Heartbeat Active ({tenants[0].m365Provisioning.lastAddinSenderEmail}
                        {tenants[0].m365Provisioning.lastAddinPlatform ? ` · ${tenants[0].m365Provisioning.lastAddinPlatform}` : ''}
                        {tenants[0].m365Provisioning.deployedVersion ? ` · v${tenants[0].m365Provisioning.deployedVersion}` : ''})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#FCD34D]">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" /> Initial M365 Tenant Add-in Install: deploy once via Integrated Apps / AppSource / PS1 script; all rule edits auto-update afterward
                      </span>
                    )}
                    {tenants[0]?.m365Provisioning?.deployedVersion &&
                      tenants[0].m365Provisioning.deployedVersion !== '1.0.5.0' && (
                        <span className="inline-flex items-center gap-1 text-[#FCD34D] font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" /> M365 Integrated Apps on v{tenants[0].m365Provisioning.deployedVersion} &mdash; update to v1.0.5.0 for Outlook on iOS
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
                              ? 'bg-[#232B45] border-[#34D399]/55 text-[#6EE7B7]'
                              : 'bg-[#232B45] border-[#FBBF24]/55 text-[#FCD34D]'
                          }`}
                        >
                          {chk.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] mt-0.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-[#FBBF24] mt-0.5 shrink-0" aria-hidden="true" />
                          )}
                          <div>
                            <div className="font-semibold">{chk.label}</div>
                            <div className="text-[10px] opacity-90">{chk.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {syncMsg && <div className="text-[#6EE7B7] font-medium">{syncMsg}</div>}
                  {(syncError || msStatus?.lastError) && (
                    <div className="text-[#FCA5A5] font-medium">{syncError || msStatus?.lastError}</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={api.getMicrosoftOnboardUrl('/?app=admin')}
                className="zt-btn-secondary border-[#33A6B8]/60 py-2.5 tracking-wide"
              >
                <Sparkles className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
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
              <Search className="w-4 h-4 text-[#98AEB1] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tenants..."
                aria-label="Search tenants"
                className="zt-input pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="zt-card overflow-visible">
            <div className="overflow-x-auto overflow-y-visible">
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
                <tbody className="divide-y divide-[#3D4F69]/75">
                  {filteredTenants.map((tenant) => (
                    <tr key={tenant.id} className="hover:bg-[#36455E]/65 transition-colors">
                      <td className="py-4 px-4 font-semibold text-[#FFFFFB]">
                        <button
                          type="button"
                          onClick={() => openManageDrawer(tenant, 'mode')}
                          className="hover:text-[#5EC4D4] cursor-pointer text-left transition-colors"
                        >
                          {tenant.name}
                        </button>
                        <div className="text-[11px] font-normal text-[#98AEB1] mt-0.5">
                          <span className="font-mono text-[#E6ECEE]">{tenant.primaryDomain}</span> &middot; Mode:{' '}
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
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#232B45] border border-[#34D399]/50 text-[#6EE7B7] font-semibold text-xs whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                          OK
                        </span>
                      </td>
                      <td className="py-4 px-4 text-[#E6ECEE]">{tenant.plan}</td>
                      <td className="py-4 px-4">
                        <span className="text-[#6EE7B7] font-medium text-xs whitespace-nowrap">
                          {tenant.subscriptionStatus}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-[#E6ECEE] font-medium tabular-nums whitespace-nowrap">
                        {tenant.licensesUsed} / {tenant.licensesTotal}
                      </td>
                      <td className="py-4 px-4 text-[#E6ECEE] text-xs">{tenant.region}</td>
                      <td className="py-4 px-4 relative">
                        <button
                          type="button"
                          onClick={() => setRowMenuId(rowMenuId === tenant.id ? null : tenant.id)}
                          aria-label={`Actions for ${tenant.name}`}
                          aria-expanded={rowMenuId === tenant.id}
                          className="p-1.5 rounded-lg hover:bg-[#232B45] cursor-pointer text-[#98AEB1] hover:text-[#FFFFFB] transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {rowMenuId === tenant.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setRowMenuId(null)} />
                            <div className="absolute right-4 top-11 w-64 bg-[#232B45] border border-[#80989B]/70 rounded-xl shadow-2xl py-1.5 z-20 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setRowMenuId(null);
                                  onNavigateApp('signatures');
                                }}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] cursor-pointer"
                              >
                                Manage signatures &amp; auto replies
                              </button>
                              <button
                                type="button"
                                onClick={() => openManageDrawer(tenant, 'mode')}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] cursor-pointer"
                              >
                                Tenant &amp; subscription settings
                              </button>
                              <button
                                type="button"
                                onClick={() => openManageDrawer(tenant, 'entra')}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] cursor-pointer"
                              >
                                Microsoft 365 OAuth &amp; Directory Sync
                              </button>
                              <button
                                type="button"
                                onClick={() => openManageDrawer(tenant, 'smtp')}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] cursor-pointer"
                              >
                                Configure SMTP mail gateway
                              </button>
                            </div>
                          </>
                        )}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-dashed border-[#80989B] rounded-lg text-xs text-[#E6ECEE] hover:border-[#33A6B8] hover:text-[#5EC4D4] cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add tenant
          </button>
        </div>
      )}

      {activeNav === 'billing' && (
        <BillingSubscriptionsPanel tenants={tenants} onRefresh={onRefresh} />
      )}

      {activeNav === 'service-status' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">Service status &amp; Regional Health</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {regions.map((r) => (
              <div key={r.name} className="zt-card p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#232B45] border border-[#34D399]/50 flex items-center justify-center">
                    <Activity className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-[#FFFFFB]">{r.name}</div>
                    <div className="text-xs text-[#98AEB1]">Cloud Relay &amp; Signature Engine</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#232B45] border border-[#34D399]/50 text-[#6EE7B7] text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                    {r.status}
                  </span>
                  <div className="text-[11px] font-mono text-[#98AEB1] mt-1 tabular-nums">{r.latencyMs} ms</div>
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
              <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">Account &amp; admins</h2>
              <p className="text-xs text-[#98AEB1] mt-0.5">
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
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full name"
              className="zt-input py-2 text-xs w-full sm:w-48"
            />
            <input
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Admin email address"
              type="email"
              required
              className="zt-input py-2 text-xs flex-1 min-w-[200px]"
            />
            <select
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

          <div className="zt-table-wrap">
            <table className="w-full text-left text-sm">
              <thead className="zt-table-head">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3D4F69]/75 text-xs">
                {admins.map((a) => (
                  <tr key={a.id} className="hover:bg-[#36455E]/65">
                    <td className="py-3 px-4 font-semibold text-[#FFFFFB]">{a.name}</td>
                    <td className="py-3 px-4 font-mono text-[#E6ECEE]">{a.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#232B45] border border-[#33A6B8]/55 text-[#5EC4D4] text-xs font-medium">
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
                          className="text-[#98AEB1] hover:text-[#FCA5A5] cursor-pointer p-1 rounded"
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
          <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight mb-4">Connected ZedTwo Apps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { id: 'signatures' as AppId, title: 'Signatures', desc: 'Rule management, WYSIWYG Ribbon Editor, and rule tester.' },
              { id: 'attributes' as AppId, title: 'Attributes manager', desc: 'Manage directory fields, CSV imports, and custom attributes.' },
              { id: 'user-info' as AppId, title: 'My user info', desc: 'Self-service employee profile and personal signature copy.' },
              { id: 'insights' as AppId, title: 'Insights', desc: 'One-click CSAT survey feedback & link click analytics.' },
              { id: 'addin' as AppId, title: 'Mail Client Add-in', desc: 'Download manifest.xml and preview client-side taskpane.' },
              { id: 'delivery' as AppId, title: 'Mail & Delivery Hub', desc: 'Copy formatted signatures, download HTML/EML, or send via SMTP.' },
            ].map((card) => (
              <div key={card.id} className="zt-card p-5 flex flex-col justify-between hover:border-[#80989B] transition-colors">
                <div>
                  <div className="font-bold text-sm text-[#FFFFFB]">{card.title}</div>
                  <p className="text-xs text-[#98AEB1] mt-1.5 leading-relaxed">{card.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateApp(card.id)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5EC4D4] hover:text-[#FFFFFB] hover:underline cursor-pointer w-fit"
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
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-[#FFFFFB]">Add tenant</h3>
              <button
                type="button"
                onClick={() => setAddTenantOpen(false)}
                aria-label="Close Add tenant dialog"
                className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateTenant} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Organization / Tenant name</label>
                <input
                  value={newTenantName}
                  onChange={(e) => setNewTenantName(e.target.value)}
                  placeholder="e.g. Acme Corp"
                  required
                  className="zt-input"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Primary email domain (for internal vs external rules)</label>
                <input
                  value={newTenantDomain}
                  onChange={(e) => setNewTenantDomain(e.target.value)}
                  placeholder="e.g. acme-corp.example"
                  className="zt-input"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Processing Region</label>
                <select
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
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-[#2B374B] border-l border-[#80989B]/60 w-full max-w-4xl h-full shadow-2xl flex flex-col text-[#FFFFFB]">
            <div className="px-6 py-4 border-b border-[#3D4F69] bg-[#12143D] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#FFFFFB]">
                Manage tenant {selectedTenant.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTenant(null)}
                aria-label="Close drawer"
                className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1 rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 min-h-0">
              <div className="w-60 bg-[#12143D] border-r border-[#3D4F69] p-3 overflow-y-auto text-sm space-y-1 shrink-0">
                <div className="px-3 py-1.5 text-[11px] font-bold text-[#98AEB1] uppercase tracking-wider">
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
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] cursor-pointer border transition-colors ${
                      drawerTab === item.id
                        ? 'bg-[#2792C3]/22 border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border-transparent text-[#E6ECEE] hover:bg-[#232B45] hover:text-[#FFFFFB]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-[#98AEB1] uppercase tracking-wider">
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
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] cursor-pointer border transition-colors ${
                      drawerTab === item.id
                        ? 'bg-[#2792C3]/22 border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border-transparent text-[#E6ECEE] hover:bg-[#232B45] hover:text-[#FFFFFB]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 p-6 overflow-y-auto bg-[#17184B]/85">
                {drawerTab === 'mode' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Signature mode</h4>
                    <p className="text-xs text-[#98AEB1]">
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
                                ? 'border-[#33A6B8] ring-2 ring-[#33A6B8]/40 bg-[#232B45]'
                                : 'border-[#3D4F69] bg-[#2B374B] hover:border-[#80989B]'
                            }`}
                          >
                            <div className="font-bold text-sm text-center text-[#FFFFFB] pb-2.5 border-b border-[#3D4F69] mb-3">
                              {card.title}
                            </div>
                            <ul className="space-y-2 text-xs text-[#E6ECEE] list-disc pl-4">
                              {card.bullets.map((b) => (
                                <li key={b}>{b}</li>
                              ))}
                            </ul>
                            <div className="mt-4 text-center">
                              <span
                                className={`inline-block text-[11px] px-3 py-1 rounded-md ${
                                  active
                                    ? 'bg-[#2792C3] text-[#17184B] font-bold'
                                    : 'bg-[#232B45] text-[#E6ECEE] font-semibold'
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
                        <h4 className="text-base font-bold text-[#FFFFFB] flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
                          SMTP &amp; Live Mail Delivery Gateway
                        </h4>
                        <p className="text-xs text-[#98AEB1] mt-0.5">
                          Connect Gmail, Resend, Postmark, or any custom SMTP server to send real stamped emails directly from the studio.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#FFFFFB] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={smtpDraft.enabled}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, enabled: e.target.checked })}
                          className="accent-[#2792C3]"
                        />
                        Enable SMTP
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">SMTP Host</label>
                        <input
                          value={smtpDraft.host}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, host: e.target.value })}
                          placeholder="smtp.mailprovider.example"
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Port</label>
                        <input
                          type="number"
                          value={smtpDraft.port}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, port: Number(e.target.value) })}
                          className="zt-input tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Username / Email</label>
                        <input
                          value={smtpDraft.user}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, user: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Password / App Password</label>
                        <input
                          type="password"
                          value={smtpDraft.pass}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, pass: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Default From Name</label>
                        <input
                          value={smtpDraft.fromName}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromName: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Default From Email</label>
                        <input
                          value={smtpDraft.fromEmail}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromEmail: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#E6ECEE] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={smtpDraft.secure}
                        onChange={(e) => setSmtpDraft({ ...smtpDraft, secure: e.target.checked })}
                        className="accent-[#2792C3]"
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
                        className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4]"
                      >
                        TEST CONNECTION
                      </button>
                    </div>

                    {smtpTestResult && (
                      <div
                        className={`p-3 rounded-lg text-xs font-medium border ${
                          smtpTestResult.ok
                            ? 'bg-[#232B45] text-[#6EE7B7] border-[#34D399]/55'
                            : 'bg-[#232B45] text-[#FCA5A5] border-[#F87171]/60'
                        }`}
                      >
                        {smtpTestResult.message}
                      </div>
                    )}
                  </div>
                )}

                {drawerTab === 'entra' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Microsoft 365 Authorization &amp; Directory Cache</h4>
                    <p className="text-xs text-[#98AEB1]">
                      Authenticate via Microsoft OAuth 2.0 (PKCE) to synchronize real directory users, group memberships, profile attributes, and organization domains directly from Microsoft Graph.
                    </p>

                    <div className="p-4 rounded-xl border border-[#3D4F69] bg-[#12143D] text-[#FFFFFB] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-[#5EC4D4]">
                            OAuth 2.0 Connection
                          </div>
                          <div className="text-sm font-semibold mt-0.5">
                            {msStatus?.connected
                              ? `${msStatus.accountName || msStatus.accountEmail} (${msStatus.accountEmail})`
                              : 'Not authenticated'}
                          </div>
                          {msStatus?.msTenantId && (
                            <div className="text-[11px] font-mono text-[#98AEB1] mt-0.5">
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
                              className="zt-btn-secondary hover:border-[#F87171]/60 hover:text-[#FCA5A5]"
                            >
                              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Disconnect
                            </button>
                          )}
                        </div>
                      </div>
                      {msStatus?.connected && msStatus.scopes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#3D4F69]">
                          {msStatus.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-2 py-0.5 rounded bg-[#2B374B] border border-[#80989B]/60 text-[10px] font-mono text-[#E6ECEE]"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-[#3D4F69] bg-[#2B374B] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#E6ECEE]">
                        <div>
                          Last sync:{' '}
                          <span className="font-semibold text-[#FFFFFB]">
                            {new Date(selectedTenant.lastEntraSyncAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[#98AEB1] mt-0.5">
                          Primary domain for internal/external checks: <b className="font-mono text-[#E6ECEE]">{selectedTenant.primaryDomain}</b>
                        </div>
                        <label className="inline-flex items-center gap-1.5 mt-2 cursor-pointer text-[#E6ECEE]">
                          <input
                            type="checkbox"
                            checked={replaceDemoOnSync}
                            onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                            className="accent-[#2792C3]"
                          />
                          Replace non-Entra sample users on sync
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={syncing || provisioning}
                          onClick={() => handleProvisionAndVerify(selectedTenant.id)}
                          className="zt-btn-secondary border-[#33A6B8]/60"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#5EC4D4]" aria-hidden="true" />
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
                    <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl border border-[#3D4F69] bg-[#2B374B] text-xs">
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
                        className="inline-flex items-center gap-1 text-[#5EC4D4] font-semibold hover:underline"
                      >
                        Open M365 Integrated Apps <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    {syncMsg && <div className="text-xs text-[#6EE7B7] font-medium">{syncMsg}</div>}
                    {syncError && <div className="text-xs text-[#FCA5A5] font-medium">{syncError}</div>}
                    <div className="flex gap-4 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('attributes');
                        }}
                        className="text-xs font-semibold text-[#5EC4D4] hover:underline cursor-pointer"
                      >
                        Open Attributes manager &rarr;
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('user-info');
                        }}
                        className="text-xs font-semibold text-[#5EC4D4] hover:underline cursor-pointer"
                      >
                        Open My user info &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {drawerTab === 'outlook_addin' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Mail Client Add-in Settings</h4>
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
                          className="flex items-center gap-2.5 cursor-pointer text-[#E6ECEE] rounded-lg border border-[#3D4F69] bg-[#2B374B] px-3.5 py-2.5 hover:border-[#80989B]"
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
                            className="accent-[#2792C3]"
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
                        className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4]"
                      >
                        Open Add-in Taskpane
                      </a>
                    </div>
                  </div>
                )}

                {drawerTab === 'siu' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Sent Items Update (SIU)</h4>
                    <p className="text-xs text-[#98AEB1]">
                      Automatically mirrors cloud-stamped signatures back into each user&apos;s Sent Items log across desktop and mobile mail.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6ECEE] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.sentItemsUpdateEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ sentItemsUpdateEnabled: e.target.checked })
                        }
                        className="accent-[#2792C3]"
                      />
                      Enable Sent Items Update
                    </label>
                  </div>
                )}

                {drawerTab === 'autoresponder' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Autoresponder</h4>
                    <p className="text-xs text-[#98AEB1]">
                      Allow automatic out-of-office, support acknowledgement, and keyword-triggered replies in Signatures.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6ECEE] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.autoresponderEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ autoresponderEnabled: e.target.checked })
                        }
                        className="accent-[#2792C3]"
                      />
                      Enable Autoresponder rules
                    </label>
                  </div>
                )}

                {drawerTab === 'surveys' && (
                  <div className="space-y-3 zt-card p-5">
                    <h4 className="text-base font-bold text-[#FFFFFB]">One-click CSAT surveys</h4>
                    <p className="text-xs text-[#98AEB1]">
                      Unlock one-click customer satisfaction surveys inside the Signature Template Editor and ZedTwo Insights.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6ECEE] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={selectedTenant.surveysEnabled}
                        onChange={(e) => handlePatchTenant({ surveysEnabled: e.target.checked })}
                        className="accent-[#2792C3]"
                      />
                      Unlock One-click surveys
                    </label>
                  </div>
                )}

                {(drawerTab === 'subscription' || drawerTab === 'licenses') && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold text-[#FFFFFB]">Subscription &amp; License Limit Settings</h4>
                    <div className="p-4 rounded-xl border border-[#3D4F69] bg-[#2B374B] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-[#E6ECEE] tabular-nums">
                        <span className="font-bold text-[#FFFFFB]">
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
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Tenant Name</label>
                        <input
                          value={selectedTenant.name}
                          onChange={(e) => handlePatchTenant({ name: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Primary Domain</label>
                        <input
                          value={selectedTenant.primaryDomain}
                          onChange={(e) => handlePatchTenant({ primaryDomain: e.target.value })}
                          className="zt-input font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Total Licenses</label>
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
                        <label className="block font-semibold text-[#E6ECEE] mb-1">Plan</label>
                        <input
                          value={selectedTenant.plan}
                          onChange={(e) => handlePatchTenant({ plan: e.target.value })}
                          className="zt-input"
                        />
                      </div>
                    </div>
                    {selectedTenant.licensesUsed > selectedTenant.licensesTotal ? (
                      <div className="flex items-center gap-2 text-xs text-[#FCA5A5] bg-[#232B45] border border-[#F87171]/60 rounded-lg p-3">
                        <AlertCircle className="w-4 h-4 shrink-0 text-[#F87171]" aria-hidden="true" />
                        Directory exceeds licensed seats ({selectedTenant.licensesUsed}/
                        {selectedTenant.licensesTotal}). Adding new users is blocked until seats are upgraded.
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[#6EE7B7] bg-[#232B45] border border-[#34D399]/55 rounded-lg p-3">
                        <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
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
