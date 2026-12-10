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
import { formatMvr, formatSeatRange } from '../../utils/currency.ts';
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
    <div className="min-h-screen bg-[#17184B] text-[#FFFFFB] flex flex-col relative overflow-x-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(39,146,195,0.20),transparent_70%)]" />
      {/* Header */}
      <header className="relative z-20 border-b border-[#3D4F69] bg-[#12143D]/95 backdrop-blur-md px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-[#2792C3] to-[#33A6B8] flex items-center justify-center font-extrabold text-[#17184B] text-sm shadow-lg shadow-[#0a0b26]/50 border border-[#80989B]/40">
            Z2
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[#FFFFFB] tracking-tight text-sm flex flex-wrap items-center gap-2">
              <span>ZedTwo {appLabel}</span>
              <span className="px-2 py-0.5 rounded-md bg-[#2B374B] border border-[#80989B]/60 text-[11px] font-mono text-[#5EC4D4] max-w-full truncate whitespace-nowrap">
                {typeof window !== 'undefined' ? window.location.host : ''}
              </span>
            </div>
            <div className="text-xs text-[#98AEB1]">
              Enterprise Email Signatures &amp; Cloud M365 Identity Gateway
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs max-w-full">
          <span className="inline-flex items-center gap-1.5 text-[#6EE7B7] bg-[#232B45] border border-[#34D399]/50 px-2.5 py-1.5 rounded-lg whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Protected by Microsoft 365 SSO
          </span>
          <a
            href={altSubdomainUrl}
            target="_blank"
            rel="noreferrer"
            className="zt-btn-secondary whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#5EC4D4] shrink-0" aria-hidden="true" />
            {altSubdomainLabel} <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-5xl space-y-6">
          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#2B374B] border border-[#F87171]/60 text-[#FCA5A5] text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#F87171]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Mode Toggle */}
          <div className="flex items-center justify-center">
            <div className="inline-flex rounded-xl bg-[#12143D] p-1 border border-[#3D4F69] shadow-inner">
              <button
                type="button"
                onClick={() => setTab('signin')}
                className={`px-5 py-2 rounded-lg text-xs cursor-pointer transition-all ${
                  tab === 'signin'
                    ? 'bg-[#2792C3] text-[#17184B] font-bold shadow-md shadow-[#0a0b26]/40'
                    : 'text-[#E6ECEE] hover:text-[#FFFFFB] hover:bg-[#2B374B] font-semibold'
                }`}
              >
                Sign in with Microsoft 365
              </button>
              <button
                type="button"
                onClick={() => setTab('signup')}
                className={`px-5 py-2 rounded-lg text-xs cursor-pointer transition-all ${
                  tab === 'signup'
                    ? 'bg-[#2792C3] text-[#17184B] font-bold shadow-md shadow-[#0a0b26]/40'
                    : 'text-[#E6ECEE] hover:text-[#FFFFFB] hover:bg-[#2B374B] font-semibold'
                }`}
              >
                Sign up &amp; Buy Subscription
              </button>
            </div>
          </div>

          {tab === 'signin' ? (
            <div className="max-w-md mx-auto zt-card p-7 shadow-2xl space-y-5">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-xl bg-[#232B45] border border-[#33A6B8]/60 text-[#5EC4D4] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                </div>
                <h1 className="text-xl font-bold text-[#FFFFFB] tracking-tight">Sign in to ZedTwo</h1>
                <p className="text-xs text-[#98AEB1] leading-relaxed">
                  Single Sign-On via Microsoft 365 Entra ID. Sign in once to access both{' '}
                  <span className="text-[#FFFFFB] font-semibold">Admin Panel</span> and{' '}
                  <span className="text-[#FFFFFB] font-semibold">Signatures Studio</span> across subdomains.
                </p>
              </div>

              <div>
                <label htmlFor="zt-sso-login-hint" className="block text-[11px] font-semibold text-[#98AEB1] mb-1.5">
                  Work Email (optional hint)
                </label>
                <input
                  id="zt-sso-login-hint"
                  name="loginHint"
                  type="email"
                  autoComplete="email"
                  value={loginHint}
                  onChange={(e) => setLoginHint(e.target.value)}
                  placeholder="owner@yourcompany.com"
                  className="zt-input text-sm"
                />
              </div>

              <button
                type="button"
                disabled={!msConfigured}
                onClick={handleM365SignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-[#0a0b26]/40 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" fill="none" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                  <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                </svg>
                Continue with Microsoft 365 SSO
              </button>

              <div className="pt-3 border-t border-[#3D4F69] text-center text-xs text-[#98AEB1]">
                New organization?{' '}
                <button
                  type="button"
                  onClick={() => setTab('signup')}
                  className="text-[#5EC4D4] hover:text-[#FFFFFB] hover:underline font-semibold cursor-pointer"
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
                    <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">Select Subscription Plan</h2>
                    <p className="text-xs text-[#98AEB1]">
                      Every seat includes Outlook Web, Mac, iOS, Android &amp; Cloud signatures synced to Microsoft 365.
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg bg-[#12143D] border border-[#3D4F69] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('monthly')}
                      className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                        billingCycle === 'monthly'
                          ? 'bg-[#2792C3] text-[#17184B] font-bold'
                          : 'text-[#98AEB1] hover:text-[#FFFFFB]'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('annual')}
                      className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                        billingCycle === 'annual'
                          ? 'bg-[#2792C3] text-[#17184B] font-bold'
                          : 'text-[#98AEB1] hover:text-[#FFFFFB]'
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
                      <button
                        type="button"
                        key={plan.id}
                        onClick={() => handleSelectPlan(plan)}
                        className={`text-left rounded-xl p-4 border cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-[#232B45] border-[#33A6B8] ring-2 ring-[#33A6B8]/40 shadow-lg shadow-[#0a0b26]/40'
                            : 'bg-[#2B374B] border-[#3D4F69] hover:border-[#80989B] hover:bg-[#36455E]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#FFFFFB] text-sm">{plan.name}</span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-[#5EC4D4] shrink-0" aria-hidden="true" />}
                          </div>
                          <p className="text-[11px] text-[#98AEB1] mt-1">{plan.tagline}</p>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
                            <span className="text-xl font-extrabold text-[#FFFFFB] whitespace-nowrap">{formatMvr(unit)}</span>
                            <span className="text-[11px] text-[#98AEB1] whitespace-nowrap">/ seat / mo</span>
                          </div>
                          <div className="text-[11px] text-[#98AEB1] mt-0.5 tabular-nums">
                            {formatSeatRange(plan.minSeats, plan.maxSeats)}
                          </div>
                          <ul className="mt-3 space-y-1.5 text-[11px] text-[#E6ECEE]">
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-start gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Checkout card */}
              <div className="zt-card p-5 space-y-4 h-fit">
                <div className="flex items-center gap-2 font-bold text-[#FFFFFB] text-sm pb-3 border-b border-[#3D4F69]">
                  <CreditCard className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
                  Organization &amp; License Checkout
                </div>

                <div>
                  <label htmlFor="zt-signup-org" className="block text-[11px] font-semibold text-[#98AEB1] mb-1">
                    <Building2 className="w-3 h-3 inline mr-1" aria-hidden="true" />
                    Company / Tenant Name
                  </label>
                  <input
                    id="zt-signup-org"
                    name="organizationName"
                    type="text"
                    autoComplete="organization"
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Acme Corp"
                    className="zt-input text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="zt-signup-email" className="block text-[11px] font-semibold text-[#98AEB1] mb-1">
                    Billing &amp; M365 Admin Email
                  </label>
                  <input
                    id="zt-signup-email"
                    name="billingEmail"
                    required
                    type="email"
                    autoComplete="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="admin@acmecorp.com"
                    className="zt-input text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="zt-signup-seats" className="block text-[11px] font-semibold text-[#98AEB1] mb-1">
                    <Users className="w-3 h-3 inline mr-1" aria-hidden="true" />
                    Licensed Mailbox Seats ({formatSeatRange(selectedPlan?.minSeats ?? 1, selectedPlan?.maxSeats ?? 1000, false)})
                  </label>
                  <input
                    id="zt-signup-seats"
                    name="seats"
                    type="number"
                    required
                    min={selectedPlan?.minSeats ?? 1}
                    max={selectedPlan?.maxSeats ?? 10000}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value) || 1)}
                    className="zt-input text-xs tabular-nums"
                  />
                </div>

                <label htmlFor="zt-signup-trial" className="flex items-center gap-2 text-xs text-[#E6ECEE] cursor-pointer pt-1">
                  <input
                    id="zt-signup-trial"
                    name="startAsTrial"
                    type="checkbox"
                    checked={startAsTrial}
                    onChange={(e) => setStartAsTrial(e.target.checked)}
                    className="accent-[#2792C3]"
                  />
                  Start {selectedPlan?.trialDays || 14}-day free trial first (MVR 0 due today)
                </label>

                {!startAsTrial && (
                  <div>
                    <label htmlFor="zt-signup-card" className="block text-[11px] font-semibold text-[#98AEB1] mb-1">
                      Payment Method Reference
                    </label>
                    <input
                      id="zt-signup-card"
                      name="cardLast4"
                      type="text"
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value)}
                      placeholder="Visa •••• 4242"
                      className="zt-input text-xs"
                    />
                  </div>
                )}

                <div className="p-3.5 rounded-lg bg-[#232B45] border border-[#3D4F69] space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between text-[#98AEB1]">
                    <span>
                      {selectedPlan?.name} ({seats} seats)
                    </span>
                    <span>{formatMvr(pricing.unit)}/seat</span>
                  </div>
                  {pricing.savings > 0 && (
                    <div className="flex justify-between text-[#34D399] text-[11px]">
                      <span>Annual billing savings</span>
                      <span>{formatMvr(-pricing.savings)}/yr</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-[#FFFFFB] pt-1.5 border-t border-[#3D4F69] text-sm">
                    <span>{startAsTrial ? 'Due Today (Trial)' : `Total (${billingCycle})`}</span>
                    <span>{formatMvr(pricing.total)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !msConfigured}
                  className="zt-btn-primary w-full py-2.5"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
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
