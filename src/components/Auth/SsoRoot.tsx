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
      <div className="min-h-screen bg-[#F8FBF8] text-[#0B0B0D] flex items-center justify-center text-sm">
        <div className="flex items-center gap-3 rounded-xl border border-[#53727D]/60 bg-[#EBF3F5] px-5 py-3.5 shadow-lg">
          <div className="w-8 h-8 rounded-lg bg-[#192F60] border border-[#38A1DB] flex items-center justify-center font-extrabold text-[#F8FBF8] text-xs animate-pulse shadow">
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
      <div className="min-h-screen bg-[#F8FBF8] text-[#0B0B0D] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#B91C1C]/50 bg-[#EBF3F5] p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#FEE2E2] border border-[#B91C1C]/50 flex items-center justify-center text-[#991B1B] font-bold text-lg">
              !
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[#0B0B0D]">Organization Suspended</h1>
              <p className="text-xs text-[#53727D]">
                {sessionState.tenant?.name || 'Your ZedTwo organization'}
              </p>
            </div>
          </div>
          <p className="text-sm text-[#1E293B] leading-relaxed">
            {sessionState.blockedReason ||
              'Access to this organization has been suspended by a platform administrator.'}
          </p>
          <div className="rounded-lg bg-[#F8FBF8] border border-[#C2D5DC] px-3.5 py-2.5 text-xs text-[#53727D]">
            Signed in as <span className="text-[#0B0B0D] font-medium">{sessionState.user.email}</span>.
            Contact your ZedTwo platform administrator to resolve billing or re-enable access.
          </div>
          <button
            type="button"
            onClick={() => {
              void api.logout().finally(() => {
                window.location.reload();
              });
            }}
            className="w-full rounded-lg bg-[#192F60] hover:bg-[#234182] text-[#F8FBF8] text-sm font-bold py-2.5 transition cursor-pointer"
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
    <div className="min-h-screen flex flex-col bg-[#F8FBF8]">
      {/* Global Microsoft 365 SSO Session Strip */}
      <div className="bg-[#EBF3F5] border-b border-[#C2D5DC] text-[#1E293B] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-40">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[#166534] font-medium whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            M365 SSO: <strong className="text-[#0B0B0D] font-semibold">{sessionState.user.email}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#F8FBF8] border border-[#53727D]/60 text-[10px] font-semibold text-[#192F60] whitespace-nowrap">
            {sessionState.user.role}
          </span>
          {lic && (
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums whitespace-nowrap ${
                lic.overLimit
                  ? 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]'
                  : lic.atLimit
                  ? 'bg-[#FEF3C7] border-[#B45309]/40 text-[#92400E]'
                  : 'bg-[#F8FBF8] border-[#C2D5DC] text-[#0B0B0D]'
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#192F60] hover:bg-[#234182] text-[#F8FBF8] font-bold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Signatures Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCrossAppWindow('admin')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFFFFF] hover:bg-[#DCE8EC] hover:border-[#192F60] border border-[#53727D]/70 text-[#192F60] font-semibold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
            >
              Open Admin Window <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#53727D] hover:text-[#0B0B0D] hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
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
              ? 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]'
              : 'bg-[#FEF3C7] border-[#B45309]/40 text-[#92400E]'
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

      <div className="flex-1 min-h-0 flex flex-col">
        <App />
      </div>
    </div>
  );
};
