import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Banknote,
  Building2,
  CreditCard,
  Layers,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { formatMvr, getOrderAmountMvr } from '../utils/currency.ts';
import {
  superadminApi,
  type EnrichedTenant,
  type SuperadminOverviewResponse,
} from './superadminApi.ts';
import { SuperAdminLogin } from './SuperAdminLogin.tsx';
import { TenantsPanel } from './TenantsPanel.tsx';
import { BillingPaymentsPanel } from './BillingPaymentsPanel.tsx';
import { PlansPanel } from './PlansPanel.tsx';
import { PlatformConfigPanel } from './PlatformConfigPanel.tsx';
import type { PlatformSessionRecord } from '../types/models.ts';

type TabId = 'overview' | 'tenants' | 'billing' | 'plans' | 'config';

export function SuperAdminApp() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [platformName, setPlatformName] = useState('ZedTwo');
  const [sessionAdmin, setSessionAdmin] = useState<PlatformSessionRecord | null>(null);
  const [overview, setOverview] = useState<SuperadminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [chargeModalTenant, setChargeModalTenant] = useState<EnrichedTenant | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await superadminApi.getOverview();
      setOverview(data);
      if (data.settings?.platformName) setPlatformName(data.settings.platformName);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load platform data');
    } finally {
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    let mounted = true;
    superadminApi
      .getSession()
      .then((res) => {
        if (!mounted) return;
        setPlatformName(res.platformName || 'ZedTwo');
        if (res.authenticated && res.admin) {
          setSessionAdmin(res.admin);
          void loadOverview();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setCheckingSession(false);
      });

    const handleUnauth = () => {
      setSessionAdmin(null);
      setOverview(null);
    };
    window.addEventListener('zedtwo:superadmin-unauthenticated', handleUnauth);
    return () => {
      mounted = false;
      window.removeEventListener('zedtwo:superadmin-unauthenticated', handleUnauth);
    };
  }, [loadOverview]);

  async function handleLogout() {
    await superadminApi.logout().catch(() => undefined);
    setSessionAdmin(null);
    setOverview(null);
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-slate-300 flex items-center justify-center text-sm">
        Connecting to ZedTwo Platform Control Plane...
      </div>
    );
  }

  if (!sessionAdmin) {
    return (
      <SuperAdminLogin
        platformName={platformName}
        onAuthenticated={(session) => {
          setSessionAdmin(session);
          void loadOverview();
        }}
      />
    );
  }

  const tabs: { id: TabId; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'tenants', label: 'Tenants & Blocking', icon: Building2, count: overview?.kpis.totalTenants },
    { id: 'billing', label: 'Billing & Payments', icon: CreditCard, count: overview?.kpis.totalOrders },
    { id: 'plans', label: 'Subscription Models', icon: Layers, count: overview?.plans.length },
    { id: 'config', label: 'Platform Config & Admins', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0d111a]/95 backdrop-blur px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-sm tracking-tight">
                  {platformName} Platform Super Admin
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300">
                  Control Plane
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Multi-tenant billing, subscription plans, tenant enforcement & global policies
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121722] hover:bg-slate-800 px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-white">{sessionAdmin.displayName}</div>
              <div className="text-[10px] text-slate-400">
                @{sessionAdmin.username} &bull; {sessionAdmin.role}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121722] hover:border-rose-500/40 hover:text-rose-300 px-3 py-1.5 text-xs text-slate-300 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        {/* Nav Tabs */}
        <div className="max-w-7xl mx-auto flex items-center gap-1 mt-3 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-[#121722]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-blue-700 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6">
        {!overview ? (
          <div className="rounded-xl border border-slate-800 bg-[#121722] p-10 text-center text-xs text-slate-400">
            Loading platform overview...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Tenants</span>
                      <Building2 className="h-4 w-4 text-blue-400" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-2">
                      {overview.kpis.totalTenants}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {overview.kpis.activeTenants} Active &bull; {overview.kpis.blockedTenants}{' '}
                      Blocked
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Paid Platform Revenue (MVR)</span>
                      <Banknote className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="text-2xl font-bold text-emerald-400 mt-2">
                      {formatMvr(overview.kpis.paidRevenueMvr)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Across {overview.kpis.totalOrders} billing orders
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Seat Utilization</span>
                      <Users className="h-4 w-4 text-blue-400" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-2">
                      {overview.kpis.totalSeatsUsed} / {overview.kpis.totalSeatsPurchased}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Licensed vs provisioned users
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Live SSO Sessions</span>
                      <Activity className="h-4 w-4 text-amber-400" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-2">
                      {overview.kpis.activeUserSessions}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Self-serve signup:{' '}
                      <span className="text-slate-200">
                        {overview.settings.allowSelfServeSignup ? 'Open' : 'Paused'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">Organizations Health</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('tenants')}
                        className="text-xs text-blue-400 hover:underline cursor-pointer"
                      >
                        Manage Tenants &rarr;
                      </button>
                    </div>
                    <div className="space-y-2">
                      {overview.tenants.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0e14] px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-white flex items-center gap-2">
                              {t.name}
                              {t.isBlocked && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-rose-300 bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 rounded">
                                  <Ban className="h-2.5 w-2.5" />
                                  Blocked
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {t.primaryDomain} &bull; {t.plan} ({t.subscriptionStatus})
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-slate-200">
                              {t.licensesUsed}/{t.licensesTotal} seats
                            </div>
                            <div className="text-[11px] text-emerald-400">
                              {formatMvr(t.totalPaidMvr)} paid
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">Recent Billing Transactions</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('billing')}
                        className="text-xs text-blue-400 hover:underline cursor-pointer"
                      >
                        Full Ledger &rarr;
                      </button>
                    </div>
                    <div className="space-y-2">
                      {overview.orders.slice(0, 6).map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0e14] px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-white">{o.tenantName}</div>
                            <div className="text-[11px] text-slate-400">
                              {o.planName} &bull; {o.seatsPurchased} seats ({o.billingCycle})
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-emerald-400">
                              {formatMvr(getOrderAmountMvr(o))}
                            </div>
                            <div className="text-[10px] uppercase text-slate-400">{o.status}</div>
                          </div>
                        </div>
                      ))}
                      {overview.orders.length === 0 && (
                        <div className="text-xs text-slate-500 py-8 text-center">
                          No orders recorded yet.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tenants' && (
              <TenantsPanel
                tenants={overview.tenants}
                plans={overview.plans}
                onRefresh={loadOverview}
                onToast={showToast}
                onOpenChargeModal={(tenant) => {
                  setChargeModalTenant(tenant);
                  setActiveTab('billing');
                }}
              />
            )}

            {activeTab === 'billing' && (
              <BillingPaymentsPanel
                tenants={overview.tenants}
                plans={overview.plans}
                orders={overview.orders}
                chargeModalTenant={chargeModalTenant}
                onSetChargeModalTenant={setChargeModalTenant}
                onRefresh={loadOverview}
                onToast={showToast}
              />
            )}

            {activeTab === 'plans' && (
              <PlansPanel
                plans={overview.plans}
                onRefresh={loadOverview}
                onToast={showToast}
              />
            )}

            {activeTab === 'config' && (
              <PlatformConfigPanel
                currentAdmin={sessionAdmin}
                settings={overview.settings}
                activeSessions={overview.activeSessions}
                telemetry={overview.telemetry}
                admins={overview.admins}
                onRefresh={loadOverview}
                onToast={showToast}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
