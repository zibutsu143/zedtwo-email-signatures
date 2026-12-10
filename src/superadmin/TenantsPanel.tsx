import { useState, type FormEvent } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { superadminApi, type EnrichedTenant } from './superadminApi.ts';
import { formatMvr } from '../utils/currency.ts';
import type { SignatureMode, SubscriptionPlan, Tenant } from '../types/models.ts';

interface TenantsPanelProps {
  tenants: EnrichedTenant[];
  plans: SubscriptionPlan[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
  onOpenChargeModal: (tenant: EnrichedTenant) => void;
}

const SUBSCRIPTION_STATUSES: Tenant['subscriptionStatus'][] = [
  'Active',
  'Trial (14 days left)',
  'Past Due',
  'Expired',
  'Canceled',
];

const REGIONS = [
  'US East (Virginia)',
  'North Europe (Dublin)',
  'UAE North (Dubai)',
  'Australia East (Sydney)',
];

export function TenantsPanel({
  tenants,
  plans,
  onRefresh,
  onToast,
  onOpenChargeModal,
}: TenantsPanelProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'trial' | 'blocked'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Tenant modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRegion, setNewRegion] = useState(REGIONS[0]);
  const [newPlanId, setNewPlanId] = useState(plans[0]?.id || 'plan-enterprise');
  const [newSeats, setNewSeats] = useState(25);
  const [newStatus, setNewStatus] = useState<Tenant['subscriptionStatus']>('Active');

  // Block modal
  const [blockingTenant, setBlockingTenant] = useState<EnrichedTenant | null>(null);
  const [blockReason, setBlockReason] = useState('');

  // Edit drawer
  const [editingTenant, setEditingTenant] = useState<EnrichedTenant | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<Tenant>>({});

  const filtered = tenants.filter((t) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.primaryDomain.toLowerCase().includes(q) ||
      (t.billingEmail || '').toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filter === 'blocked') return Boolean(t.isBlocked);
    if (filter === 'active') return !t.isBlocked && t.subscriptionStatus === 'Active';
    if (filter === 'trial') return !t.isBlocked && t.subscriptionStatus.startsWith('Trial');
    return true;
  });

  async function handleCreateTenant(e: FormEvent) {
    e.preventDefault();
    setBusyId('create');
    try {
      const selectedPlan = plans.find((p) => p.id === newPlanId);
      await superadminApi.createTenant({
        name: newName.trim(),
        primaryDomain: newDomain.trim(),
        billingEmail: newEmail.trim() || undefined,
        region: newRegion,
        planId: selectedPlan?.id,
        plan: selectedPlan?.name || 'Enterprise Annual',
        licensesTotal: Number(newSeats) || 25,
        subscriptionStatus: newStatus,
      });
      setShowCreate(false);
      setNewName('');
      setNewDomain('');
      setNewEmail('');
      onToast('success', `Tenant "${newName.trim()}" created.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create tenant');
    } finally {
      setBusyId(null);
    }
  }

  async function handleBlockConfirm(e: FormEvent) {
    e.preventDefault();
    if (!blockingTenant) return;
    setBusyId(blockingTenant.id);
    try {
      await superadminApi.blockTenant(
        blockingTenant.id,
        blockReason.trim() || 'Suspended by platform administrator.'
      );
      onToast('success', `Tenant "${blockingTenant.name}" blocked across APIs, SSO & Outlook Add-in.`);
      setBlockingTenant(null);
      setBlockReason('');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to block tenant');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEnableTenant(t: EnrichedTenant) {
    setBusyId(t.id);
    try {
      await superadminApi.enableTenant(t.id);
      onToast('success', `Tenant "${t.name}" re-enabled.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to enable tenant');
    } finally {
      setBusyId(null);
    }
  }

  function openEditDrawer(t: EnrichedTenant) {
    setEditingTenant(t);
    setEditDraft({
      name: t.name,
      primaryDomain: t.primaryDomain,
      msTenantId: t.msTenantId || '',
      billingEmail: t.billingEmail || '',
      region: t.region,
      planId: t.planId || plans[0]?.id,
      plan: t.plan,
      billingCycle: t.billingCycle || 'annual',
      subscriptionStatus: t.subscriptionStatus,
      licensesTotal: t.licensesTotal,
      signatureMode: t.signatureMode,
      autoresponderEnabled: t.autoresponderEnabled,
      surveysEnabled: t.surveysEnabled,
      sentItemsUpdateEnabled: t.sentItemsUpdateEnabled,
      outlookAddin: { ...t.outlookAddin },
      smtp: { ...t.smtp },
    });
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingTenant) return;
    setBusyId(editingTenant.id);
    try {
      await superadminApi.updateTenant(editingTenant.id, editDraft);
      onToast('success', `Updated configuration for "${editDraft.name || editingTenant.name}".`);
      setEditingTenant(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update tenant');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121722] border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant, domain, email or ID..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[#0b0e14] p-1 border border-slate-800">
            {(['all', 'active', 'trial', 'blocked'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                  filter === tab
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Provision Tenant
        </button>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#121722] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0d111a] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Subscription & Plan</th>
                <th className="py-3 px-4">Seats</th>
                <th className="py-3 px-4">Revenue Paid</th>
                <th className="py-3 px-4">Access State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No tenants match your current search/filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const overLimit = t.licenseSummary.overLimit;
                  return (
                    <tr key={t.id} className="hover:bg-[#161c2a] transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-blue-400 shrink-0">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-semibold text-white flex items-center gap-2">
                              {t.name}
                              {t.oauthConnected && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                  M365 Connected
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {t.primaryDomain} &bull; {t.region}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono">{t.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-200">{t.plan}</div>
                        <div className="text-[11px] text-slate-400">
                          {t.subscriptionStatus} &bull; {t.signatureMode.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div
                          className={`font-semibold ${
                            overLimit ? 'text-rose-400' : 'text-slate-200'
                          }`}
                        >
                          {t.licensesUsed} / {t.licensesTotal}
                        </div>
                        <div className="w-24 h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden">
                          <div
                            className={`h-full ${
                              overLimit ? 'bg-rose-500' : 'bg-blue-500'
                            }`}
                            style={{
                              width: `${Math.min(100, t.licenseSummary.utilizationPercent)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-emerald-400">
                          {formatMvr(t.totalPaidMvr)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {t.orderCount} order{t.orderCount === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {t.isBlocked ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                              <ShieldAlert className="h-3 w-3" />
                              Blocked
                            </span>
                            {t.blockedReason && (
                              <div className="text-[10px] text-rose-300/80 max-w-[180px] truncate">
                                {t.blockedReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Enabled
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenChargeModal(t)}
                            title="Charge / Assign Subscription"
                            className="inline-flex items-center gap-1 rounded-md border border-blue-500/40 bg-blue-600/15 hover:bg-blue-600/30 px-2.5 py-1.5 text-[11px] font-medium text-blue-300 transition cursor-pointer"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Bill
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDrawer(t)}
                            title="Configure Tenant"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Configure
                          </button>
                          {t.isBlocked ? (
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => void handleEnableTenant(t)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Enable
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => {
                                setBlockingTenant(t);
                                setBlockReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 transition cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Block
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Tenant Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTenant}
            className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#121722] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Provision New Tenant</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Organization Name</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Acme Holdings"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Primary Domain</label>
                <input
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="acme.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Billing Email</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="billing@acme.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Cloud Region</label>
                <select
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Subscription Plan</label>
                <select
                  value={newPlanId}
                  onChange={(e) => setNewPlanId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Initial Seats</label>
                <input
                  type="number"
                  min={1}
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value) || 1)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Initial Subscription Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as Tenant['subscriptionStatus'])}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {SUBSCRIPTION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'create'}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white"
              >
                {busyId === 'create' ? 'Creating...' : 'Create Tenant'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Block Tenant Modal */}
      {blockingTenant && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleBlockConfirm}
            className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#121722] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-rose-300 flex items-center gap-2">
                <Ban className="h-4 w-4" />
                Block Organization Access
              </h3>
              <button
                type="button"
                onClick={() => setBlockingTenant(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Blocking <span className="font-semibold text-white">{blockingTenant.name}</span>{' '}
              immediately rejects API calls (<code className="text-rose-300">403 TENANT_BLOCKED</code>),
              blocks Microsoft 365 SSO sign-in, stops mail delivery, and halts Outlook Add-in
              signature insertion.
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Suspension Reason</label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g., Overdue invoice #2049 or abuse hold"
                className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockingTenant(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === blockingTenant.id}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Block
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Tenant Slide-Over */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl bg-[#121722] border-l border-slate-800 h-full overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-white">{editingTenant.name}</h3>
                <p className="text-xs text-slate-400 font-mono">{editingTenant.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Organization Name</label>
                <input
                  value={editDraft.name || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Primary Domain</label>
                <input
                  value={editDraft.primaryDomain || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, primaryDomain: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Entra Directory ID</label>
                <input
                  value={editDraft.msTenantId || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, msTenantId: e.target.value })}
                  placeholder="Optional GUID"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Billing Contact Email</label>
                <input
                  value={editDraft.billingEmail || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, billingEmail: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Subscription Status</label>
                <select
                  value={editDraft.subscriptionStatus || 'Active'}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      subscriptionStatus: e.target.value as Tenant['subscriptionStatus'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {SUBSCRIPTION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Seat Limit</label>
                <input
                  type="number"
                  min={1}
                  value={editDraft.licensesTotal ?? 10}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, licensesTotal: Number(e.target.value) || 1 })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Region</label>
                <select
                  value={editDraft.region || REGIONS[0]}
                  onChange={(e) => setEditDraft({ ...editDraft, region: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Signature Mode</label>
                <select
                  value={editDraft.signatureMode || 'combo'}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, signatureMode: e.target.value as SignatureMode })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  <option value="combo">Combo (Cloud + Client)</option>
                  <option value="cloud">Cloud Only</option>
                  <option value="outlook">Client Add-in Only</option>
                </select>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-2.5 text-xs">
              <div className="font-semibold text-slate-200">Platform Feature Entitlements</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  ['autoresponderEnabled', 'Autoresponders'],
                  ['surveysEnabled', 'CSAT Surveys'],
                  ['sentItemsUpdateEnabled', 'Sent Items Sync'],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0b0e14] px-3 py-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(editDraft[key as keyof Tenant])}
                      onChange={(e) => setEditDraft({ ...editDraft, [key]: e.target.checked })}
                      className="accent-blue-600"
                    />
                    <span className="text-slate-300">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {editDraft.outlookAddin && (
              <div className="border-t border-slate-800 pt-4 space-y-2.5 text-xs">
                <div className="font-semibold text-slate-200">Outlook Add-in Controls</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['mobileEnabled', 'iOS / Android Compose'],
                    ['disableNativeSignatures', 'Suppress Native Sig'],
                    ['matchFromAddress', 'Match From Address'],
                    ['composeNotifications', 'Compose Notifications'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0b0e14] px-3 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(
                          editDraft.outlookAddin?.[key as keyof typeof editDraft.outlookAddin]
                        )}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            outlookAddin: {
                              ...editDraft.outlookAddin!,
                              [key]: e.target.checked,
                            },
                          })
                        }
                        className="accent-blue-600"
                      />
                      <span className="text-slate-300">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingTenant.id}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white"
              >
                {busyId === editingTenant.id ? 'Saving...' : 'Save Tenant Settings'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
