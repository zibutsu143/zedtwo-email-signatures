import { useState, type FormEvent } from 'react';
import { CreditCard, DollarSign, Plus, Receipt, Search, X } from 'lucide-react';
import { superadminApi, type EnrichedTenant } from './superadminApi.ts';
import type { SubscriptionOrder, SubscriptionPlan } from '../types/models.ts';

interface BillingPaymentsPanelProps {
  tenants: EnrichedTenant[];
  plans: SubscriptionPlan[];
  orders: SubscriptionOrder[];
  chargeModalTenant: EnrichedTenant | null;
  onSetChargeModalTenant: (tenant: EnrichedTenant | null) => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const ORDER_STATUSES: SubscriptionOrder['status'][] = [
  'paid',
  'trial',
  'pending',
  'failed',
  'refunded',
];

export function BillingPaymentsPanel({
  tenants,
  plans,
  orders,
  chargeModalTenant,
  onSetChargeModalTenant,
  onRefresh,
  onToast,
}: BillingPaymentsPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionOrder['status']>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Charge form state
  const [selectedTenantId, setSelectedTenantId] = useState(tenants[0]?.id || '');
  const [planId, setPlanId] = useState(plans[0]?.id || 'plan-enterprise');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [seats, setSeats] = useState(25);
  const [startAsTrial, setStartAsTrial] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Platform Admin Invoice / Wire');
  const [paymentStatus, setPaymentStatus] = useState<SubscriptionOrder['status']>('paid');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function openChargeForTenant(t?: EnrichedTenant) {
    const target = t ?? tenants[0] ?? null;
    if (!target) return;
    setSelectedTenantId(target.id);
    setPlanId(target.planId || plans[0]?.id || 'plan-enterprise');
    setBillingCycle(target.billingCycle || 'annual');
    setSeats(Math.max(1, target.licensesTotal || 10));
    setBuyerEmail(target.billingEmail || '');
    setStartAsTrial(false);
    setPaymentStatus('paid');
    onSetChargeModalTenant(target);
  }

  async function handleChargeSubmit(e: FormEvent) {
    e.preventDefault();
    const targetId = chargeModalTenant?.id || selectedTenantId;
    if (!targetId) return;
    setSubmitting(true);
    try {
      const res = await superadminApi.chargeTenantBilling(targetId, {
        planId,
        billingCycle,
        seats: Number(seats) || 1,
        startAsTrial,
        paymentMethod,
        buyerEmail: buyerEmail.trim() || undefined,
        paymentStatus: startAsTrial ? 'trial' : paymentStatus,
      });
      onToast(
        'success',
        `Recorded ${res.order.status} order ($${res.order.totalAmountUsd.toFixed(2)}) for ${res.tenant.name}.`
      );
      onSetChargeModalTenant(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Billing operation failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOrderStatusChange(orderId: string, nextStatus: SubscriptionOrder['status']) {
    setUpdatingOrderId(orderId);
    try {
      await superadminApi.updateOrderStatus(orderId, nextStatus);
      onToast('success', `Order ${orderId} marked as ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update order');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.tenantName.toLowerCase().includes(q) ||
      o.buyerEmail.toLowerCase().includes(q) ||
      o.planName.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q)
    );
  });

  const paidTotal = orders
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + (Number(o.totalAmountUsd) || 0), 0);
  const pendingTotal = orders
    .filter((o) => o.status === 'pending')
    .reduce((sum, o) => sum + (Number(o.totalAmountUsd) || 0), 0);
  const refundedTotal = orders
    .filter((o) => o.status === 'refunded')
    .reduce((sum, o) => sum + (Number(o.totalAmountUsd) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Collected Paid Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            ${paidTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Invoices</span>
            <Receipt className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-300 mt-2">
            ${pendingTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Refunded Volume</span>
            <CreditCard className="h-4 w-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-300 mt-2">
            ${refundedTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121722] border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter invoices by tenant, email, or plan..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SubscriptionOrder['status'])}
            className="rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => openChargeForTenant(tenants[0])}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Record Charge / Subscription
        </button>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#121722] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0d111a] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Order ID & Date</th>
                <th className="py-3 px-4">Tenant</th>
                <th className="py-3 px-4">Plan & Cycle</th>
                <th className="py-3 px-4">Seats</th>
                <th className="py-3 px-4">Amount (USD)</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4 text-right">Status Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No billing transactions found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#161c2a] transition">
                    <td className="py-3 px-4">
                      <div className="font-mono text-slate-200">{o.id}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(o.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{o.tenantName}</div>
                      <div className="text-[11px] text-slate-400">{o.buyerEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-200">{o.planName}</div>
                      <div className="text-[11px] text-slate-400 capitalize">{o.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-200 font-medium">{o.seatsPurchased}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-400">
                      ${Number(o.totalAmountUsd).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{o.paymentMethod}</td>
                    <td className="py-3 px-4 text-right">
                      <select
                        disabled={updatingOrderId === o.id}
                        value={o.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            o.id,
                            e.target.value as SubscriptionOrder['status']
                          )
                        }
                        className="rounded-md border border-slate-700 bg-[#0b0e14] px-2.5 py-1 text-xs font-medium text-white"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charge / Assign Plan Modal */}
      {chargeModalTenant && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleChargeSubmit}
            className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#121722] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                Charge & Provision Subscription
              </h3>
              <button
                type="button"
                onClick={() => onSetChargeModalTenant(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Target Tenant</label>
                <select
                  value={chargeModalTenant.id}
                  onChange={(e) => {
                    const next = tenants.find((item) => item.id === e.target.value) || null;
                    if (next) openChargeForTenant(next);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.primaryDomain})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Subscription Plan</label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.pricePerSeatMonthly}/seat)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Billing Cycle</label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                >
                  <option value="annual">Annual</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Licensed Seats</label>
                <input
                  type="number"
                  min={1}
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value) || 1)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Order Payment Status</label>
                <select
                  disabled={startAsTrial}
                  value={startAsTrial ? 'trial' : paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as SubscriptionOrder['status'])}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white disabled:opacity-50"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending Invoice</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Payment Reference</label>
                <input
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Billing Email</label>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="billing@tenant.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={startAsTrial}
                  onChange={(e) => setStartAsTrial(e.target.checked)}
                  className="accent-blue-600"
                />
                Provision as Free Trial (overrides paid status)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => onSetChargeModalTenant(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white"
              >
                {submitting ? 'Processing...' : 'Execute Billing Action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
