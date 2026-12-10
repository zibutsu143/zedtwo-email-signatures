import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileSignature,
  Grid3X3,
  HelpCircle,
  LayoutGrid,
  Mail,
  MonitorSmartphone,
  Send,
  Shield,
  Sliders,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { AppId, DirectoryUser, Tenant } from '../../types/models.ts';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface AppLauncherEntry {
  id: AppId;
  title: string;
  subtitle: string;
  accent?: boolean;
}

const APP_LAUNCHER_ENTRIES: AppLauncherEntry[] = [
  {
    id: 'signatures',
    title: 'Signatures',
    subtitle: 'Manage signatures, auto replies & one-click surveys',
    accent: true,
  },
  {
    id: 'admin',
    title: 'Admin Panel',
    subtitle: 'Manage tenants, modes, SMTP & subscriptions',
  },
  {
    id: 'addin',
    title: 'Mail Client Add-in',
    subtitle: 'Deploy & test client-side compose add-in',
    accent: true,
  },
  {
    id: 'attributes',
    title: 'Attributes manager',
    subtitle: 'Manage directory & custom attributes (admins)',
    accent: true,
  },
  {
    id: 'user-info',
    title: 'My user info',
    subtitle: 'Self-service info & copy personal signature',
    accent: true,
  },
  {
    id: 'insights',
    title: 'Insights',
    subtitle: 'View CSAT ratings & comments from surveys',
    accent: true,
  },
  {
    id: 'delivery',
    title: 'Mail & Delivery Hub',
    subtitle: 'Use signatures now: Copy, Export, Compose & Send',
    accent: true,
  },
];

const APP_TITLES: Record<AppId, string> = {
  signatures: 'Signatures',
  admin: 'Admin Panel',
  addin: 'Mail Client Add-in',
  attributes: 'Attributes manager',
  'user-info': 'My user info',
  insights: 'Insights',
  delivery: 'Mail & Delivery Hub',
};

export function getDefaultNavItems(app: AppId): SidebarNavItem[] {
  switch (app) {
    case 'signatures':
      return [
        { id: 'signatures', label: 'Signatures', icon: <FileSignature className="w-4 h-4" /> },
        { id: 'access', label: 'Access rights', icon: <Shield className="w-4 h-4" /> },
        { id: 'templates', label: 'Templates', icon: <LayoutGrid className="w-4 h-4" /> },
      ];
    case 'admin':
      return [
        { id: 'tenants', label: 'Tenants', icon: <Building2 className="w-4 h-4" /> },
        { id: 'signatures-link', label: 'Signatures', icon: <Mail className="w-4 h-4" /> },
        { id: 'billing', label: 'Billing', icon: <CreditCard className="w-4 h-4" /> },
        { id: 'service-status', label: 'Service status', icon: <Activity className="w-4 h-4" /> },
        { id: 'account-admins', label: 'Account & admins', icon: <Users className="w-4 h-4" /> },
        { id: 'apps', label: 'Apps', icon: <LayoutGrid className="w-4 h-4" /> },
      ];
    case 'attributes':
      return [
        { id: 'users', label: 'Users & cache', icon: <Users className="w-4 h-4" /> },
        { id: 'visibility', label: 'Attribute visibility', icon: <Sliders className="w-4 h-4" /> },
      ];
    case 'user-info':
      return [
        { id: 'profile', label: 'My user info', icon: <UserCheck className="w-4 h-4" /> },
        { id: 'my-signatures', label: 'My signatures', icon: <FileSignature className="w-4 h-4" /> },
      ];
    case 'insights':
      return [
        { id: 'analytics', label: 'Insights & Reports', icon: <BarChart3 className="w-4 h-4" /> },
        { id: 'surveys', label: 'One-click surveys', icon: <Sparkles className="w-4 h-4" /> },
        { id: 'link-clicks', label: 'Link & banner tracking', icon: <Activity className="w-4 h-4" /> },
      ];
    case 'addin':
      return [
        { id: 'overview', label: 'Mail Client Add-in', icon: <MonitorSmartphone className="w-4 h-4" /> },
      ];
    case 'delivery':
      return [
        { id: 'quick-use', label: 'Get & Use Signature', icon: <FileSignature className="w-4 h-4" /> },
        { id: 'composer', label: 'Mail Composer & Test', icon: <Send className="w-4 h-4" /> },
        { id: 'sent-box', label: 'Sent & Inbox Log', icon: <Mail className="w-4 h-4" /> },
      ];
  }
}

interface AppShellProps {
  activeApp: AppId;
  activeNav: string;
  onSelectApp: (app: AppId, defaultNav?: string) => void;
  onSelectNav: (navId: string) => void;
  tenant: Tenant | null;
  users: DirectoryUser[];
  activeUserEmail: string;
  onChangeActiveUser: (email: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeApp,
  activeNav,
  onSelectApp,
  onSelectNav,
  tenant,
  users,
  activeUserEmail,
  onChangeActiveUser,
  children,
}) => {
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLauncherOpen(false);
        setWhatsNewOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navItems = getDefaultNavItems(activeApp);
  const currentUser = users.find((u) => u.email.toLowerCase() === activeUserEmail.toLowerCase()) ?? users[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11] text-slate-100">
      {/* Sleek obsidian status bar when SMTP isn't configured yet */}
      {!bannerDismissed && tenant && !tenant.smtp.enabled && (
        <div className="bg-[#0d121b] text-slate-300 text-xs px-4 py-1.5 flex items-center justify-between border-b border-[#232d3f]">
          <div className="flex-1 text-center font-medium">
            <span>
              Ready for immediate signature copy &amp; add-in export. Want to send live SMTP emails too? Configure SMTP in{' '}
            </span>
            <button
              type="button"
              onClick={() => onSelectApp('admin', 'tenants')}
              className="text-blue-400 underline hover:text-blue-300 cursor-pointer font-semibold"
            >
              Admin Panel
            </button>{' '}
            or use the{' '}
            <button
              type="button"
              onClick={() => onSelectApp('delivery', 'quick-use')}
              className="text-blue-400 underline hover:text-blue-300 cursor-pointer font-semibold"
            >
              Mail &amp; Delivery Hub
            </button>
            .
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer transition-colors"
            title="Dismiss notice"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top Deep Obsidian Navigation Bar with Sapphire (#2563eb) accent underline */}
      <header className="h-[54px] bg-[#0d121b]/95 backdrop-blur-md text-white border-b-2 border-[#2563eb] px-3 sm:px-4 flex items-center justify-between relative z-40 shrink-0 shadow-lg shadow-black/30">
        <div className="flex items-center gap-3 min-w-0">
          {/* 9-dot App Launcher Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLauncherOpen((v) => !v);
                setWhatsNewOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Open ZedTwo app launcher"
              aria-expanded={launcherOpen}
              className="relative z-50 p-2 rounded-lg hover:bg-[#192233] border border-transparent hover:border-[#313f59] transition-colors cursor-pointer"
            >
              <Grid3X3 className="w-5 h-5 text-slate-200" aria-hidden="true" />
            </button>

            {launcherOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setLauncherOpen(false)} />
                <div className="absolute left-0 top-[46px] w-[316px] bg-[#131a26]/98 backdrop-blur-xl text-slate-100 rounded-xl shadow-2xl border border-[#313f59] p-3.5 z-50">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2 mb-2.5">
                    ZedTwo Suite
                  </div>
                  <div className="space-y-1">
                    {APP_LAUNCHER_ENTRIES.map((entry) => {
                      const isCurrent = activeApp === entry.id;
                      return (
                        <button
                          type="button"
                          key={entry.id}
                          onClick={() => {
                            setLauncherOpen(false);
                            onSelectApp(entry.id);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer block border ${
                            isCurrent
                              ? 'bg-blue-600/20 border-blue-500/45 text-white'
                              : 'border-transparent hover:bg-[#192233] hover:border-[#232d3f]'
                          }`}
                        >
                          <div
                            className={`text-[13px] font-semibold ${
                              isCurrent
                                ? 'text-white'
                                : entry.accent
                                ? 'text-blue-400'
                                : 'text-slate-100'
                            }`}
                          >
                            {entry.title}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                            {entry.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Brand Badge + App Title */}
          <button
            type="button"
            onClick={() => onSelectApp('signatures')}
            className="flex items-center gap-2.5 cursor-pointer group min-w-0"
          >
            <div className="border border-[#313f59] bg-[#080b11] rounded-lg px-2.5 py-1 text-[13px] tracking-wider font-extrabold flex items-center shadow-inner shrink-0 group-hover:border-blue-500/50 transition-colors">
              <span className="text-white">ZED</span>
              <span className="text-blue-400">TWO</span>
            </div>
            <span className="text-[15px] font-semibold text-white tracking-tight truncate">
              {APP_TITLES[activeApp]}
            </span>
          </button>

          {tenant && (
            <span className="hidden md:inline-flex items-center gap-1.5 ml-2 px-2.5 py-0.5 rounded-md bg-[#131a26] text-xs text-slate-200 border border-[#232d3f] whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" aria-hidden="true" />
              <span className="font-medium">{tenant.name}</span>
              <span className="text-slate-500">&middot;</span>
              <span className="font-mono text-[11px] text-blue-300">{tenant.signatureMode.toUpperCase()}</span>
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectApp('delivery', 'quick-use')}
            className="hidden sm:inline-flex zt-btn-primary py-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Use My Signature
          </button>

          <button
            type="button"
            onClick={() => {
              setWhatsNewOpen((v) => !v);
              setLauncherOpen(false);
              setProfileOpen(false);
            }}
            aria-expanded={whatsNewOpen}
            className="relative z-50 px-2.5 py-1.5 rounded-lg hover:bg-[#192233] border border-transparent hover:border-[#313f59] text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Bell className="w-4 h-4 text-slate-300" aria-hidden="true" />
            <span className="hidden sm:inline">What&apos;s new?</span>
            <span className="bg-blue-600 text-white text-[10px] font-bold px-1.5 rounded-full leading-4 tabular-nums">
              3
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectApp('addin')}
            className="p-2 rounded-lg hover:bg-[#192233] border border-transparent hover:border-[#313f59] text-slate-300 hover:text-white cursor-pointer transition-colors"
            title="Mail Client Add-in & Setup Guide"
            aria-label="Mail Client Add-in & Setup Guide"
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Active User Profile Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setLauncherOpen(false);
                setWhatsNewOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="Switch active identity"
              className="relative z-50 w-8 h-8 rounded-full bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/40 flex items-center justify-center text-xs font-bold text-white cursor-pointer transition-colors"
              title={currentUser ? `${currentUser.displayName} (${currentUser.email})` : 'Switch active user'}
            >
              {currentUser?.initials || 'ZT'}
            </button>

            {profileOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                <div className="absolute right-0 top-[44px] w-76 bg-[#131a26]/98 backdrop-blur-xl text-slate-100 rounded-xl shadow-2xl border border-[#313f59] p-3.5 z-50">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                    Active Identity (Preview &amp; My Info)
                  </div>
                  <div className="space-y-1 max-h-60 overflow-y-auto pr-0.5">
                    {users.map((u) => {
                      const selected = u.email.toLowerCase() === activeUserEmail.toLowerCase();
                      return (
                        <button
                          type="button"
                          key={u.id}
                          onClick={() => {
                            onChangeActiveUser(u.email);
                            setProfileOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 cursor-pointer border transition-colors ${
                            selected
                              ? 'bg-blue-600/20 border-blue-500/40 text-blue-200 font-semibold'
                              : 'border-transparent hover:bg-[#192233] text-slate-200'
                          }`}
                        >
                          <img
                            src={u.photoUrl}
                            alt={u.displayName}
                            className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#313f59]"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-white">{u.displayName}</div>
                            <div className="text-[11px] text-slate-400 truncate">{u.title || u.email}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-[#232d3f] mt-2.5 pt-2.5 flex justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSelectApp('user-info');
                      }}
                      className="text-blue-400 hover:text-blue-300 hover:underline font-medium cursor-pointer"
                    >
                      Open My user info
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSelectApp('admin');
                      }}
                      className="text-slate-300 hover:text-white hover:underline cursor-pointer"
                    >
                      Admin Panel
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {whatsNewOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setWhatsNewOpen(false)} />
              <div className="absolute right-4 top-[50px] w-80 bg-[#131a26]/98 backdrop-blur-xl text-slate-100 rounded-xl shadow-2xl border border-[#313f59] p-4 z-50 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-white">What&apos;s New in ZedTwo</div>
                  <button
                    type="button"
                    onClick={() => setWhatsNewOpen(false)}
                    aria-label="Close What's new"
                    className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-[#192233] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="p-2.5 rounded-lg bg-blue-600/15 border border-blue-500/35">
                  <div className="font-semibold text-blue-300">1-Click Rich Copy &amp; SMTP Delivery</div>
                  <div className="text-slate-300 mt-0.5 leading-relaxed">
                    Copy formatted signatures directly into your mail client, or send via SMTP.
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#192233] border border-[#232d3f]">
                  <div className="font-semibold text-slate-100">Live CSAT Surveys &amp; Insights</div>
                  <div className="text-slate-400 mt-0.5 leading-relaxed">
                    Every survey link in rendered signatures logs ratings and comments directly to ZedTwo Insights.
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#192233] border border-[#232d3f]">
                  <div className="font-semibold text-slate-100">QR Code vCards &amp; Conditional Blocks</div>
                  <div className="text-slate-400 mt-0.5 leading-relaxed">
                    Insert dynamic scannable vCard QR codes and multi-condition placeholders.
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Layout: Obsidian Left Sidebar + Deep Carbon Main Stage */}
      <div className="flex flex-1 min-h-0">
        <aside
          className={`${
            sidebarCollapsed ? 'w-[58px]' : 'w-[228px]'
          } bg-[#0d121b] border-r border-[#232d3f] flex flex-col justify-between relative transition-all duration-150 shrink-0`}
        >
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-5 h-10 bg-[#131a26] border border-[#313f59] border-l-0 rounded-r-lg flex items-center justify-center text-slate-400 hover:text-blue-400 hover:border-blue-500/50 shadow-lg absolute -right-5 top-1/2 -translate-y-1/2 z-20 cursor-pointer transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <nav className="py-3 px-2 space-y-1" aria-label="Workspace Navigation">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    if (activeApp === 'admin' && item.id === 'signatures-link') {
                      onSelectApp('signatures');
                      return;
                    }
                    onSelectNav(item.id);
                  }}
                  title={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-300 font-semibold border border-blue-500/40 shadow-sm'
                      : 'text-slate-300 hover:bg-[#192233] hover:text-white border border-transparent font-medium'
                  }`}
                >
                  <span className={isActive ? 'text-blue-400 shrink-0' : 'text-slate-400 shrink-0'}>
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="px-4 py-4 border-t border-[#232d3f] text-[11px] text-slate-400 space-y-0.5 bg-[#0a0e16]">
              <div className="font-semibold text-slate-200">ZedTwo Signatures</div>
              <div className="text-slate-500">Cloud &amp; Client Studio</div>
            </div>
          )}
        </aside>

        <main className="flex-1 bg-[#080b11] min-w-0 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
};
