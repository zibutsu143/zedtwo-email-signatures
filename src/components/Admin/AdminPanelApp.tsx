import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type { AdminMember, AppId, SignatureMode, Tenant } from '../../types/models.ts';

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
  const [regions, setRegions] = useState<{ name: string; status: string; latencyMs: number }[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminMember['role']>('Signature rule admin');

  useEffect(() => {
    api.health().then((h) => setRegions(h.regions)).catch(() => {});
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
      {activeNav === 'tenants' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button
              onClick={() => setAddTenantOpen(true)}
              className="inline-flex items-center gap-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-4 py-2.5 rounded shadow-xs cursor-pointer tracking-wide"
            >
              <Plus className="w-4 h-4" />
              ADD TENANT
            </button>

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
                        Mode: {tenant.signatureMode.toUpperCase()} &middot; SMTP:{' '}
                        {tenant.smtp.enabled ? 'Connected' : 'Local Simulator'}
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
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#111827]">Billing &amp; Licensing</h2>
          <p className="text-sm text-gray-600">
            Self-hosted local license pool — all signature modes (Cloud, Client, Combo), One-Click CSAT Surveys, Attributes Manager, and Mail Delivery are unlocked without per-seat fees.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {tenants.map((t) => (
              <div key={t.id} className="border border-gray-200 rounded-lg p-4 bg-white">
                <div className="font-bold text-[#111827]">{t.name}</div>
                <div className="text-xs text-emerald-700 font-medium mt-1">{t.subscriptionStatus}</div>
                <div className="mt-3 text-sm text-gray-700">
                  Plan: <span className="font-semibold">{t.plan}</span>
                </div>
                <div className="text-sm text-gray-700">
                  Seats used: <span className="font-semibold">{t.licensesUsed} / {t.licensesTotal}</span>
                </div>
                <button
                  onClick={() => openManageDrawer(t, 'licenses')}
                  className="mt-3 text-xs text-[#2563eb] font-semibold hover:underline cursor-pointer"
                >
                  Adjust seat allocation &rarr;
                </button>
              </div>
            ))}
          </div>
        </div>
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
                    <h4 className="text-base font-bold">User Directory &amp; Attribute Cache</h4>
                    <p className="text-sm text-gray-600">
                      Directory attributes are cached locally and evaluated across all signature templates, conditional placeholders, and rule conditions.
                    </p>
                    <div className="p-4 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-between">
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
                      </div>
                      <button
                        onClick={async () => {
                          const r = await api.syncDirectory(selectedTenant.id);
                          setSyncMsg(r.message);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563eb] text-white text-xs font-semibold rounded cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Update cache now
                      </button>
                    </div>
                    {syncMsg && <div className="text-xs text-emerald-700 font-medium">{syncMsg}</div>}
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
                    <h4 className="text-base font-bold">Subscription &amp; Domain Settings</h4>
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
                          value={selectedTenant.licensesTotal}
                          onChange={(e) =>
                            handlePatchTenant({ licensesTotal: Number(e.target.value) || 1 })
                          }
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
                    <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded p-3">
                      <ShieldCheck className="w-4 h-4" />
                      All enterprise features active and synced locally.
                    </div>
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
