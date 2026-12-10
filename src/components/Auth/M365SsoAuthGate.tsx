import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import { formatMvr } from '../../utils/currency.ts';
import type { AppId, AppOriginMap, SubscriptionPlan } from '../../types/models.ts';

interface M365SsoAuthGateProps {
  currentApp: AppId;
  appUrls: AppOriginMap;
  msConfigured: boolean;
}

export const M365SsoAuthGate: React.FC<M365SsoAuthGateProps> = ({
  currentApp,
  appUrls,
  msConfigured,
}) => {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan-business');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [seats, setSeats] = useState<number>(25);
  const [startAsTrial, setStartAsTrial] = useState<boolean>(false);
  const [organizationName, setOrganizationName] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [cardLast4, setCardLast4] = useState('Visa •••• 4242');
  const [loginHint, setLoginHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('m365') === 'error') {
      setError(params.get('m365_message') || 'Microsoft 365 authentication failed.');
    } else if (params.get('sso_error')) {
      setError('Your cross-subdomain SSO ticket expired. Please sign in with Microsoft 365.');
    }
    if (params.get('mode') === 'signup') {
      setTab('signup');
    }
    api
      .listPublicPlans()
      .then((res) => {
        setPlans(res.plans);
        if (res.plans.length > 0) {
          const def = res.plans.find((p) => p.id === 'plan-business') ?? res.plans[0];
          setSelectedPlanId(def.id);
          setSeats(Math.max(10, def.minSeats));
        }
      })
      .catch(() => {});
  }, []);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId]
  );

  const pricing = useMemo(() => {
    if (!selectedPlan) {
      return { unit: 0, monthly: 0, total: 0, savings: 0 };
    }
    const cleanSeats = Math.max(1, Math.floor(seats || 1));
    const factor =
      billingCycle === 'annual' ? Math.max(0, 1 - (selectedPlan.annualDiscountPercent || 0) / 100) : 1;
    const unit = Number((selectedPlan.pricePerSeatMonthly * factor).toFixed(2));
    const monthly = Number((unit * cleanSeats).toFixed(2));
    const total = startAsTrial
      ? 0
      : Number((monthly * (billingCycle === 'annual' ? 12 : 1)).toFixed(2));
    const savings =
      billingCycle === 'annual' && !startAsTrial
        ? Number((selectedPlan.pricePerSeatMonthly * cleanSeats * 12 - total).toFixed(2))
        : 0;
    return { unit, monthly, total, savings };
  }, [selectedPlan, seats, billingCycle, startAsTrial]);

  const handleSelectPlan = (plan: SubscriptionPlan) => {
    setSelectedPlanId(plan.id);
    if (seats < plan.minSeats) setSeats(plan.minSeats);
    if (seats > plan.maxSeats) setSeats(plan.maxSeats);
  };

  const handleM365SignIn = () => {
    setError(null);
    const currentOrigin = window.location.origin;
    const broker = appUrls.authBroker || currentOrigin;
    const params = new URLSearchParams({
      sso: '1',
      authority: 'organizations',
      returnOrigin: currentOrigin,
      returnTo: `${window.location.pathname}${window.location.search}` || '/',
    });
    if (loginHint.trim()) params.set('loginHint', loginHint.trim());
    window.location.href = `${broker}/api/auth/microsoft/login?${params.toString()}`;
  };

  const handleSignupCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.createSignupIntent({
        organizationName: organizationName.trim(),
        billingEmail: billingEmail.trim(),
        planId: selectedPlan.id,
        billingCycle,
        seats,
        startAsTrial,
        paymentMethodLabel: cardLast4,
        returnOrigin: window.location.origin,
      });
      window.location.href = res.m365OnboardUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start subscription signup');
      setLoading(false);
    }
  };

  const appLabel =
    currentApp === 'admin'
      ? 'Admin Panel'
      : currentApp === 'signatures'
      ? 'Email Signatures Studio'
      : currentApp;

  const altSubdomainLabel = currentApp === 'admin' ? 'Signatures Studio' : 'Admin Panel';
  const altSubdomainUrl = currentApp === 'admin' ? appUrls.signatures : appUrls.admin;

  return (
    <div className="min-h-screen bg-[#0b0e14] text-gray-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-gray-800 bg-[#0b0e14]/95 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-[#2563eb] flex items-center justify-center font-black text-white text-sm shadow">
            Z2
          </div>
          <div>
            <div className="font-bold text-white tracking-tight text-sm flex items-center gap-2">
              ZedTwo {appLabel}
              <span className="px-2 py-0.5 rounded bg-[#181c24] border border-gray-700 text-[11px] font-mono text-blue-300">
                {typeof window !== 'undefined' ? window.location.host : ''}
              </span>
            </div>
            <div className="text-xs text-gray-400">
              Enterprise Email Signatures &amp; Cloud M365 Identity Gateway
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 bg-emerald-950/50 border border-emerald-800/70 px-2.5 py-1 rounded">
            <Lock className="w-3.5 h-3.5" /> Protected by Microsoft 365 SSO
          </span>
          <a
            href={altSubdomainUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-gray-700 bg-[#181c24] hover:border-[#2563eb] text-gray-200"
          >
            <Globe className="w-3.5 h-3.5 text-blue-400" />
            {altSubdomainLabel} <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-5xl space-y-6">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-950/60 border border-red-700/80 text-red-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Mode Toggle */}
          <div className="flex items-center justify-center">
            <div className="inline-flex rounded-lg bg-[#181c24] p-1 border border-gray-800">
              <button
                type="button"
                onClick={() => setTab('signin')}
                className={`px-5 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'signin'
                    ? 'bg-[#2563eb] text-white shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Sign in with Microsoft 365
              </button>
              <button
                type="button"
                onClick={() => setTab('signup')}
                className={`px-5 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'signup'
                    ? 'bg-[#2563eb] text-white shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Sign up &amp; Buy Subscription
              </button>
            </div>
          </div>

          {tab === 'signin' ? (
            <div className="max-w-md mx-auto rounded-xl border border-gray-800 bg-[#181c24] p-7 shadow-2xl space-y-5">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-xl bg-[#2563eb]/15 border border-[#2563eb]/40 text-blue-400 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h1 className="text-xl font-bold text-white">Sign in to ZedTwo</h1>
                <p className="text-xs text-gray-400 leading-relaxed">
                  Single Sign-On via Microsoft 365 Entra ID. Sign in once to access both{' '}
                  <span className="text-gray-200 font-semibold">Admin Panel</span> and{' '}
                  <span className="text-gray-200 font-semibold">Signatures Studio</span> across subdomains.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">
                  Work Email (optional hint)
                </label>
                <input
                  type="email"
                  value={loginHint}
                  onChange={(e) => setLoginHint(e.target.value)}
                  placeholder="owner@yourcompany.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-gray-700 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              <button
                type="button"
                disabled={!msConfigured}
                onClick={handleM365SignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-sm flex items-center justify-center gap-2.5 shadow cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 21 21" fill="none">
                  <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                  <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                </svg>
                Continue with Microsoft 365 SSO
              </button>

              <div className="pt-3 border-t border-gray-800 text-center text-xs text-gray-400">
                New organization?{' '}
                <button
                  type="button"
                  onClick={() => setTab('signup')}
                  className="text-blue-400 hover:underline font-semibold cursor-pointer"
                >
                  Choose a plan &amp; create subscription &rarr;
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSignupCheckout} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Plans column */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">Select Subscription Plan</h2>
                    <p className="text-xs text-gray-400">
                      Every seat includes Outlook Web, Mac, iOS, Android &amp; Cloud signatures synced to Microsoft 365.
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg bg-[#181c24] border border-gray-800 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('monthly')}
                      className={`px-3 py-1 rounded cursor-pointer ${
                        billingCycle === 'monthly'
                          ? 'bg-[#2563eb] text-white font-semibold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('annual')}
                      className={`px-3 py-1 rounded cursor-pointer ${
                        billingCycle === 'annual'
                          ? 'bg-[#2563eb] text-white font-semibold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Annual (Save 20%+)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans.map((plan) => {
                    const isSelected = selectedPlan?.id === plan.id;
                    const factor =
                      billingCycle === 'annual'
                        ? Math.max(0, 1 - (plan.annualDiscountPercent || 0) / 100)
                        : 1;
                    const unit = (plan.pricePerSeatMonthly * factor).toFixed(2);
                    return (
                      <div
                        key={plan.id}
                        onClick={() => handleSelectPlan(plan)}
                        className={`rounded-xl p-4 border cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-[#1b2232] border-[#2563eb] ring-2 ring-[#2563eb]/40'
                            : 'bg-[#181c24] border-gray-800 hover:border-gray-600'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white text-sm">{plan.name}</span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-400" />}
                          </div>
                          <p className="text-[11px] text-gray-400 mt-1">{plan.tagline}</p>
                          <div className="mt-3 flex items-baseline gap-1">
                            <span className="text-2xl font-extrabold text-white">{formatMvr(unit)}</span>
                            <span className="text-[11px] text-gray-400">/ seat / mo</span>
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {plan.minSeats}–{plan.maxSeats.toLocaleString()} seats
                          </div>
                          <ul className="mt-3 space-y-1.5 text-[11px] text-gray-300">
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-start gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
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

              {/* Checkout card */}
              <div className="rounded-xl border border-gray-800 bg-[#181c24] p-5 space-y-4 h-fit">
                <div className="flex items-center gap-2 font-bold text-white text-sm pb-3 border-b border-gray-800">
                  <CreditCard className="w-4 h-4 text-blue-400" />
                  Organization &amp; License Checkout
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                    <Building2 className="w-3 h-3 inline mr-1" />
                    Company / Tenant Name
                  </label>
                  <input
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Acme Corp"
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-gray-700 text-xs text-white focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                    Billing &amp; M365 Admin Email
                  </label>
                  <input
                    required
                    type="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="admin@acmecorp.com"
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-gray-700 text-xs text-white focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                    <Users className="w-3 h-3 inline mr-1" />
                    Licensed Mailbox Seats ({selectedPlan?.minSeats ?? 1}–{selectedPlan?.maxSeats.toLocaleString() ?? 1000})
                  </label>
                  <input
                    type="number"
                    required
                    min={selectedPlan?.minSeats ?? 1}
                    max={selectedPlan?.maxSeats ?? 10000}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-gray-700 text-xs text-white focus:outline-none focus:border-[#2563eb]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={startAsTrial}
                    onChange={(e) => setStartAsTrial(e.target.checked)}
                  />
                  Start {selectedPlan?.trialDays || 14}-day free trial first (MVR 0 due today)
                </label>

                {!startAsTrial && (
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      Payment Method Reference
                    </label>
                    <input
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value)}
                      placeholder="Visa •••• 4242"
                      className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-gray-700 text-xs text-white focus:outline-none focus:border-[#2563eb]"
                    />
                  </div>
                )}

                <div className="p-3 rounded-lg bg-[#0b0e14] border border-gray-800 space-y-1 text-xs">
                  <div className="flex justify-between text-gray-400">
                    <span>
                      {selectedPlan?.name} ({seats} seats)
                    </span>
                    <span>{formatMvr(pricing.unit)}/seat</span>
                  </div>
                  {pricing.savings > 0 && (
                    <div className="flex justify-between text-emerald-400 text-[11px]">
                      <span>Annual billing savings</span>
                      <span>{formatMvr(-pricing.savings)}/yr</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-white pt-1 border-t border-gray-800 text-sm">
                    <span>{startAsTrial ? 'Due Today (Trial)' : `Total (${billingCycle})`}</span>
                    <span>{formatMvr(pricing.total)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !msConfigured}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {loading
                    ? 'Preparing M365 SSO Checkout...'
                    : startAsTrial
                    ? 'Start Trial & Sign Up via M365'
                    : 'Subscribe & Connect Microsoft 365'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
