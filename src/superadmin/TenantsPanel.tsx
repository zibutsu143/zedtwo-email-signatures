import { useEffect, useState, type FormEvent } from 'react';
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreate(false);
        setBlockingTenant(null);
        setEditingTenant(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 zt-card p-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search className="h-4 w-4 text-[#53727D] absolute left-3 top-2.5 pointer-events-none" aria-hidden="true" />
            <input
              id="tp-search"
              name="tenantSearch"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant, domain, email or ID..."
              aria-label="Search tenants"
              className="zt-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-start gap-1 rounded-lg bg-[#F8FBF8] p-1 border border-[#C2D5DC] w-full sm:w-auto overflow-x-auto">
            {(['all', 'active', 'trial', 'blocked'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                  filter === tab
                    ? 'bg-[#192F60] text-[#F8FBF8] font-semibold'
                    : 'text-[#53727D] hover:text-[#0B0B0D]'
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
            <tbody className="divide-y divide-[#C2D5DC] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#53727D]">
                    No tenants match your current search/filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const overLimit = t.licenseSummary.overLimit;
                  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreate(false);
        setBlockingTenant(null);
        setEditingTenant(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
                    <tr key={t.id} className="hover:bg-[#EBF3F5]/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-[#EBF3F5] border border-[#C2D5DC] flex items-center justify-center text-[#192F60] shrink-0">
                            <Building2 className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#0B0B0D] flex items-center gap-2 flex-wrap">
                              {t.name}
                              {t.oauthConnected && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#166534] border border-[#15803D]/40 whitespace-nowrap">
                                  M365 Connected
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#53727D]">
                              {t.primaryDomain} &bull; {t.region}
                            </div>
                            <div className="text-[10px] text-[#53727D] font-mono">{t.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#1E293B]">{t.plan}</div>
                        <div className="text-[11px] text-[#53727D]">
                          {t.subscriptionStatus} &bull; {t.signatureMode.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <div
                          className={`font-semibold ${
                            overLimit ? 'text-[#991B1B]' : 'text-[#1E293B]'
                          }`}
                        >
                          {t.licensesUsed} / {t.licensesTotal}
                        </div>
                        <div className="w-24 h-1.5 bg-[#EBF3F5] border border-[#C2D5DC] rounded-full mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              overLimit ? 'bg-[#B91C1C]' : 'bg-[#192F60]'
                            }`}
                            style={{
                              width: `${Math.min(100, t.licenseSummary.utilizationPercent)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="font-semibold text-[#166534]">
                          {formatMvr(t.totalPaidMvr)}
                        </div>
                        <div className="text-[11px] text-[#53727D]">
                          {t.orderCount} order{t.orderCount === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {t.isBlocked ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] border border-[#B91C1C]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B] whitespace-nowrap">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              Blocked
                            </span>
                            {t.blockedReason && (
                              <div className="text-[10px] text-[#991B1B] max-w-[180px] truncate">
                                {t.blockedReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#15803D]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] whitespace-nowrap">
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
                            className="inline-flex items-center gap-1 rounded-md border border-[#192F60]/35 bg-[#EBF3F5] hover:bg-[#DCE8EC] px-2.5 py-1.5 text-[11px] font-medium text-[#192F60] transition cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-md border border-[#15803D]/40 bg-[#DCFCE7] hover:bg-[#BBF7D0] px-2.5 py-1.5 text-[11px] font-semibold text-[#166534] transition cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-md border border-[#B91C1C]/40 bg-[#FEE2E2] hover:bg-[#FECACA] px-2.5 py-1.5 text-[11px] font-semibold text-[#991B1B] transition cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-[#0B0B0D]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTenant}
            className="zt-card-elevated w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="text-base font-semibold text-[#0B0B0D]">Provision New Tenant</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="tp-create-name" className="block text-[#53727D] mb-1">Organization Name</label>
                <input
                  id="tp-create-name"
                  name="organizationName"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Acme Holdings"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="tp-create-domain" className="block text-[#53727D] mb-1">Primary Domain</label>
                <input
                  id="tp-create-domain"
                  name="primaryDomain"
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="acme.com"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="tp-create-email" className="block text-[#53727D] mb-1">Billing Email</label>
                <input
                  id="tp-create-email"
                  name="billingEmail"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="billing@acme.com"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="tp-create-region" className="block text-[#53727D] mb-1">Cloud Region</label>
                <select
                  id="tp-create-region"
                  name="region"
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
                <label htmlFor="tp-create-plan" className="block text-[#53727D] mb-1">Subscription Plan</label>
                <select
                  id="tp-create-plan"
                  name="planId"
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
                <label htmlFor="tp-create-seats" className="block text-[#53727D] mb-1">Initial Seats</label>
                <input
                  id="tp-create-seats"
                  name="initialSeats"
                  type="number"
                  min={1}
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value) || 1)}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="tp-create-status" className="block text-[#53727D] mb-1">Initial Subscription Status</label>
                <select
                  id="tp-create-status"
                  name="subscriptionStatus"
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
        <div className="fixed inset-0 z-50 bg-[#0B0B0D]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleBlockConfirm}
            className="w-full max-w-md rounded-2xl border border-[#B91C1C]/45 bg-[#FFFFFF] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="text-base font-semibold text-[#991B1B] flex items-center gap-2">
                <Ban className="h-4 w-4" aria-hidden="true" />
                Block Organization Access
              </h3>
              <button
                type="button"
                onClick={() => setBlockingTenant(null)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#1E293B] leading-relaxed">
              Blocking <span className="font-semibold text-[#0B0B0D]">{blockingTenant.name}</span>{' '}
              immediately rejects API calls (<code className="text-[#991B1B] bg-[#FEE2E2] px-1 rounded font-mono">403 TENANT_BLOCKED</code>),
              blocks Microsoft 365 SSO sign-in, stops mail delivery, and halts Outlook Add-in
              signature insertion.
            </p>
            <div>
              <label htmlFor="tp-block-reason" className="block text-xs text-[#53727D] mb-1">Suspension Reason</label>
              <input
                id="tp-block-reason"
                name="blockReason"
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
                className="rounded-md bg-[#B91C1C] hover:bg-[#991B1B] px-4 py-2 text-xs font-semibold text-[#F8FBF8] cursor-pointer transition-colors"
              >
                Confirm Block
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Tenant Slide-Over */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-[#0B0B0D]/45 backdrop-blur-xs flex justify-end">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl bg-[#FFFFFF] border-l border-[#C2D5DC] h-full overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0B0B0D]">{editingTenant.name}</h3>
                <p className="text-xs text-[#53727D] font-mono">{editingTenant.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close tenant drawer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="tp-edit-name" className="block text-[#53727D] mb-1">Organization Name</label>
                <input
                  id="tp-edit-name"
                  name="editOrganizationName"
                  value={editDraft.name || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="tp-edit-domain" className="block text-[#53727D] mb-1">Primary Domain</label>
                <input
                  id="tp-edit-domain"
                  name="editPrimaryDomain"
                  value={editDraft.primaryDomain || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, primaryDomain: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="tp-edit-ms-id" className="block text-[#53727D] mb-1">Entra Directory ID</label>
                <input
                  id="tp-edit-ms-id"
                  name="editMsTenantId"
                  value={editDraft.msTenantId || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, msTenantId: e.target.value })}
                  placeholder="Optional GUID"
                  className="zt-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label htmlFor="tp-edit-email" className="block text-[#53727D] mb-1">Billing Contact Email</label>
                <input
                  id="tp-edit-email"
                  name="editBillingEmail"
                  value={editDraft.billingEmail || ''}
                  onChange={(e) => setEditDraft({ ...editDraft, billingEmail: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="tp-edit-status" className="block text-[#53727D] mb-1">Subscription Status</label>
                <select
                  id="tp-edit-status"
                  name="editSubscriptionStatus"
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
                <label htmlFor="tp-edit-seats" className="block text-[#53727D] mb-1">Seat Limit</label>
                <input
                  id="tp-edit-seats"
                  name="editSeatsLimit"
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
                <label htmlFor="tp-edit-region" className="block text-[#53727D] mb-1">Region</label>
                <select
                  id="tp-edit-region"
                  name="editRegion"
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
                <label htmlFor="tp-edit-mode" className="block text-[#53727D] mb-1">Signature Mode</label>
                <select
                  id="tp-edit-mode"
                  name="editSignatureMode"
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

            <div className="border-t border-[#C2D5DC] pt-4 space-y-2.5 text-xs">
              <div className="font-semibold text-[#0B0B0D]">Platform Feature Entitlements</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  ['autoresponderEnabled', 'Autoresponders'],
                  ['surveysEnabled', 'CSAT Surveys'],
                  ['sentItemsUpdateEnabled', 'Sent Items Sync'],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] px-3 py-2 cursor-pointer hover:border-[#53727D] transition-colors"
                  >
                    <input
                      id={`tp-ent-${key}`}
                      name={`entitlement-${key}`}
                      type="checkbox"
                      checked={Boolean(editDraft[key as keyof Tenant])}
                      onChange={(e) => setEditDraft({ ...editDraft, [key]: e.target.checked })}
                      className="accent-[#192F60]"
                    />
                    <span className="text-[#1E293B]">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {editDraft.outlookAddin && (
              <div className="border-t border-[#C2D5DC] pt-4 space-y-2.5 text-xs">
                <div className="font-semibold text-[#0B0B0D]">Outlook Add-in Controls</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['mobileEnabled', 'iOS / Android Compose'],
                    ['disableNativeSignatures', 'Suppress Native Sig'],
                    ['matchFromAddress', 'Match From Address'],
                    ['composeNotifications', 'Compose Notifications'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] px-3 py-2 cursor-pointer hover:border-[#53727D] transition-colors"
                    >
                      <input
                        id={`tp-addin-${key}`}
                        name={`outlookAddin-${key}`}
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
                        className="accent-[#192F60]"
                      />
                      <span className="text-[#1E293B]">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#C2D5DC] pt-4">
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
