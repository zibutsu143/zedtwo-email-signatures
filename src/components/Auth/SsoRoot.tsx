import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import { resolveAppFromHost } from '../../../server/services/appUrls.ts';
import type { AppId, AuthSessionState } from '../../types/models.ts';
import { M365SsoAuthGate } from './M365SsoAuthGate.tsx';
import { App } from '../../App.tsx';

export const SsoRoot: React.FC = () => {
  const [sessionState, setSessionState] = useState<AuthSessionState | null>(null);
  const [checking, setChecking] = useState(true);

  const loadSession = useCallback(async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ssoTicket = params.get('sso_ticket');
      if (ssoTicket) {
        try {
          await api.exchangeSsoTicket(ssoTicket);
          params.delete('sso_ticket');
          const nextSearch = params.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
          );
        } catch {
          // Invalid or expired ticket; session fetch below shows SSO gate
        }
      }
      const res = await api.getSession();
      setSessionState(res);
    } catch {
      setSessionState({
        authenticated: false,
        ssoRequired: true,
        msConfigured: false,
        user: null,
        tenant: null,
        licenseSummary: null,
        appUrls: {
          admin: window.location.origin,
          signatures: window.location.origin,
          hub: window.location.origin,
          authBroker: window.location.origin,
        },
        currentApp: resolveAppFromHost(
          window.location.hostname,
          null,
          new URLSearchParams(window.location.search).get('app')
        ),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
    const onUnauth = () => {
      setSessionState((prev) =>
        prev ? { ...prev, authenticated: false, user: null, tenant: null, licenseSummary: null } : null
      );
    };
    const onRefresh = () => {
      void loadSession();
    };
    window.addEventListener('zedtwo:unauthenticated', onUnauth);
    window.addEventListener('zedtwo:session-refresh', onRefresh);
    return () => {
      window.removeEventListener('zedtwo:unauthenticated', onUnauth);
      window.removeEventListener('zedtwo:session-refresh', onRefresh);
    };
  }, [loadSession]);

  if (checking || !sessionState) {
    return (
      <div className="min-h-screen bg-[#080b11] text-slate-200 flex items-center justify-center text-sm">
        <div className="flex items-center gap-3 rounded-xl border border-[#232d3f] bg-[#131a26] px-5 py-3.5 shadow-2xl">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center font-extrabold text-white text-xs animate-pulse shadow">
            Z2
          </div>
          <span className="font-medium tracking-tight">Verifying Microsoft 365 SSO session...</span>
        </div>
      </div>
    );
  }

  if (!sessionState.authenticated || !sessionState.user) {
    const clientApp = resolveAppFromHost(
      window.location.hostname,
      sessionState.currentApp,
      new URLSearchParams(window.location.search).get('app')
    );
    return (
      <M365SsoAuthGate
        currentApp={clientApp}
        appUrls={sessionState.appUrls}
        msConfigured={sessionState.msConfigured}
      />
    );
  }

  if (sessionState.tenantBlocked) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-rose-500/40 bg-[#121722] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 font-bold text-lg">
              !
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white">Organization Suspended</h1>
              <p className="text-xs text-slate-400">
                {sessionState.tenant?.name || 'Your ZedTwo organization'}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            {sessionState.blockedReason ||
              'Access to this organization has been suspended by a platform administrator.'}
          </p>
          <div className="rounded-lg bg-[#0b0e14] border border-slate-800 px-3.5 py-2.5 text-xs text-slate-400">
            Signed in as <span className="text-slate-200 font-medium">{sessionState.user.email}</span>.
            Contact your ZedTwo platform administrator to resolve billing or re-enable access.
          </div>
          <button
            type="button"
            onClick={() => {
              void api.logout().finally(() => {
                window.location.reload();
              });
            }}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium py-2.5 transition"
          >
            Sign out of {sessionState.user.email}
          </button>
        </div>
      </div>
    );
  }

  const lic = sessionState.licenseSummary;
  const activeHostApp = resolveAppFromHost(
    window.location.hostname,
    sessionState.currentApp,
    new URLSearchParams(window.location.search).get('app')
  );
  const openCrossAppWindow = (targetApp: AppId, nav?: string) => {
    const params = new URLSearchParams({ targetApp });
    if (nav) params.set('nav', nav);
    window.open(`/api/auth/sso/open?${params.toString()}`, '_blank');
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    await loadSession();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11]">
      {/* Global Microsoft 365 SSO Session Strip */}
      <div className="bg-[#080b11] border-b border-[#232d3f] text-slate-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-40">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            M365 SSO: <strong className="text-white font-semibold">{sessionState.user.email}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#131a26] border border-[#313f59] text-[10px] font-semibold text-blue-300 whitespace-nowrap">
            {sessionState.user.role}
          </span>
          {lic && (
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums whitespace-nowrap ${
                lic.overLimit
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                  : lic.atLimit
                  ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                  : 'bg-[#131a26] border-[#232d3f] text-slate-300'
              }`}
            >
              {lic.planName}: {lic.licensesUsed}/{lic.licensesTotal} seats ({lic.subscriptionStatus})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          {activeHostApp === 'admin' ? (
            <button
              type="button"
              onClick={() => openCrossAppWindow('signatures')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Signatures Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCrossAppWindow('admin')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#131a26] hover:bg-[#192233] hover:border-blue-500/50 border border-[#313f59] text-slate-200 font-semibold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Admin Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-400 hover:text-white hover:bg-[#131a26] cursor-pointer transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>

      {/* License Limit / Expiration Banner */}
      {lic?.warningMessage && (
        <div
          role="status"
          className={`px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3 border-b ${
            lic.overLimit || lic.subscriptionStatus === 'Expired'
              ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
              : 'bg-amber-950/45 border-amber-500/35 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 font-medium min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lic.warningMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (activeHostApp === 'admin') {
                window.dispatchEvent(new CustomEvent('zedtwo:navigate-admin-billing'));
              } else {
                openCrossAppWindow('admin', 'billing');
              }
            }}
            className="zt-btn-primary py-1 text-[11px] shrink-0"
          >
            Upgrade Subscription
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0">
        <App />
      </div>
    </div>
  );
};
