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
      <div className="min-h-screen bg-[#0b0e14] text-gray-200 flex items-center justify-center text-sm">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-[#2563eb] flex items-center justify-center font-black text-white text-xs animate-pulse">
            Z2
          </div>
          <span>Verifying Microsoft 365 SSO session...</span>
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
    <div className="min-h-screen flex flex-col">
      {/* Global Microsoft 365 SSO Session Strip */}
      <div className="bg-[#0b0e14] border-b border-gray-800 text-gray-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-40">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            M365 SSO: <strong className="text-white">{sessionState.user.email}</strong>
          </span>
          <span className="px-2 py-0.5 rounded bg-[#181c24] border border-gray-700 text-[10px] font-semibold text-blue-300">
            {sessionState.user.role}
          </span>
          {lic && (
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                lic.overLimit
                  ? 'bg-red-950/70 border-red-700 text-red-200'
                  : lic.atLimit
                  ? 'bg-amber-950/70 border-amber-700 text-amber-200'
                  : 'bg-[#181c24] border-gray-700 text-gray-300'
              }`}
            >
              {lic.planName}: {lic.licensesUsed}/{lic.licensesTotal} seats ({lic.subscriptionStatus})
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {activeHostApp === 'admin' ? (
            <button
              type="button"
              onClick={() => openCrossAppWindow('signatures')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-[11px] cursor-pointer"
            >
              Open Signatures Window <ExternalLink className="w-3 h-3" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCrossAppWindow('admin')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#181c24] hover:border-[#2563eb] border border-gray-700 text-gray-200 font-semibold text-[11px] cursor-pointer"
            >
              Open Admin Window <ExternalLink className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 text-gray-400 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </div>

      {/* License Limit / Expiration Banner (A3 Soft Warning + Upgrade CTA) */}
      {lic?.warningMessage && (
        <div
          className={`px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3 border-b ${
            lic.overLimit || lic.subscriptionStatus === 'Expired'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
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
            className="px-3 py-1 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-[11px] cursor-pointer shrink-0"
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
