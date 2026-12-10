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
      <div className="min-h-screen bg-[#17184B] text-[#FFFFFB] flex items-center justify-center text-sm">
        <div className="flex items-center gap-3 rounded-xl border border-[#80989B]/60 bg-[#2B374B] px-5 py-3.5 shadow-2xl">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2792C3] to-[#33A6B8] flex items-center justify-center font-extrabold text-[#17184B] text-xs animate-pulse shadow">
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
      <div className="min-h-screen bg-[#17184B] text-[#FFFFFB] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#F87171]/60 bg-[#2B374B] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#F87171]/20 border border-[#F87171]/50 flex items-center justify-center text-[#FCA5A5] font-bold text-lg">
              !
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[#FFFFFB]">Organization Suspended</h1>
              <p className="text-xs text-[#98AEB1]">
                {sessionState.tenant?.name || 'Your ZedTwo organization'}
              </p>
            </div>
          </div>
          <p className="text-sm text-[#E6ECEE] leading-relaxed">
            {sessionState.blockedReason ||
              'Access to this organization has been suspended by a platform administrator.'}
          </p>
          <div className="rounded-lg bg-[#232B45] border border-[#3D4F69] px-3.5 py-2.5 text-xs text-[#98AEB1]">
            Signed in as <span className="text-[#FFFFFB] font-medium">{sessionState.user.email}</span>.
            Contact your ZedTwo platform administrator to resolve billing or re-enable access.
          </div>
          <button
            type="button"
            onClick={() => {
              void api.logout().finally(() => {
                window.location.reload();
              });
            }}
            className="w-full rounded-lg bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] text-sm font-bold py-2.5 transition cursor-pointer"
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
    <div className="min-h-screen flex flex-col bg-[#17184B]">
      {/* Global Microsoft 365 SSO Session Strip */}
      <div className="bg-[#12143D] border-b border-[#3D4F69] text-[#E6ECEE] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-40">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[#34D399] font-medium whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            M365 SSO: <strong className="text-[#FFFFFB] font-semibold">{sessionState.user.email}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#232B45] border border-[#80989B]/60 text-[10px] font-semibold text-[#5EC4D4] whitespace-nowrap">
            {sessionState.user.role}
          </span>
          {lic && (
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums whitespace-nowrap ${
                lic.overLimit
                  ? 'bg-[#F87171]/15 border-[#F87171]/60 text-[#FCA5A5]'
                  : lic.atLimit
                  ? 'bg-[#FBBF24]/15 border-[#FBBF24]/60 text-[#FCD34D]'
                  : 'bg-[#232B45] border-[#3D4F69] text-[#E6ECEE]'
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] font-bold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Signatures Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCrossAppWindow('admin')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#232B45] hover:bg-[#36455E] hover:border-[#33A6B8] border border-[#80989B]/70 text-[#FFFFFB] font-semibold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Admin Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#98AEB1] hover:text-[#FFFFFB] hover:bg-[#232B45] cursor-pointer transition-colors whitespace-nowrap"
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
              ? 'bg-[#2B374B] border-[#F87171]/60 text-[#FCA5A5]'
              : 'bg-[#2B374B] border-[#FBBF24]/60 text-[#FCD34D]'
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
