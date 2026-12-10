import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import { formatMvr, getOrderAmountMvr } from '../../utils/currency.ts';
import type {
  LicenseStatusSummary,
  SubscriptionOrder,
  SubscriptionPlan,
  Tenant,
} from '../../types/models.ts';

interface BillingSubscriptionsPanelProps {
  tenants: Tenant[];
  onRefresh: () => Promise<void>;
}

export const BillingSubscriptionsPanel: React.FC<BillingSubscriptionsPanelProps> = ({
  tenants,
  onRefresh,
}) => {
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id || '');
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [licenseSummary, setLicenseSummary] = useState<LicenseStatusSummary | null>(null);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string>('plan-business');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [seats, setSeats] = useState<number>(25);
  const [startAsTrial, setStartAsTrial] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Visa •••• 4242');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create custom plan modal/drawer state
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanTagline, setNewPlanTagline] = useState('');
  const [newPlanPrice, setNewPlanPrice] = useState(50);
  const [newPlanAnnualDiscount, setNewPlanAnnualDiscount] = useState(20);
  const [newPlanMinSeats, setNewPlanMinSeats] = useState(5);
  const [newPlanMaxSeats, setNewPlanMaxSeats] = useState(500);
  const [newPlanTrialDays, setNewPlanTrialDays] = useState(14);
  const [newPlanFeatures, setNewPlanFeatures] = useState(
    'Microsoft 365 SSO, Client + Cloud Signatures, CSAT Surveys'
  );
  const [newPlanPublic, setNewPlanPublic] = useState(true);

  const activeTenantId = selectedTenantId || tenants[0]?.id || '';
  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === activeTenantId) ?? tenants[0] ?? null,
    [tenants, activeTenantId]
  );

  const loadBilling = useCallback(async () => {
    try {
      const ov = await api.getBillingOverview(activeTenantId || undefined);
      setPlans(ov.plans);
      setOrders(ov.orders);
      setLicenseSummary(ov.licenseSummary);
      if (ov.tenant) {
        if (ov.tenant.planId) setCheckoutPlanId(ov.tenant.planId);
        setSeats(Math.max(ov.tenant.licensesTotal, 5));
        if (ov.tenant.billingCycle) setBillingCycle(ov.tenant.billingCycle);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load billing details');
    }
  }, [activeTenantId]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === checkoutPlanId) ?? plans[0] ?? null,
    [plans, checkoutPlanId]
  );

  const pricing = useMemo(() => {
    if (!selectedPlan) return { unit: 0, total: 0, savings: 0 };
    const cleanSeats = Math.max(1, Math.floor(seats || 1));
    const factor =
      billingCycle === 'annual' ? Math.max(0, 1 - (selectedPlan.annualDiscountPercent || 0) / 100) : 1;
    const unit = Number((selectedPlan.pricePerSeatMonthly * factor).toFixed(2));
    const total = startAsTrial
      ? 0
      : Number((unit * cleanSeats * (billingCycle === 'annual' ? 12 : 1)).toFixed(2));
    const savings =
      billingCycle === 'annual' && !startAsTrial
        ? Number((selectedPlan.pricePerSeatMonthly * cleanSeats * 12 - total).toFixed(2))
        : 0;
    return { unit, total, savings };
  }, [selectedPlan, seats, billingCycle, startAsTrial]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !selectedPlan) return;
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await api.checkoutSubscription({
        tenantId: activeTenant.id,
        planId: selectedPlan.id,
        billingCycle,
        seats,
        startAsTrial,
        paymentMethod,
      });
      setFeedback(
        `Subscription updated to ${res.tenant.plan} (${res.tenant.licensesTotal} licensed seats) — Invoice ${res.order.id} recorded.`
      );
      await loadBilling();
      await onRefresh();
      window.dispatchEvent(new CustomEvent('zedtwo:session-refresh'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await api.createSubscriptionPlan({
        name: newPlanName,
        tagline: newPlanTagline,
        pricePerSeatMonthly: newPlanPrice,
        annualDiscountPercent: newPlanAnnualDiscount,
        minSeats: newPlanMinSeats,
        maxSeats: newPlanMaxSeats,
        trialDays: newPlanTrialDays,
        features: newPlanFeatures
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isPublic: newPlanPublic,
      });
      setPlans(res.plans);
      setCheckoutPlanId(res.plan.id);
      setSeats(Math.max(res.plan.minSeats, activeTenant?.licensesUsed || 5));
      setCreatePlanOpen(false);
      setNewPlanName('');
      setNewPlanTagline('');
      setFeedback(`Created subscription plan "${res.plan.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subscription plan');
    }
  };

  const handleStatusChange = async (status: Tenant['subscriptionStatus']) => {
    if (!activeTenant) return;
    setError(null);
    try {
      await api.updateSubscriptionStatus(activeTenant.id, status);
      await loadBilling();
      await onRefresh();
      window.dispatchEvent(new CustomEvent('zedtwo:session-refresh'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update subscription status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Subscriptions, Plans &amp; License Limits
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Create subscription packages, purchase or upgrade seat capacities in MVR, and monitor live directory license compliance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tenants.length > 1 && (
            <select
              value={activeTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              aria-label="Select tenant for billing overview"
              className="zt-input py-1.5 text-xs font-semibold w-auto"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.primaryDomain})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setCreatePlanOpen(!createPlanOpen)}
            className="zt-btn-secondary whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            Create Subscription Plan
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-950/55 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Create Plan Drawer/Card */}
      {createPlanOpen && (
        <form
          onSubmit={handleCreatePlan}
          className="rounded-xl border border-blue-500/40 bg-blue-950/20 p-5 space-y-4"
        >
          <div className="font-bold text-sm text-white">New Subscription Plan</div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Plan Name *</label>
              <input
                required
                value={newPlanName}
                onChange={(e) => setNewPlanName(e.target.value)}
                placeholder="e.g. Growth Pro"
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Monthly MVR / Seat</label>
              <input
                type="number"
                step="0.25"
                min="0"
                required
                value={newPlanPrice}
                onChange={(e) => setNewPlanPrice(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Annual Discount %</label>
              <input
                type="number"
                min="0"
                max="80"
                value={newPlanAnnualDiscount}
                onChange={(e) => setNewPlanAnnualDiscount(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Trial Days</label>
              <input
                type="number"
                min="0"
                max="90"
                value={newPlanTrialDays}
                onChange={(e) => setNewPlanTrialDays(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Min Seats</label>
              <input
                type="number"
                min="1"
                value={newPlanMinSeats}
                onChange={(e) => setNewPlanMinSeats(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Max Seats</label>
              <input
                type="number"
                min="1"
                value={newPlanMaxSeats}
                onChange={(e) => setNewPlanMaxSeats(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-300 mb-1">Tagline</label>
              <input
                value={newPlanTagline}
                onChange={(e) => setNewPlanTagline(e.target.value)}
                placeholder="Mid-market M365 suite"
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-300 mb-1">
                Features (comma-separated)
              </label>
              <input
                value={newPlanFeatures}
                onChange={(e) => setNewPlanFeatures(e.target.value)}
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPlanPublic}
                  onChange={(e) => setNewPlanPublic(e.target.checked)}
                  className="accent-blue-600"
                />
                Show on public Sign-Up
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatePlanOpen(false)}
              className="zt-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="zt-btn-primary">
              Save Subscription Plan
            </button>
          </div>
        </form>
      )}

      {/* License Usage Summary + Buy/Upgrade Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {licenseSummary && (
            <div className="zt-card p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Active Organization License Utilization
                  </div>
                  <div className="text-base font-bold text-white mt-0.5">
                    {licenseSummary.tenantName} &mdash; {licenseSummary.planName}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                      licenseSummary.subscriptionStatus === 'Active'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : licenseSummary.subscriptionStatus === 'Expired' ||
                          licenseSummary.subscriptionStatus === 'Canceled'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {licenseSummary.subscriptionStatus}
                  </span>
                  <select
                    aria-label="Subscription lifecycle status"
                    value={licenseSummary.subscriptionStatus}
                    onChange={(e) =>
                      void handleStatusChange(e.target.value as Tenant['subscriptionStatus'])
                    }
                    className="zt-input py-1 px-2 text-xs w-auto"
                  >
                    <option value="Active">Active</option>
                    <option value="Trial (14 days left)">Trial (14 days left)</option>
                    <option value="Past Due">Past Due</option>
                    <option value="Expired">Expired</option>
                    <option value="Canceled">Canceled</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                  <span>
                    <Users className="w-3.5 h-3.5 inline mr-1 text-blue-400" aria-hidden="true" />
                    {licenseSummary.licensesUsed} of {licenseSummary.licensesTotal} seats assigned
                  </span>
                  <span>
                    {licenseSummary.overLimit
                      ? `${licenseSummary.overageCount} over limit`
                      : `${licenseSummary.remainingSeats} seats remaining`}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#090d14] overflow-hidden border border-[#232d3f]">
                  <div
                    className={`h-full transition-all ${
                      licenseSummary.overLimit
                        ? 'bg-rose-500'
                        : licenseSummary.atLimit
                        ? 'bg-amber-500'
                        : 'bg-blue-500'
                    }`}
                    style={{ width: `${Math.min(100, licenseSummary.utilizationPercent)}%` }}
                  />
                </div>
              </div>

              {licenseSummary.warningMessage ? (
                <div className="p-3 rounded-lg bg-amber-950/45 border border-amber-500/35 text-amber-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
                  <span>{licenseSummary.warningMessage}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-emerald-300 tabular-nums">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  Within licensed seat limit ({licenseSummary.remainingSeats} seats available for new mailboxes).
                </div>
              )}
            </div>
          )}

          {/* Available Plans Catalog */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {plans.map((plan) => {
              const isSelected = selectedPlan?.id === plan.id;
              const factor =
                billingCycle === 'annual'
                  ? Math.max(0, 1 - (plan.annualDiscountPercent || 0) / 100)
                  : 1;
              return (
                <div
                  key={plan.id}
                  onClick={() => {
                    setCheckoutPlanId(plan.id);
                    if (seats < plan.minSeats) setSeats(plan.minSeats);
                    if (seats > plan.maxSeats) setSeats(plan.maxSeats);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCheckoutPlanId(plan.id);
                      if (seats < plan.minSeats) setSeats(plan.minSeats);
                      if (seats > plan.maxSeats) setSeats(plan.maxSeats);
                    }
                  }}
                  className={`border rounded-xl p-4 cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'bg-blue-950/35 border-blue-500 ring-2 ring-blue-500/35 shadow-lg shadow-blue-950/30'
                      : 'bg-[#131a26] border-[#232d3f] hover:border-[#313f59] hover:bg-[#192233]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white">{plan.name}</span>
                      {plan.isCustom && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const res = await api.deleteSubscriptionPlan(plan.id);
                            setPlans(res.plans);
                          }}
                          className="text-slate-400 hover:text-rose-400 cursor-pointer p-0.5 rounded"
                          title="Delete custom plan"
                          aria-label={`Delete ${plan.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 text-lg font-extrabold text-white tabular-nums">
                      {formatMvr(plan.pricePerSeatMonthly * factor)}
                      <span className="text-[11px] font-normal text-slate-400"> / seat / mo</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {plan.minSeats}–{plan.maxSeats.toLocaleString()} seats &bull;{' '}
                      {plan.annualDiscountPercent}% annual off
                    </div>
                    <ul className="mt-3 space-y-1.5 text-[11px] text-slate-300">
                      {plan.features.slice(0, 3).map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Buy / Upgrade Subscription Checkout Box */}
        <form onSubmit={handleCheckout} className="zt-card p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2 font-bold text-sm text-white pb-2.5 border-b border-[#232d3f]">
            <CreditCard className="w-4 h-4 text-blue-400" aria-hidden="true" />
            Buy / Upgrade Subscription
          </div>

          <div className="flex rounded-lg bg-[#090d14] border border-[#232d3f] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-blue-600 shadow font-semibold text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-blue-600 shadow font-semibold text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Annual
            </button>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-300 mb-1">Selected Plan</label>
            <select
              value={selectedPlan?.id || ''}
              onChange={(e) => setCheckoutPlanId(e.target.value)}
              className="zt-input py-1.5 text-xs"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.minSeats}–{p.maxSeats.toLocaleString()} seats)
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-300 mb-1">
              License Seats ({selectedPlan?.minSeats ?? 1}–{selectedPlan?.maxSeats.toLocaleString() ?? 10000})
            </label>
            <input
              type="number"
              required
              min={selectedPlan?.minSeats ?? 1}
              max={selectedPlan?.maxSeats ?? 10000}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value) || 1)}
              className="zt-input py-1.5 text-xs tabular-nums"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={startAsTrial}
              onChange={(e) => setStartAsTrial(e.target.checked)}
              className="accent-blue-600"
            />
            Activate as {selectedPlan?.trialDays || 14}-day free trial
          </label>

          {!startAsTrial && (
            <div className="text-xs">
              <label className="block font-semibold text-slate-300 mb-1">Payment Method</label>
              <input
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="zt-input py-1.5 text-xs"
              />
            </div>
          )}

          <div className="p-3.5 rounded-lg bg-[#090d14] border border-[#232d3f] space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-slate-400">
              <span>Unit price</span>
              <span>{formatMvr(pricing.unit)} / seat / mo</span>
            </div>
            {pricing.savings > 0 && (
              <div className="flex justify-between text-emerald-400 font-medium">
                <span>Annual discount saved</span>
                <span>{formatMvr(-pricing.savings)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm text-white pt-1.5 border-t border-[#232d3f]">
              <span>Total due</span>
              <span>{formatMvr(pricing.total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !activeTenant}
            className="zt-btn-primary w-full py-2.5"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {submitting ? 'Processing...' : 'Complete Purchase & Activate Seats'}
          </button>
        </form>
      </div>

      {/* Orders & Invoices Ledger */}
      <div className="zt-table-wrap">
        <div className="px-4 py-3 border-b border-[#232d3f] bg-[#0d121b] flex items-center gap-2 font-bold text-sm text-white">
          <Receipt className="w-4 h-4 text-blue-400" aria-hidden="true" />
          Subscription Orders &amp; Invoices ({orders.length})
        </div>
        {orders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No subscription checkout orders recorded yet. Purchase or upgrade a plan above to generate your first invoice.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="zt-table-head text-left">
                  <th className="py-2.5 px-4">Invoice ID</th>
                  <th className="py-2.5 px-4">Plan &amp; Cycle</th>
                  <th className="py-2.5 px-4">Seats</th>
                  <th className="py-2.5 px-4">Total</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Buyer &amp; Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232d3f]/70">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#192233]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-300">{ord.id}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{ord.planName}</div>
                      <div className="text-[11px] text-slate-400 capitalize">{ord.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-200 tabular-nums">{ord.seatsPurchased}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-400 tabular-nums">
                      {formatMvr(getOrderAmountMvr(ord))}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold uppercase text-[10px]">
                        {ord.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      <div>{ord.buyerEmail}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(ord.createdAt).toLocaleString()}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
