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
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 zt-card p-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search className="h-4 w-4 text-[#98AEB1] absolute left-3 top-2.5 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant, domain, email or ID..."
              aria-label="Search tenants"
              className="zt-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-start gap-1 rounded-lg bg-[#141742] p-1 border border-[#3D4F69] w-full sm:w-auto overflow-x-auto">
            {(['all', 'active', 'trial', 'blocked'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                  filter === tab
                    ? 'bg-[#2792C3] text-[#17184B] font-semibold'
                    : 'text-[#98AEB1] hover:text-[#FFFFFB]'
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
          className="zt-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs w-full sm:w-auto shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Provision Tenant
        </button>
      </div>

      <div className="zt-table-wrap overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="zt-table-head">
              <tr>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Subscription &amp; Plan</th>
                <th className="py-3 px-4">Seats</th>
                <th className="py-3 px-4">Revenue Paid</th>
                <th className="py-3 px-4">Access State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3D4F69] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#98AEB1]">
                    No tenants match your current search/filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const overLimit = t.licenseSummary.overLimit;
                  return (
                    <tr key={t.id} className="hover:bg-[#36455E]/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-[#232B45] border border-[#3D4F69] flex items-center justify-center text-[#5EC4D4] shrink-0">
                            <Building2 className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#FFFFFB] flex items-center gap-2 flex-wrap">
                              {t.name}
                              {t.oauthConnected && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#34D399]/15 text-[#6EE7B7] border border-[#34D399]/35 whitespace-nowrap">
                                  M365 Connected
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#98AEB1]">
                              {t.primaryDomain} &bull; {t.region}
                            </div>
                            <div className="text-[10px] text-[#98AEB1]/80 font-mono">{t.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#E6ECEE]">{t.plan}</div>
                        <div className="text-[11px] text-[#98AEB1]">
                          {t.subscriptionStatus} &bull; {t.signatureMode.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <div
                          className={`font-semibold ${
                            overLimit ? 'text-[#FCA5A5]' : 'text-[#E6ECEE]'
                          }`}
                        >
                          {t.licensesUsed} / {t.licensesTotal}
                        </div>
                        <div className="w-24 h-1.5 bg-[#141742] border border-[#3D4F69] rounded-full mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              overLimit ? 'bg-[#F87171]' : 'bg-[#2792C3]'
                            }`}
                            style={{
                              width: `${Math.min(100, t.licenseSummary.utilizationPercent)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="font-semibold text-[#6EE7B7]">
                          {formatMvr(t.totalPaidMvr)}
                        </div>
                        <div className="text-[11px] text-[#98AEB1]">
                          {t.orderCount} order{t.orderCount === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {t.isBlocked ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F87171]/15 border border-[#F87171]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#FCA5A5] whitespace-nowrap">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              Blocked
                            </span>
                            {t.blockedReason && (
                              <div className="text-[10px] text-[#FCA5A5]/90 max-w-[180px] truncate">
                                {t.blockedReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#34D399]/15 border border-[#34D399]/35 px-2.5 py-0.5 text-[11px] font-semibold text-[#6EE7B7] whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Enabled
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenChargeModal(t)}
                            title="Charge / Assign Subscription"
                            className="inline-flex items-center gap-1 rounded-md border border-[#2792C3]/50 bg-[#2792C3]/15 hover:bg-[#2792C3]/25 px-2.5 py-1.5 text-[11px] font-medium text-[#5EC4D4] transition cursor-pointer"
                          >
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                            Bill
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDrawer(t)}
                            title="Configure Tenant"
                            className="zt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Configure
                          </button>
                          {t.isBlocked ? (
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => void handleEnableTenant(t)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#34D399]/40 bg-[#34D399]/15 hover:bg-[#34D399]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#6EE7B7] transition cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                              className="inline-flex items-center gap-1 rounded-md border border-[#F87171]/40 bg-[#F87171]/15 hover:bg-[#F87171]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCA5A5] transition cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTenant}
            className="zt-card-elevated w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#3D4F69] pb-3">
              <h3 className="text-base font-semibold text-[#FFFFFB]">Provision New Tenant</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#98AEB1] mb-1">Organization Name</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Acme Holdings"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Primary Domain</label>
                <input
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="acme.com"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Billing Email</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="billing@acme.com"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Cloud Region</label>
                <select
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value)}
                  className="zt-input w-full px-3 py-2"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Subscription Plan</label>
                <select
                  value={newPlanId}
                  onChange={(e) => setNewPlanId(e.target.value)}
                  className="zt-input w-full px-3 py-2"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Initial Seats</label>
                <input
                  type="number"
                  min={1}
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value) || 1)}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[#98AEB1] mb-1">Initial Subscription Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as Tenant['subscriptionStatus'])}
                  className="zt-input w-full px-3 py-2"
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
                className="zt-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'create'}
                className="zt-btn-primary px-4 py-2 text-xs"
              >
                {busyId === 'create' ? 'Creating...' : 'Create Tenant'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Block Tenant Modal */}
      {blockingTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleBlockConfirm}
            className="w-full max-w-md rounded-2xl border border-[#F87171]/50 bg-[#2B374B] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#3D4F69] pb-3">
              <h3 className="text-base font-semibold text-[#FCA5A5] flex items-center gap-2">
                <Ban className="h-4 w-4" aria-hidden="true" />
                Block Organization Access
              </h3>
              <button
                type="button"
                onClick={() => setBlockingTenant(null)}
                className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#E6ECEE] leading-relaxed">
              Blocking <span className="font-semibold text-[#FFFFFB]">{blockingTenant.name}</span>{' '}
              immediately rejects API calls (<code className="text-[#FCA5A5] font-mono">403 TENANT_BLOCKED</code>),
              blocks Microsoft 365 SSO sign-in, stops mail delivery, and halts Outlook Add-in
              signature insertion.
            </p>
            <div>
              <label className="block text-xs text-[#98AEB1] mb-1">Suspension Reason</label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g., Overdue invoice #2049 or abuse hold"
                className="zt-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockingTenant(null)}
                className="zt-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === blockingTenant.id}
                className="rounded-md bg-[#F87171] hover:bg-[#FCA5A5] px-4 py-2 text-xs font-semibold text-[#17184B] cursor-pointer transition-colors"
              >
                Confirm Block
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Tenant Slide-Over */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-end">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl bg-[#12143D] border-l border-[#80989B] h-full overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#3D4F69] pb-4">
              <div>
                <h3 className="text-base font-semibold text-[#FFFFFB]">{editingTenant.name}</h3>
                <p className="text-xs text-[#98AEB1] font-mono">{editingTenant.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer"
                aria-label="Close tenant drawer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#98AEB1] mb-1">Organization Name</label>
                <input
                  value={editDraft.name || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Primary Domain</label>
                <input
                  value={editDraft.primaryDomain || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, primaryDomain: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Entra Directory ID</label>
                <input
                  value={editDraft.msTenantId || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, msTenantId: e.target.value })}
                  placeholder="Optional GUID"
                  className="zt-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Billing Contact Email</label>
                <input
                  value={editDraft.billingEmail || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, billingEmail: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Subscription Status</label>
                <select
                  value={editDraft.subscriptionStatus || 'Active'}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      subscriptionStatus: e.target.value as Tenant['subscriptionStatus'],
                    })
                  }
                  className="zt-input w-full px-3 py-2"
                >
                  {SUBSCRIPTION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Seat Limit</label>
                <input
                  type="number"
                  min={1}
                  value={editDraft.licensesTotal ?? 10}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, licensesTotal: Number(e.target.value) || 1 })
                  }
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Region</label>
                <select
                  value={editDraft.region || REGIONS[0]}
                  onChange={(e) => setEditDraft({ ...editDraft, region: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#98AEB1] mb-1">Signature Mode</label>
                <select
                  value={editDraft.signatureMode || 'combo'}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, signatureMode: e.target.value as SignatureMode })
                  }
                  className="zt-input w-full px-3 py-2"
                >
                  <option value="combo">Combo (Cloud + Client)</option>
                  <option value="cloud">Cloud Only</option>
                  <option value="outlook">Client Add-in Only</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#3D4F69] pt-4 space-y-2.5 text-xs">
              <div className="font-semibold text-[#E6ECEE]">Platform Feature Entitlements</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  ['autoresponderEnabled', 'Autoresponders'],
                  ['surveysEnabled', 'CSAT Surveys'],
                  ['sentItemsUpdateEnabled', 'Sent Items Sync'],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-[#3D4F69] bg-[#232B45] px-3 py-2 cursor-pointer hover:border-[#80989B] transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(editDraft[key as keyof Tenant])}
                      onChange={(e) => setEditDraft({ ...editDraft, [key]: e.target.checked })}
                      className="accent-[#2792C3]"
                    />
                    <span className="text-[#E6ECEE]">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {editDraft.outlookAddin && (
              <div className="border-t border-[#3D4F69] pt-4 space-y-2.5 text-xs">
                <div className="font-semibold text-[#E6ECEE]">Outlook Add-in Controls</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['mobileEnabled', 'iOS / Android Compose'],
                    ['disableNativeSignatures', 'Suppress Native Sig'],
                    ['matchFromAddress', 'Match From Address'],
                    ['composeNotifications', 'Compose Notifications'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-[#3D4F69] bg-[#232B45] px-3 py-2 cursor-pointer hover:border-[#80989B] transition-colors"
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
                        className="accent-[#2792C3]"
                      />
                      <span className="text-[#E6ECEE]">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#3D4F69] pt-4">
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="zt-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingTenant.id}
                className="zt-btn-primary px-4 py-2 text-xs"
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
