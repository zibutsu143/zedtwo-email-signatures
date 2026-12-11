import { useState, type FormEvent } from 'react';
import { Banknote, CreditCard, Plus, Receipt, Search, X } from 'lucide-react';
import { superadminApi, type EnrichedTenant } from './superadminApi.ts';
import { formatMvr, getOrderAmountMvr } from '../utils/currency.ts';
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
        `Recorded ${res.order.status} order (${formatMvr(getOrderAmountMvr(res.order))}) for ${res.tenant.name}.`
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
    .reduce((sum, o) => sum + getOrderAmountMvr(o), 0);
  const pendingTotal = orders
    .filter((o) => o.status === 'pending')
    .reduce((sum, o) => sum + getOrderAmountMvr(o), 0);
  const refundedTotal = orders
    .filter((o) => o.status === 'refunded')
    .reduce((sum, o) => sum + getOrderAmountMvr(o), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="zt-card p-4">
          <div className="flex items-center justify-between text-xs text-[#53727D]">
            <span>Collected Paid Revenue (MVR)</span>
            <Banknote className="h-4 w-4 text-[#166534]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-[#0B0B0D] mt-2 tabular-nums">
            {formatMvr(paidTotal)}
          </div>
        </div>
        <div className="zt-card p-4">
          <div className="flex items-center justify-between text-xs text-[#53727D]">
            <span>Pending Invoices</span>
            <Receipt className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-[#92400E] mt-2 tabular-nums">
            {formatMvr(pendingTotal)}
          </div>
        </div>
        <div className="zt-card p-4">
          <div className="flex items-center justify-between text-xs text-[#53727D]">
            <span>Refunded Volume</span>
            <CreditCard className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-[#991B1B] mt-2 tabular-nums">
            {formatMvr(refundedTotal)}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 zt-card p-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search className="h-4 w-4 text-[#53727D] absolute left-3 top-2.5 pointer-events-none" aria-hidden="true" />
            <input
              id="bp-search"
              name="invoiceSearch"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter invoices by tenant, email, or plan..."
              aria-label="Filter invoices"
              className="zt-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            id="bp-status-filter"
            name="statusFilter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SubscriptionOrder['status'])}
            aria-label="Filter by order status"
            className="zt-input w-full sm:w-auto shrink-0 px-3 py-2 text-xs"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => openChargeForTenant(tenants[0])}
          className="zt-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs w-full sm:w-auto shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Record Charge / Subscription
        </button>
      </div>

      <div className="zt-table-wrap overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="zt-table-head">
              <tr>
                <th className="py-3 px-4">Order ID &amp; Date</th>
                <th className="py-3 px-4">Tenant</th>
                <th className="py-3 px-4">Plan &amp; Cycle</th>
                <th className="py-3 px-4">Seats</th>
                <th className="py-3 px-4">Amount (MVR)</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4 text-right">Status Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C2D5DC] text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#53727D]">
                    No billing transactions found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#EBF3F5]/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono text-[#1E293B]">{o.id}</div>
                      <div className="text-[11px] text-[#53727D] tabular-nums">
                        {new Date(o.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0B0B0D]">{o.tenantName}</div>
                      <div className="text-[11px] text-[#53727D]">{o.buyerEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#1E293B]">{o.planName}</div>
                      <div className="text-[11px] text-[#53727D] capitalize">{o.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4 text-[#1E293B] font-medium tabular-nums">{o.seatsPurchased}</td>
                    <td className="py-3 px-4 font-semibold text-[#166534] tabular-nums">
                      {formatMvr(getOrderAmountMvr(o))}
                    </td>
                    <td className="py-3 px-4 text-[#1E293B]">{o.paymentMethod}</td>
                    <td className="py-3 px-4 text-right">
                      <select
                        id={`bp-order-${o.id}`}
                        name={`orderStatus-${o.id}`}
                        disabled={updatingOrderId === o.id}
                        value={o.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            o.id,
                            e.target.value as SubscriptionOrder['status']
                          )
                        }
                        aria-label={`Order status for ${o.id}`}
                        className="zt-input px-2.5 py-1 text-xs font-medium"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st.charAt(0).toUpperCase() + st.slice(1)}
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
        <div className="fixed inset-0 z-50 bg-[#0B0B0D]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleChargeSubmit}
            className="zt-card-elevated w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="text-base font-semibold text-[#0B0B0D]">
                Charge &amp; Provision Subscription
              </h3>
              <button
                type="button"
                onClick={() => onSetChargeModalTenant(null)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label htmlFor="bp-tenant" className="block text-[#53727D] mb-1">Target Tenant</label>
                <select
                  id="bp-tenant"
                  name="targetTenantId"
                  value={chargeModalTenant.id}
                  onChange={(e) => {
                    const next = tenants.find((item) => item.id === e.target.value) || null;
                    if (next) openChargeForTenant(next);
                  }}
                  className="zt-input w-full px-3 py-2"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.primaryDomain})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bp-plan" className="block text-[#53727D] mb-1">Subscription Plan</label>
                <select
                  id="bp-plan"
                  name="planId"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="zt-input w-full px-3 py-2"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatMvr(p.pricePerSeatMonthly)}/seat)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bp-cycle" className="block text-[#53727D] mb-1">Billing Cycle</label>
                <select
                  id="bp-cycle"
                  name="billingCycle"
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
                  className="zt-input w-full px-3 py-2"
                >
                  <option value="annual">Annual</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label htmlFor="bp-seats" className="block text-[#53727D] mb-1">Licensed Seats</label>
                <input
                  id="bp-seats"
                  name="seats"
                  type="number"
                  min={1}
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value) || 1)}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bp-status" className="block text-[#53727D] mb-1">Order Payment Status</label>
                <select
                  id="bp-status"
                  name="paymentStatus"
                  disabled={startAsTrial}
                  value={startAsTrial ? 'trial' : paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as SubscriptionOrder['status'])}
                  className="zt-input w-full px-3 py-2 disabled:opacity-50"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending Invoice</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
              <div>
                <label htmlFor="bp-method" className="block text-[#53727D] mb-1">Payment Reference</label>
                <input
                  id="bp-method"
                  name="paymentMethod"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="bp-email" className="block text-[#53727D] mb-1">Billing Email</label>
                <input
                  id="bp-email"
                  name="buyerEmail"
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="billing@tenant.com"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 text-[#1E293B] pt-1 cursor-pointer">
                <input
                  id="bp-trial"
                  name="startAsTrial"
                  type="checkbox"
                  checked={startAsTrial}
                  onChange={(e) => setStartAsTrial(e.target.checked)}
                  className="accent-[#192F60]"
                />
                Provision as Free Trial (overrides paid status)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => onSetChargeModalTenant(null)}
                className="zt-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="zt-btn-primary px-4 py-2 text-xs"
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
