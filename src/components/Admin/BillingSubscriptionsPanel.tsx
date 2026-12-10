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
import { formatMvr, formatSeatRange, getOrderAmountMvr } from '../../utils/currency.ts';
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
          <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">
            Subscriptions, Plans &amp; License Limits
          </h2>
          <p className="text-xs text-[#98AEB1] mt-0.5">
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
            <Plus className="w-3.5 h-3.5 text-[#5EC4D4]" aria-hidden="true" />
            Create Subscription Plan
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className="p-3.5 rounded-xl bg-[#232B45] border border-[#34D399]/55 text-[#6EE7B7] text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34D399]" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#232B45] border border-[#F87171]/60 text-[#FCA5A5] text-xs flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#F87171]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Create Plan Drawer/Card */}
      {createPlanOpen && (
        <form
          onSubmit={handleCreatePlan}
          className="rounded-xl border border-[#33A6B8]/60 bg-[#232B45] p-5 space-y-4"
        >
          <div className="font-bold text-sm text-[#FFFFFB]">New Subscription Plan</div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">Plan Name *</label>
              <input
                required
                value={newPlanName}
                onChange={(e) => setNewPlanName(e.target.value)}
                placeholder="e.g. Growth Pro"
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">Monthly MVR / Seat</label>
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
              <label className="block font-semibold text-[#E6ECEE] mb-1">Annual Discount %</label>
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
              <label className="block font-semibold text-[#E6ECEE] mb-1">Trial Days</label>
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
              <label className="block font-semibold text-[#E6ECEE] mb-1">Min Seats</label>
              <input
                type="number"
                min="1"
                value={newPlanMinSeats}
                onChange={(e) => setNewPlanMinSeats(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">Max Seats</label>
              <input
                type="number"
                min="1"
                value={newPlanMaxSeats}
                onChange={(e) => setNewPlanMaxSeats(Number(e.target.value))}
                className="zt-input py-1.5 text-xs tabular-nums"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold text-[#E6ECEE] mb-1">Tagline</label>
              <input
                value={newPlanTagline}
                onChange={(e) => setNewPlanTagline(e.target.value)}
                placeholder="Mid-market M365 suite"
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-semibold text-[#E6ECEE] mb-1">
                Features (comma-separated)
              </label>
              <input
                value={newPlanFeatures}
                onChange={(e) => setNewPlanFeatures(e.target.value)}
                className="zt-input py-1.5 text-xs"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 font-semibold text-[#E6ECEE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPlanPublic}
                  onChange={(e) => setNewPlanPublic(e.target.checked)}
                  className="accent-[#2792C3]"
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
                  <div className="text-[11px] font-semibold text-[#98AEB1] uppercase tracking-wider">
                    Active Organization License Utilization
                  </div>
                  <div className="text-base font-bold text-[#FFFFFB] mt-0.5">
                    {licenseSummary.tenantName} &mdash; {licenseSummary.planName}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                      licenseSummary.subscriptionStatus === 'Active'
                        ? 'bg-[#232B45] text-[#6EE7B7] border-[#34D399]/55'
                        : licenseSummary.subscriptionStatus === 'Expired' ||
                          licenseSummary.subscriptionStatus === 'Canceled'
                        ? 'bg-[#232B45] text-[#FCA5A5] border-[#F87171]/60'
                        : 'bg-[#232B45] text-[#FCD34D] border-[#FBBF24]/60'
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
                <div className="flex justify-between text-xs font-medium text-[#E6ECEE] tabular-nums">
                  <span>
                    <Users className="w-3.5 h-3.5 inline mr-1 text-[#5EC4D4]" aria-hidden="true" />
                    {licenseSummary.licensesUsed} of {licenseSummary.licensesTotal} seats assigned
                  </span>
                  <span>
                    {licenseSummary.overLimit
                      ? `${licenseSummary.overageCount} over limit`
                      : `${licenseSummary.remainingSeats} seats remaining`}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#141742] overflow-hidden border border-[#3D4F69]">
                  <div
                    className={`h-full transition-all ${
                      licenseSummary.overLimit
                        ? 'bg-[#F87171]'
                        : licenseSummary.atLimit
                        ? 'bg-[#FBBF24]'
                        : 'bg-[#2792C3]'
                    }`}
                    style={{ width: `${Math.min(100, licenseSummary.utilizationPercent)}%` }}
                  />
                </div>
              </div>

              {licenseSummary.warningMessage ? (
                <div className="p-3 rounded-lg bg-[#232B45] border border-[#FBBF24]/60 text-[#FCD34D] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                  <span>{licenseSummary.warningMessage}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-[#6EE7B7] tabular-nums">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#34D399]" aria-hidden="true" />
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
                      ? 'bg-[#232B45] border-[#33A6B8] ring-2 ring-[#33A6B8]/40 shadow-lg shadow-[#0a0b26]/30'
                      : 'bg-[#2B374B] border-[#3D4F69] hover:border-[#80989B] hover:bg-[#36455E]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#FFFFFB]">{plan.name}</span>
                      {plan.isCustom && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const res = await api.deleteSubscriptionPlan(plan.id);
                            setPlans(res.plans);
                          }}
                          className="text-[#98AEB1] hover:text-[#FCA5A5] cursor-pointer p-0.5 rounded"
                          title="Delete custom plan"
                          aria-label={`Delete ${plan.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 text-lg font-extrabold text-[#FFFFFB] tabular-nums">
                      {formatMvr(plan.pricePerSeatMonthly * factor)}
                      <span className="text-[11px] font-normal text-[#98AEB1]"> / seat / mo</span>
                    </div>
                    <div className="text-[11px] text-[#98AEB1] mt-0.5 tabular-nums">
                      {formatSeatRange(plan.minSeats, plan.maxSeats)} &bull;{' '}
                      {plan.annualDiscountPercent}% annual off
                    </div>
                    <ul className="mt-3 space-y-1.5 text-[11px] text-[#E6ECEE]">
                      {plan.features.slice(0, 3).map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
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
          <div className="flex items-center gap-2 font-bold text-sm text-[#FFFFFB] pb-2.5 border-b border-[#3D4F69]">
            <CreditCard className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
            Buy / Upgrade Subscription
          </div>

          <div className="flex rounded-lg bg-[#12143D] border border-[#3D4F69] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-[#2792C3] shadow font-bold text-[#17184B]'
                  : 'text-[#98AEB1] hover:text-[#FFFFFB]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-[#2792C3] shadow font-bold text-[#17184B]'
                  : 'text-[#98AEB1] hover:text-[#FFFFFB]'
              }`}
            >
              Annual
            </button>
          </div>

          <div className="text-xs">
            <label htmlFor="zt-billing-plan" className="block font-semibold text-[#E6ECEE] mb-1">Selected Plan</label>
            <select
              id="zt-billing-plan"
              name="checkoutPlanId"
              value={selectedPlan?.id || ''}
              onChange={(e) => setCheckoutPlanId(e.target.value)}
              className="zt-input py-1.5 text-xs"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatSeatRange(p.minSeats, p.maxSeats)})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs">
            <label htmlFor="zt-billing-seats" className="block font-semibold text-[#E6ECEE] mb-1">
              License Seats ({formatSeatRange(selectedPlan?.minSeats ?? 1, selectedPlan?.maxSeats ?? 10000, false)})
            </label>
            <input
              id="zt-billing-seats"
              name="seats"
              type="number"
              required
              min={selectedPlan?.minSeats ?? 1}
              max={selectedPlan?.maxSeats ?? 10000}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value) || 1)}
              className="zt-input py-1.5 text-xs tabular-nums"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#E6ECEE] cursor-pointer">
            <input
              type="checkbox"
              checked={startAsTrial}
              onChange={(e) => setStartAsTrial(e.target.checked)}
              className="accent-[#2792C3]"
            />
            Activate as {selectedPlan?.trialDays || 14}-day free trial
          </label>

          {!startAsTrial && (
            <div className="text-xs">
              <label className="block font-semibold text-[#E6ECEE] mb-1">Payment Method</label>
              <input
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="zt-input py-1.5 text-xs"
              />
            </div>
          )}

          <div className="p-3.5 rounded-lg bg-[#232B45] border border-[#3D4F69] space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-[#98AEB1]">
              <span>Unit price</span>
              <span>{formatMvr(pricing.unit)} / seat / mo</span>
            </div>
            {pricing.savings > 0 && (
              <div className="flex justify-between text-[#34D399] font-medium">
                <span>Annual discount saved</span>
                <span>{formatMvr(-pricing.savings)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm text-[#FFFFFB] pt-1.5 border-t border-[#3D4F69]">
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
        <div className="px-4 py-3 border-b border-[#3D4F69] bg-[#12143D] flex items-center gap-2 font-bold text-sm text-[#FFFFFB]">
          <Receipt className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
          Subscription Orders &amp; Invoices ({orders.length})
        </div>
        {orders.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#98AEB1]">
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
              <tbody className="divide-y divide-[#3D4F69]/70">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#36455E]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[11px] text-[#E6ECEE]">{ord.id}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#FFFFFB]">{ord.planName}</div>
                      <div className="text-[11px] text-[#98AEB1] capitalize">{ord.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#E6ECEE] tabular-nums">{ord.seatsPurchased}</td>
                    <td className="py-3 px-4 font-semibold text-[#34D399] tabular-nums">
                      {formatMvr(getOrderAmountMvr(ord))}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[#232B45] border border-[#34D399]/50 text-[#6EE7B7] font-semibold uppercase text-[10px]">
                        {ord.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#E6ECEE]">
                      <div>{ord.buyerEmail}</div>
                      <div className="text-[11px] text-[#98AEB1]">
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
