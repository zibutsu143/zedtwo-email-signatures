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
      <div className="min-h-screen bg-[#17184B] text-[#98AEB1] flex items-center justify-center text-sm">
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
    <div className="min-h-screen bg-[#17184B] text-[#FFFFFB] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#3D4F69] bg-[#12143D]/95 backdrop-blur-md px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#232B45] border border-[#33A6B8]/65 flex items-center justify-center text-[#5EC4D4]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[#FFFFFB] text-sm tracking-tight">
                  {(platformName.includes('Platform') ? platformName : `${platformName} Platform`)} Super Admin
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#232B45] border border-[#33A6B8]/60 text-[#5EC4D4] whitespace-nowrap">
                  Control Plane
                </span>
              </div>
              <div className="text-[11px] text-[#98AEB1]">
                Multi-tenant billing, subscription plans, tenant enforcement &amp; global policies
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={refreshing}
              className="zt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#5EC4D4] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-[#FFFFFB]">{sessionAdmin.displayName}</div>
              <div className="text-[10px] text-[#98AEB1]">
                @{sessionAdmin.username} &bull; {sessionAdmin.role}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#80989B]/60 bg-[#2B374B] hover:border-[#F87171]/60 hover:text-[#FCA5A5] px-3 py-1.5 text-xs text-[#E6ECEE] transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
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
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-[#2792C3] text-[#17184B] font-bold shadow-sm'
                    : 'text-[#98AEB1] hover:text-[#FFFFFB] hover:bg-[#232B45] font-medium'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                      active ? 'bg-[#17184B]/20 text-[#17184B] font-bold' : 'bg-[#232B45] border border-[#3D4F69] text-[#E6ECEE]'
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
            className={`rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-md ${
              toast.type === 'success'
                ? 'bg-[#232B45]/95 border-[#34D399]/60 text-[#6EE7B7]'
                : 'bg-[#232B45]/95 border-[#F87171]/60 text-[#FCA5A5]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6">
        {!overview ? (
          <div className="zt-card p-10 text-center text-xs text-[#98AEB1]">
            Loading platform overview...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="zt-card p-4">
                    <div className="flex items-center justify-between text-xs text-[#98AEB1]">
                      <span>Tenants</span>
                      <Building2 className="h-4 w-4 text-[#5EC4D4]" aria-hidden="true" />
                    </div>
                    <div className="text-2xl font-bold text-[#FFFFFB] mt-2 tabular-nums">
                      {overview.kpis.totalTenants}
                    </div>
                    <div className="text-[11px] text-[#98AEB1] mt-1 tabular-nums">
                      {overview.kpis.activeTenants} Active &bull; {overview.kpis.blockedTenants}{' '}
                      Blocked
                    </div>
                  </div>
                  <div className="zt-card p-4">
                    <div className="flex items-center justify-between text-xs text-[#98AEB1]">
                      <span>Paid Platform Revenue (MVR)</span>
                      <Banknote className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                    </div>
                    <div className="text-2xl font-bold text-[#6EE7B7] mt-2 tabular-nums">
                      {formatMvr(overview.kpis.paidRevenueMvr)}
                    </div>
                    <div className="text-[11px] text-[#98AEB1] mt-1 tabular-nums">
                      Across {overview.kpis.totalOrders} billing orders
                    </div>
                  </div>
                  <div className="zt-card p-4">
                    <div className="flex items-center justify-between text-xs text-[#98AEB1]">
                      <span>Seat Utilization</span>
                      <Users className="h-4 w-4 text-[#5EC4D4]" aria-hidden="true" />
                    </div>
                    <div className="text-2xl font-bold text-[#FFFFFB] mt-2 tabular-nums">
                      {overview.kpis.totalSeatsUsed} / {overview.kpis.totalSeatsPurchased}
                    </div>
                    <div className="text-[11px] text-[#98AEB1] mt-1">
                      Licensed vs provisioned users
                    </div>
                  </div>
                  <div className="zt-card p-4">
                    <div className="flex items-center justify-between text-xs text-[#98AEB1]">
                      <span>Live SSO Sessions</span>
                      <Activity className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                    </div>
                    <div className="text-2xl font-bold text-[#FFFFFB] mt-2 tabular-nums">
                      {overview.kpis.activeUserSessions}
                    </div>
                    <div className="text-[11px] text-[#98AEB1] mt-1">
                      Self-serve signup:{' '}
                      <span className="text-[#E6ECEE]">
                        {overview.settings.allowSelfServeSignup ? 'Open' : 'Paused'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="zt-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#FFFFFB]">Organizations Health</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('tenants')}
                        className="text-xs text-[#5EC4D4] hover:text-[#FFFFFB] hover:underline cursor-pointer"
                      >
                        Manage Tenants &rarr;
                      </button>
                    </div>
                    <div className="space-y-2">
                      {overview.tenants.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-lg border border-[#3D4F69] bg-[#141742] px-3.5 py-2.5 text-xs hover:border-[#80989B] transition-colors"
                        >
                          <div>
                            <div className="font-semibold text-[#FFFFFB] flex items-center gap-2">
                              {t.name}
                              {t.isBlocked && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5] bg-[#232B45] border border-[#F87171]/60 px-1.5 py-0.5 rounded whitespace-nowrap">
                                  <Ban className="h-2.5 w-2.5" aria-hidden="true" />
                                  Blocked
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#98AEB1]">
                              {t.primaryDomain} &bull; {t.plan} ({t.subscriptionStatus})
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold text-[#E6ECEE]">
                              {t.licensesUsed}/{t.licensesTotal} seats
                            </div>
                            <div className="text-[11px] text-[#6EE7B7] whitespace-nowrap">
                              {formatMvr(t.totalPaidMvr)} paid
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="zt-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#FFFFFB]">Recent Billing Transactions</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('billing')}
                        className="text-xs text-[#5EC4D4] hover:text-[#FFFFFB] hover:underline cursor-pointer"
                      >
                        Full Ledger &rarr;
                      </button>
                    </div>
                    <div className="space-y-2">
                      {overview.orders.slice(0, 6).map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between rounded-lg border border-[#3D4F69] bg-[#141742] px-3.5 py-2.5 text-xs hover:border-[#80989B] transition-colors"
                        >
                          <div>
                            <div className="font-semibold text-[#FFFFFB]">{o.tenantName}</div>
                            <div className="text-[11px] text-[#98AEB1] tabular-nums">
                              {o.planName} &bull; {o.seatsPurchased} seats ({o.billingCycle})
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold text-[#6EE7B7]">
                              {formatMvr(getOrderAmountMvr(o))}
                            </div>
                            <div className="text-[10px] uppercase text-[#98AEB1]">{o.status}</div>
                          </div>
                        </div>
                      ))}
                      {overview.orders.length === 0 && (
                        <div className="text-xs text-[#98AEB1] py-8 text-center">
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
