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
    <div className="p-6 max-w-6xl">
      {oauthBanner && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            oauthBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="font-medium">{oauthBanner.text}</span>
          <button
            onClick={() => setOauthBanner(null)}
            className="text-gray-500 hover:text-gray-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeNav === 'tenants' && (
        <div>
          {tenants[0] && (
            <div className="mb-5 rounded-lg border border-gray-200 bg-white overflow-hidden">
              <div className="bg-[#0b0e14] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#2563eb]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-[#181c24] border border-gray-700 flex items-center justify-center text-[#3b82f6]">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold tracking-wide uppercase">
                      Microsoft 365 OAuth &amp; Graph Directory Sync
                    </div>
                    <div className="text-[11px] text-gray-300">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                    title="Sign in with a new client's Microsoft 365 Global Admin account to automatically create their tenant, sync directory users, and provision starter rules"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Onboard New Client (M365)
                  </a>
                  <a
                    href={api.getMicrosoftLoginUrl(tenants[0].id, '/?app=admin')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#181c24] hover:bg-gray-800 border border-[#2563eb] text-white text-xs font-semibold rounded cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#3b82f6]" />
                    {msStatus?.connected ? 'Reconnect M365' : 'Connect Microsoft 365'}
                  </a>
                  <button
                    disabled={syncing || provisioning}
                    onClick={() => handleProvisionAndVerify(tenants[0].id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#181c24] hover:bg-gray-800 border border-gray-700 text-gray-100 text-xs font-semibold rounded cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${(syncing || provisioning) ? 'animate-spin' : ''}`} />
                    {provisioning ? 'Provisioning...' : 'Auto-Configure & Verify'}
                  </button>
                  <a
                    href={api.getPowershellDeployUrl(tenants[0].id)}
                    download
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#181c24] hover:bg-gray-800 border border-gray-700 text-gray-200 text-xs rounded cursor-pointer"
                    title="Download 1-command Exchange Online PowerShell script to install ZedTwo Signatures Add-in across a client's Microsoft 365 tenant"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PS1 Deploy Script
                  </a>
                  {msStatus?.connected && (
                    <button
                      onClick={() => handleDisconnectMicrosoft(tenants[0].id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-transparent hover:bg-red-950/60 border border-gray-700 text-gray-300 hover:text-red-300 text-xs rounded cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
              <div className="px-4 py-2.5 bg-[#f3f4f6] text-[11px] text-gray-600 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Status:{' '}
                    <b className={msStatus?.connected ? 'text-emerald-700' : 'text-gray-800'}>
                      {msStatus?.connected ? 'Connected (Delegated + App Sync)' : msStatus?.canSyncAppOnly ? 'Ready (App-Only Sync Available)' : 'Not connected'}
                    </b>
                  </span>
                  {msStatus?.lastSyncAt && (
                    <span>
                      Last Graph Sync: <b>{new Date(msStatus.lastSyncAt).toLocaleString()}</b> ({msStatus.lastSyncCount} users)
                    </span>
                  )}
                  {msStatus?.canSendMail && (
                    <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8] font-semibold">
                      Mail.Send Active
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-gray-700">
                  <input
                    type="checkbox"
                    checked={replaceDemoOnSync}
                    onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                  />
                  Replace local sample users during sync
                </label>
              </div>
              {(syncMsg || syncError || msStatus?.lastError || verifyReport || tenants[0]?.m365Provisioning?.addinVerifiedLive) && (
                <div className="px-4 py-2.5 bg-white border-t border-gray-200 text-xs space-y-2">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-600">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Live Rule &amp; JS Auto-Sync Active (`no-store`)
                    </span>
                    {tenants[0]?.m365Provisioning?.addinVerifiedLive ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Client Add-in Heartbeat Active ({tenants[0].m365Provisioning.lastAddinSenderEmail}
                        {tenants[0].m365Provisioning.lastAddinPlatform ? ` · ${tenants[0].m365Provisioning.lastAddinPlatform}` : ''}
                        {tenants[0].m365Provisioning.deployedVersion ? ` · v${tenants[0].m365Provisioning.deployedVersion}` : ''})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <AlertCircle className="w-3.5 h-3.5" /> Initial M365 Tenant Add-in Install: deploy once via Integrated Apps / AppSource / PS1 script; all rule edits auto-update afterward
                      </span>
                    )}
                    {tenants[0]?.m365Provisioning?.deployedVersion &&
                      tenants[0].m365Provisioning.deployedVersion !== '1.0.5.0' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" /> M365 Integrated Apps on v{tenants[0].m365Provisioning.deployedVersion} &mdash; update to v1.0.5.0 for Outlook on iOS
                        </span>
                      )}
                  </div>
                  {verifyReport && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1">
                      {verifyReport.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className={`px-2.5 py-1.5 rounded border text-[11px] flex items-start gap-2 ${
                            chk.ok
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                              : 'bg-amber-50/70 border-amber-200 text-amber-900'
                          }`}
                        >
                          {chk.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
                          )}
                          <div>
                            <div className="font-semibold">{chk.label}</div>
                            <div className="text-[10px] opacity-85">{chk.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {syncMsg && <div className="text-emerald-700 font-medium">{syncMsg}</div>}
                  {(syncError || msStatus?.lastError) && (
                    <div className="text-red-700 font-medium">{syncError || msStatus?.lastError}</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={api.getMicrosoftOnboardUrl('/?app=admin')}
                className="inline-flex items-center gap-2 bg-[#0b0e14] hover:bg-[#181c24] border border-[#2563eb] text-white text-xs font-semibold px-4 py-2.5 rounded shadow-xs cursor-pointer tracking-wide"
              >
                <Sparkles className="w-4 h-4 text-[#3b82f6]" />
                ONBOARD CLIENT VIA MICROSOFT 365
              </a>
              <button
                onClick={() => setAddTenantOpen(true)}
                className="inline-flex items-center gap-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-4 py-2.5 rounded shadow-xs cursor-pointer tracking-wide"
              >
                <Plus className="w-4 h-4" />
                ADD TENANT
              </button>
            </div>

            <div className="relative w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tenants"
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded focus:outline-none focus:border-[#2563eb]"
              />
            </div>
          </div>

          <div className="border border-gray-200 rounded-md overflow-visible bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500">
                  <th className="py-3 px-4">Tenant name &uarr;</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Subscription plan</th>
                  <th className="py-3 px-4">Subscription status</th>
                  <th className="py-3 px-4">Licenses</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredTenants.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-gray-50/70">
                    <td className="py-4 px-4 font-semibold text-[#111827]">
                      <button
                        onClick={() => openManageDrawer(tenant, 'mode')}
                        className="hover:text-[#2563eb] cursor-pointer text-left"
                      >
                        {tenant.name}
                      </button>
                      <div className="text-[11px] font-normal text-gray-500">
                        {tenant.primaryDomain} &middot; Mode: {tenant.signatureMode.toUpperCase()} &middot;{' '}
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
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium text-xs">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        OK
                      </span>
                    </td>
                    <td className="py-4 px-4 text-gray-700">{tenant.plan}</td>
                    <td className="py-4 px-4">
                      <span className="text-emerald-700 font-medium text-xs">
                        {tenant.subscriptionStatus}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-gray-700">
                      {tenant.licensesUsed} / {tenant.licensesTotal}
                    </td>
                    <td className="py-4 px-4 text-gray-700">{tenant.region}</td>
                    <td className="py-4 px-4 relative">
                      <button
                        onClick={() => setRowMenuId(rowMenuId === tenant.id ? null : tenant.id)}
                        className="p-1.5 rounded hover:bg-gray-100 cursor-pointer text-gray-600"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {rowMenuId === tenant.id && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setRowMenuId(null)} />
                          <div className="absolute right-4 top-11 w-60 bg-white border border-gray-200 rounded shadow-lg py-1 z-20 text-xs">
                            <button
                              onClick={() => {
                                setRowMenuId(null);
                                onNavigateApp('signatures');
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-gray-100 text-gray-800 cursor-pointer"
                            >
                              Manage signatures &amp; auto replies
                            </button>
                            <button
                              onClick={() => openManageDrawer(tenant, 'mode')}
                              className="w-full text-left px-3 py-2 hover:bg-gray-100 text-gray-800 cursor-pointer"
                            >
                              Tenant &amp; subscription settings
                            </button>
                            <button
                              onClick={() => openManageDrawer(tenant, 'entra')}
                              className="w-full text-left px-3 py-2 hover:bg-gray-100 text-gray-800 cursor-pointer"
                            >
                              Microsoft 365 OAuth &amp; Directory Sync
                            </button>
                            <button
                              onClick={() => openManageDrawer(tenant, 'smtp')}
                              className="w-full text-left px-3 py-2 hover:bg-gray-100 text-gray-800 cursor-pointer"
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

          <button
            onClick={() => setAddTenantOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-gray-300 rounded text-xs text-gray-600 hover:border-[#2563eb] hover:text-[#2563eb] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add tenant
          </button>
        </div>
      )}

      {activeNav === 'billing' && (
        <BillingSubscriptionsPanel tenants={tenants} onRefresh={onRefresh} />
      )}

      {activeNav === 'service-status' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#111827]">Service status &amp; Regional Health</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {regions.map((r) => (
              <div key={r.name} className="border border-gray-200 rounded-lg p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Activity className="w-5 h-5 text-emerald-500" />
                  <div>
                    <div className="font-semibold text-sm text-[#111827]">{r.name}</div>
                    <div className="text-xs text-gray-500">Cloud Relay &amp; Signature Engine</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {r.status}
                  </span>
                  <div className="text-[11px] text-gray-400 mt-1">{r.latencyMs} ms</div>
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
              <h2 className="text-lg font-bold text-[#111827]">Account &amp; admins</h2>
              <p className="text-sm text-gray-600">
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
            className="flex flex-wrap gap-2 bg-[#f8fafc] border border-gray-200 rounded-lg p-3"
          >
            <input
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full name"
              className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white"
            />
            <input
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Admin email address"
              type="email"
              required
              className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white flex-1 min-w-[200px]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as AdminMember['role'])}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white"
            >
              <option value="Owner">Owner</option>
              <option value="Signature rule admin">Signature rule admin</option>
              <option value="Access rights admin">Access rights admin</option>
              <option value="Attributes admin">Attributes admin</option>
            </select>
            <button
              type="submit"
              className="px-4 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
            >
              INVITE ADMIN
            </button>
          </form>

          <div className="border border-gray-200 rounded-md overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500">
                <tr>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {admins.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4 font-medium">{a.name}</td>
                    <td className="py-3 px-4 text-gray-600">{a.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                        {a.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!a.isGlobalAdmin && (
                        <button
                          onClick={async () => {
                            await api.deleteAdmin(a.id);
                            await onRefresh();
                          }}
                          className="text-gray-400 hover:text-red-600 cursor-pointer"
                          title="Remove admin"
                        >
                          <Trash2 className="w-4 h-4" />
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
          <h2 className="text-lg font-bold text-[#111827] mb-4">Connected ZedTwo Apps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { id: 'signatures' as AppId, title: 'Signatures', desc: 'Rule management, WYSIWYG Ribbon Editor, and rule tester.' },
              { id: 'attributes' as AppId, title: 'Attributes manager', desc: 'Manage directory fields, CSV imports, and custom attributes.' },
              { id: 'user-info' as AppId, title: 'My user info', desc: 'Self-service employee profile and personal signature copy.' },
              { id: 'insights' as AppId, title: 'Insights', desc: 'One-click CSAT survey feedback & link click analytics.' },
              { id: 'addin' as AppId, title: 'Mail Client Add-in', desc: 'Download manifest.xml and preview client-side taskpane.' },
              { id: 'delivery' as AppId, title: 'Mail & Delivery Hub', desc: 'Copy formatted signatures, download HTML/EML, or send via SMTP.' },
            ].map((card) => (
              <div key={card.id} className="border border-gray-200 rounded-lg p-4 flex flex-col justify-between bg-white">
                <div>
                  <div className="font-bold text-[#111827]">{card.title}</div>
                  <p className="text-xs text-gray-600 mt-1">{card.desc}</p>
                </div>
                <button
                  onClick={() => onNavigateApp(card.id)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
                >
                  Open app <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Tenant Modal */}
      {addTenantOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-md p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base">Add tenant</h3>
              <button onClick={() => setAddTenantOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTenant} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Organization / Tenant name</label>
                <input
                  value={newTenantName}
                  onChange={(e) => setNewTenantName(e.target.value)}
                  placeholder="e.g. acme-corp.example"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Primary email domain (for internal vs external rules)</label>
                <input
                  value={newTenantDomain}
                  onChange={(e) => setNewTenantDomain(e.target.value)}
                  placeholder="e.g. acme-corp.example"
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Processing Region</label>
                <select
                  value={newTenantRegion}
                  onChange={(e) => setNewTenantRegion(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded"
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
                  className="px-4 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded hover:bg-[#1d4ed8] cursor-pointer"
                >
                  CREATE TENANT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Tenant Slide-over Drawer (matching Admin Panel drawer!) */}
      {selectedTenant && (
        <div className="fixed inset-0 bg-black/35 z-50 flex justify-end">
          <div className="bg-white w-full max-w-4xl h-full shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111827]">
                Manage tenant {selectedTenant.name}
              </h3>
              <button
                onClick={() => setSelectedTenant(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-1 min-h-0">
              <div className="w-60 bg-[#f8f9fb] border-r border-gray-200 p-3 overflow-y-auto text-sm space-y-1">
                <div className="px-3 py-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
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
                    key={item.id}
                    onClick={() => setDrawerTab(item.id as typeof drawerTab)}
                    className={`w-full text-left px-3 py-2 rounded text-[13px] cursor-pointer ${
                      drawerTab === item.id
                        ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold'
                        : 'text-gray-700 hover:bg-gray-200/60'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  FEATURE SETTINGS
                </div>
                {[
                  { id: 'outlook_addin', label: 'Mail client add-in' },
                  { id: 'siu', label: 'Sent Items Update (SIU)' },
                  { id: 'autoresponder', label: 'Autoresponder' },
                  { id: 'surveys', label: 'One-click surveys' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setDrawerTab(item.id as typeof drawerTab)}
                    className={`w-full text-left px-3 py-2 rounded text-[13px] cursor-pointer ${
                      drawerTab === item.id
                        ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold'
                        : 'text-gray-700 hover:bg-gray-200/60'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 p-6 overflow-y-auto">
                {drawerTab === 'mode' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold">Signature mode</h4>
                    <p className="text-sm text-gray-600">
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
                            key={card.mode}
                            onClick={() => handlePatchTenant({ signatureMode: card.mode })}
                            className={`text-left border rounded-lg p-4 transition-all cursor-pointer ${
                              active
                                ? 'border-[#2563eb] ring-2 ring-[#2563eb]/20 bg-blue-50/20'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="font-bold text-sm text-center pb-2 border-b border-gray-100 mb-3">
                              {card.title}
                            </div>
                            <ul className="space-y-2 text-xs text-gray-600 list-disc pl-4">
                              {card.bullets.map((b) => (
                                <li key={b}>{b}</li>
                              ))}
                            </ul>
                            <div className="mt-4 text-center">
                              <span
                                className={`inline-block text-[11px] font-semibold px-3 py-1 rounded ${
                                  active ? 'bg-[#2563eb] text-white' : 'bg-gray-100 text-gray-600'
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
                        <h4 className="text-base font-bold flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#2563eb]" />
                          SMTP &amp; Live Mail Delivery Gateway
                        </h4>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Connect Gmail, Resend, Postmark, or any custom SMTP server to send real stamped emails directly from the studio.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={smtpDraft.enabled}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, enabled: e.target.checked })}
                        />
                        Enable SMTP
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">SMTP Host</label>
                        <input
                          value={smtpDraft.host}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, host: e.target.value })}
                          placeholder="smtp.mailprovider.example or smtp.gmail.com"
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Port</label>
                        <input
                          type="number"
                          value={smtpDraft.port}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, port: Number(e.target.value) })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Username / Email</label>
                        <input
                          value={smtpDraft.user}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, user: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Password / App Password</label>
                        <input
                          type="password"
                          value={smtpDraft.pass}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, pass: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Default From Name</label>
                        <input
                          value={smtpDraft.fromName}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromName: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Default From Email</label>
                        <input
                          value={smtpDraft.fromEmail}
                          onChange={(e) => setSmtpDraft({ ...smtpDraft, fromEmail: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={smtpDraft.secure}
                        onChange={(e) => setSmtpDraft({ ...smtpDraft, secure: e.target.checked })}
                      />
                      Use implicit SSL/TLS (port 465)
                    </label>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        onClick={async () => {
                          await handlePatchTenant({ smtp: smtpDraft });
                          setSmtpTestResult({ ok: true, message: 'SMTP settings saved.' });
                        }}
                        className="px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                      >
                        SAVE SMTP CONFIG
                      </button>
                      <button
                        onClick={async () => {
                          setSmtpTestResult(null);
                          const res = await api.testSmtp(selectedTenant.id, smtpDraft);
                          setSmtpTestResult(res);
                        }}
                        className="px-4 py-2 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 text-xs font-semibold rounded cursor-pointer"
                      >
                        TEST CONNECTION
                      </button>
                    </div>

                    {smtpTestResult && (
                      <div
                        className={`p-3 rounded text-xs font-medium ${
                          smtpTestResult.ok
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                        }`}
                      >
                        {smtpTestResult.message}
                      </div>
                    )}
                  </div>
                )}

                {drawerTab === 'entra' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold">Microsoft 365 Authorization &amp; Directory Cache</h4>
                    <p className="text-sm text-gray-600">
                      Authenticate via Microsoft OAuth 2.0 (PKCE) to synchronize real directory users, group memberships, profile attributes, and organization domains directly from Microsoft Graph.
                    </p>

                    <div className="p-4 rounded-lg border border-gray-200 bg-[#0b0e14] text-white space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-[#3b82f6]">
                            OAuth 2.0 Connection
                          </div>
                          <div className="text-sm font-semibold mt-0.5">
                            {msStatus?.connected
                              ? `${msStatus.accountName || msStatus.accountEmail} (${msStatus.accountEmail})`
                              : 'Not authenticated'}
                          </div>
                          {msStatus?.msTenantId && (
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              Directory ID: {msStatus.msTenantId}
                              {msStatus.organizationName ? ` · Org: ${msStatus.organizationName}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={api.getMicrosoftLoginUrl(selectedTenant.id, '/?app=admin')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            {msStatus?.connected ? 'Reconnect OAuth' : 'Connect Microsoft 365'}
                          </a>
                          {msStatus?.connected && (
                            <button
                              onClick={() => handleDisconnectMicrosoft(selectedTenant.id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#181c24] hover:bg-red-950 border border-gray-700 text-xs text-gray-200 rounded cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" /> Disconnect
                            </button>
                          )}
                        </div>
                      </div>
                      {msStatus?.connected && msStatus.scopes.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1 border-t border-gray-800">
                          {msStatus.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-2 py-0.5 rounded bg-[#181c24] border border-gray-700 text-[10px] text-gray-300"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-lg border border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-gray-700">
                        <div>
                          Last sync:{' '}
                          <span className="font-semibold">
                            {new Date(selectedTenant.lastEntraSyncAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-gray-500 mt-0.5">
                          Primary domain for internal/external checks: <b>{selectedTenant.primaryDomain}</b>
                        </div>
                        <label className="inline-flex items-center gap-1.5 mt-2 cursor-pointer text-gray-700">
                          <input
                            type="checkbox"
                            checked={replaceDemoOnSync}
                            onChange={(e) => setReplaceDemoOnSync(e.target.checked)}
                          />
                          Replace non-Entra sample users on sync
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={syncing || provisioning}
                          onClick={() => handleProvisionAndVerify(selectedTenant.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0b0e14] hover:bg-[#181c24] border border-[#2563eb] text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#3b82f6]" />
                          {provisioning ? 'Provisioning...' : 'Auto-Configure & Verify'}
                        </button>
                        <button
                          disabled={syncing}
                          onClick={() => handleSyncTenant(selectedTenant.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                          {syncing ? 'Syncing Graph...' : 'Sync Microsoft Graph'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-gray-200 bg-white text-xs">
                      <a
                        href={api.getPowershellDeployUrl(selectedTenant.id)}
                        download
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded"
                      >
                        <Download className="w-3.5 h-3.5" /> Download PowerShell Deploy Script (.ps1)
                      </a>
                      <a
                        href="https://admin.cloud.microsoft/#/Settings/IntegratedApps"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#2563eb] font-semibold hover:underline"
                      >
                        Open M365 Integrated Apps <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    {syncMsg && <div className="text-xs text-emerald-700 font-medium">{syncMsg}</div>}
                    {syncError && <div className="text-xs text-red-700 font-medium">{syncError}</div>}
                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('attributes');
                        }}
                        className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
                      >
                        Open Attributes manager &rarr;
                      </button>
                      <button
                        onClick={() => {
                          setSelectedTenant(null);
                          onNavigateApp('user-info');
                        }}
                        className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
                      >
                        Open My user info &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {drawerTab === 'outlook_addin' && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold">Mail Client Add-in Settings</h4>
                    <div className="space-y-3 text-sm">
                      {[
                        { key: 'mobileEnabled', label: 'Add ZedTwo signatures in iOS and Android mail apps' },
                        { key: 'disableNativeSignatures', label: 'Always disable native client signatures' },
                        { key: 'matchFromAddress', label: 'Match signature to From address' },
                        { key: 'allowPreferredSignature', label: 'Allow users to set preferred client signatures' },
                        { key: 'allowSwitchCloudOutlook', label: 'Allow switching between Cloud and Client signatures' },
                        { key: 'hideUserInfoLink', label: 'Hide "Your personal info is not up to date?" link' },
                        { key: 'composeNotifications', label: 'Show compose-mode signature notifications' },
                      ].map((opt) => (
                        <label key={opt.key} className="flex items-center gap-2.5 cursor-pointer text-gray-700">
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
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                    <div className="pt-3 flex gap-3">
                      <a
                        href="/outlook-addin/manifest.xml"
                        download="zedtwo-mail-addin-manifest.xml"
                        className="px-4 py-2 bg-[#2563eb] text-white text-xs font-semibold rounded hover:bg-[#1d4ed8]"
                      >
                        Download Add-in Manifest (.xml)
                      </a>
                      <a
                        href="/outlook-addin/taskpane"
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 border border-[#2563eb] text-[#2563eb] text-xs font-semibold rounded hover:bg-blue-50"
                      >
                        Open Add-in Taskpane
                      </a>
                    </div>
                  </div>
                )}

                {drawerTab === 'siu' && (
                  <div className="space-y-3">
                    <h4 className="text-base font-bold">Sent Items Update (SIU)</h4>
                    <p className="text-sm text-gray-600">
                      Automatically mirrors cloud-stamped signatures back into each user&apos;s Sent Items log across desktop and mobile mail.
                    </p>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTenant.sentItemsUpdateEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ sentItemsUpdateEnabled: e.target.checked })
                        }
                      />
                      Enable Sent Items Update
                    </label>
                  </div>
                )}

                {drawerTab === 'autoresponder' && (
                  <div className="space-y-3">
                    <h4 className="text-base font-bold">Autoresponder</h4>
                    <p className="text-sm text-gray-600">
                      Allow automatic out-of-office, support acknowledgement, and keyword-triggered replies in Signatures.
                    </p>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTenant.autoresponderEnabled}
                        onChange={(e) =>
                          handlePatchTenant({ autoresponderEnabled: e.target.checked })
                        }
                      />
                      Enable Autoresponder rules
                    </label>
                  </div>
                )}

                {drawerTab === 'surveys' && (
                  <div className="space-y-3">
                    <h4 className="text-base font-bold">One-click CSAT surveys</h4>
                    <p className="text-sm text-gray-600">
                      Unlock one-click customer satisfaction surveys inside the Signature Template Editor and ZedTwo Insights.
                    </p>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTenant.surveysEnabled}
                        onChange={(e) => handlePatchTenant({ surveysEnabled: e.target.checked })}
                      />
                      Unlock One-click surveys
                    </label>
                  </div>
                )}

                {(drawerTab === 'subscription' || drawerTab === 'licenses') && (
                  <div className="space-y-4">
                    <h4 className="text-base font-bold">Subscription &amp; License Limit Settings</h4>
                    <div className="p-3.5 rounded-lg border border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-[#111827]">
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
                        className="px-3 py-1 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold cursor-pointer"
                      >
                        Buy / Upgrade Plan &rarr;
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm max-w-lg">
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Tenant Name</label>
                        <input
                          value={selectedTenant.name}
                          onChange={(e) => handlePatchTenant({ name: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Primary Domain</label>
                        <input
                          value={selectedTenant.primaryDomain}
                          onChange={(e) => handlePatchTenant({ primaryDomain: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Total Licenses</label>
                        <input
                          type="number"
                          min={1}
                          value={selectedTenant.licensesTotal}
                          onChange={(e) => {
                            void handlePatchTenant({ licensesTotal: Number(e.target.value) || 1 });
                            window.dispatchEvent(new CustomEvent('zedtwo:session-refresh'));
                          }}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Plan</label>
                        <input
                          value={selectedTenant.plan}
                          onChange={(e) => handlePatchTenant({ plan: e.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded"
                        />
                      </div>
                    </div>
                    {selectedTenant.licensesUsed > selectedTenant.licensesTotal ? (
                      <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-3">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        Directory exceeds licensed seats ({selectedTenant.licensesUsed}/
                        {selectedTenant.licensesTotal}). Adding new users is blocked until seats are upgraded.
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded p-3">
                        <ShieldCheck className="w-4 h-4" />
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
