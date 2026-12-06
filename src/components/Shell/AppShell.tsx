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
    <div className="min-h-screen flex flex-col bg-[#f3f4f6]">
      {/* Sleek black-grey-blue status bar when SMTP isn't configured yet */}
      {!bannerDismissed && tenant && !tenant.smtp.enabled && (
        <div className="bg-[#181c24] text-gray-200 text-xs px-4 py-1.5 flex items-center justify-between border-b border-gray-800">
          <div className="flex-1 text-center font-medium">
            <span>
              Ready for immediate signature copy &amp; add-in export. Want to send live SMTP emails too? Configure SMTP in{' '}
            </span>
            <button
              onClick={() => onSelectApp('admin', 'tenants')}
              className="text-[#60a5fa] underline hover:text-[#93c5fd] cursor-pointer font-semibold"
            >
              Admin Panel
            </button>{' '}
            or use the{' '}
            <button
              onClick={() => onSelectApp('delivery', 'quick-use')}
              className="text-[#60a5fa] underline hover:text-[#93c5fd] cursor-pointer font-semibold"
            >
              Mail &amp; Delivery Hub
            </button>
            .
          </div>
          <button
            onClick={() => setBannerDismissed(true)}
            className="text-gray-400 hover:text-white p-0.5 cursor-pointer"
            title="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Deep Black Navigation Bar with 3px Blue (#2563eb) accent border */}
      <header className="h-[52px] bg-[#0b0e14] text-white border-b-[3px] border-[#2563eb] px-3 flex items-center justify-between relative z-40 shrink-0">
        <div className="flex items-center gap-3">
          {/* 9-dot App Launcher Button */}
          <div className="relative">
            <button
              onClick={() => {
                setLauncherOpen((v) => !v);
                setWhatsNewOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Open ZedTwo app launcher"
              className="relative z-50 p-2 rounded hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Grid3X3 className="w-5 h-5 text-gray-200" />
            </button>

            {launcherOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setLauncherOpen(false)} />
                <div className="absolute left-0 top-[44px] w-[300px] bg-white text-[#111827] rounded-md shadow-2xl border border-gray-200 p-4 z-50">
                  <div className="text-sm font-bold text-[#111827] mb-3">ZedTwo apps</div>
                  <div className="space-y-1">
                    {APP_LAUNCHER_ENTRIES.map((entry) => {
                      const isCurrent = activeApp === entry.id;
                      return (
                        <button
                          key={entry.id}
                          onClick={() => {
                            setLauncherOpen(false);
                            onSelectApp(entry.id);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded transition-colors cursor-pointer block ${
                            isCurrent ? 'bg-[#dbeafe]' : 'hover:bg-[#f3f4f6]'
                          }`}
                        >
                          <div
                            className={`text-[14px] font-semibold ${
                              isCurrent
                                ? 'text-[#1f2937]'
                                : entry.accent
                                ? 'text-[#1d4ed8]'
                                : 'text-[#1f2937]'
                            }`}
                          >
                            {entry.title}
                          </div>
                          <div className="text-[11.5px] text-gray-500 leading-snug">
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

          {/* Outlined ZEDTWO Badge + App Title */}
          <button
            onClick={() => onSelectApp('signatures')}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="border border-gray-600 bg-black/40 rounded-md px-2.5 py-0.5 text-[14px] tracking-wider font-semibold flex items-center">
              <span className="text-white">ZED</span>
              <span className="text-[#3b82f6]">TWO</span>
            </div>
            <span className="text-[15px] font-semibold text-white tracking-tight">
              {APP_TITLES[activeApp]}
            </span>
          </button>

          {tenant && (
            <span className="hidden md:inline-flex items-center gap-1.5 ml-3 px-2 py-0.5 rounded bg-white/10 text-xs text-gray-200 border border-gray-700">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]" />
              {tenant.name} &middot; {tenant.signatureMode.toUpperCase()}
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onSelectApp('delivery', 'quick-use')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            Use My Signature
          </button>

          <button
            onClick={() => {
              setWhatsNewOpen((v) => !v);
              setLauncherOpen(false);
              setProfileOpen(false);
            }}
            className="relative z-50 px-2.5 py-1.5 rounded hover:bg-white/10 text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span className="hidden sm:inline">What&apos;s new?</span>
            <span className="bg-[#2563eb] text-white text-[10px] font-bold px-1.5 rounded-full leading-4">
              3
            </span>
          </button>

          <button
            onClick={() => onSelectApp('addin')}
            className="p-1.5 rounded hover:bg-white/10 text-gray-300 hover:text-white cursor-pointer"
            title="Mail Client Add-in & Setup Guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Active User Profile Switcher */}
          <div className="relative">
            <button
              onClick={() => {
                setProfileOpen((v) => !v);
                setLauncherOpen(false);
                setWhatsNewOpen(false);
              }}
              className="relative z-50 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 flex items-center justify-center text-xs font-bold text-white cursor-pointer"
              title={currentUser ? `${currentUser.displayName} (${currentUser.email})` : 'Switch active user'}
            >
              {currentUser?.initials || 'ER'}
            </button>

            {profileOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                <div className="absolute right-0 top-[42px] w-72 bg-white text-[#1f2937] rounded-md shadow-xl border border-gray-200 p-3 z-50">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                    Active Identity (Preview &amp; My Info)
                  </div>
                  <div className="space-y-1 max-h-60 overflow-y-auto">
                    {users.map((u) => (
                      <button
                        key={u.id}
                        onClick={() => {
                          onChangeActiveUser(u.email);
                          setProfileOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded text-xs flex items-center gap-2.5 cursor-pointer ${
                          u.email.toLowerCase() === activeUserEmail.toLowerCase()
                            ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold'
                            : 'hover:bg-gray-100'
                        }`}
                      >
                        <img
                          src={u.photoUrl}
                          alt={u.displayName}
                          className="w-7 h-7 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="truncate">{u.displayName}</div>
                          <div className="text-[11px] text-gray-500 truncate">{u.title}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-gray-100 mt-2 pt-2 flex justify-between text-xs">
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        onSelectApp('user-info');
                      }}
                      className="text-[#2563eb] hover:underline font-medium cursor-pointer"
                    >
                      Open My user info
                    </button>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        onSelectApp('admin');
                      }}
                      className="text-gray-600 hover:underline cursor-pointer"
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
              <div className="absolute right-12 top-[48px] w-80 bg-white text-[#1f2937] rounded-md shadow-xl border border-gray-200 p-4 z-50 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#111827]">What&apos;s New in ZedTwo</div>
                  <button
                    onClick={() => setWhatsNewOpen(false)}
                    aria-label="Close What's new"
                    className="p-0.5 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-2 rounded bg-blue-50 border border-blue-100">
                  <div className="font-semibold text-blue-900">1-Click Rich Copy &amp; SMTP Delivery</div>
                  <div className="text-blue-800 mt-0.5">
                    Copy formatted signatures directly into your mail client, or send via SMTP.
                  </div>
                </div>
                <div className="p-2 rounded bg-gray-100 border border-gray-200">
                  <div className="font-semibold text-gray-900">Live CSAT Surveys &amp; Insights</div>
                  <div className="text-gray-700 mt-0.5">
                    Every survey link in rendered signatures logs ratings and comments directly to ZedTwo Insights.
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-800">QR Code vCards &amp; Conditional Blocks</div>
                  <div className="text-slate-600 mt-0.5">
                    Insert dynamic scannable vCard QR codes and multi-condition placeholders.
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Layout: Collapsible Left Sidebar + White Content Area */}
      <div className="flex flex-1 min-h-0">
        <aside
          className={`${
            sidebarCollapsed ? 'w-[54px]' : 'w-[216px]'
          } bg-[#f3f4f6] border-r border-[#e2e5ea] flex flex-col justify-between relative transition-all duration-150 shrink-0`}
        >
          {/* Left Sidebar (Grey theme, clean ZedTwo footer without ISO or Microsoft badges) */}
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-5 h-9 bg-white border border-gray-300 rounded-r-full flex items-center justify-center text-gray-500 hover:text-[#2563eb] shadow-xs absolute -right-5 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>

          <nav className="py-2">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (activeApp === 'admin' && item.id === 'signatures-link') {
                      onSelectApp('signatures');
                      return;
                    }
                    onSelectNav(item.id);
                  }}
                  title={item.label}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-[13.5px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold border-r-2 border-[#2563eb]'
                      : 'text-[#374151] hover:bg-gray-200/70 font-medium'
                  }`}
                >
                  <span className={isActive ? 'text-[#2563eb]' : 'text-gray-500'}>{item.icon}</span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="px-4 py-4 border-t border-gray-200 text-[11px] text-gray-500 space-y-1">
              <div className="font-semibold text-gray-800">ZedTwo Signatures</div>
              <div className="text-gray-500">Cloud &amp; Client Studio</div>
            </div>
          )}
        </aside>

        <main className="flex-1 bg-white min-w-0 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
};
