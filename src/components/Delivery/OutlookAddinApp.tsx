import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, Download, ExternalLink, Laptop, MonitorSmartphone, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../../api/client.ts';
import type { AddinTelemetryEvent, Tenant } from '../../types/models.ts';

interface OutlookAddinAppProps {
  tenant: Tenant | null;
  onGoToAdminSettings: () => void;
}

export const OutlookAddinApp: React.FC<OutlookAddinAppProps> = ({
  tenant,
  onGoToAdminSettings,
}) => {
  const latestVersion = '1.0.5.0';
  const deployedVersion = tenant?.m365Provisioning?.deployedVersion;
  const needsManifestUpdate = Boolean(deployedVersion && deployedVersion !== latestVersion);
  const [telemetry, setTelemetry] = useState<AddinTelemetryEvent[]>([]);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const loadTelemetry = async () => {
    setLoadingTrace(true);
    try {
      const res = await api.listAddinTelemetry();
      setTelemetry(res.events);
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingTrace(false);
    }
  };

  useEffect(() => {
    void loadTelemetry();
  }, []);

  return (
    <div className="p-6 max-w-5xl space-y-6 text-[#f8fafc]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#f8fafc] tracking-tight">Mail Client Web Add-in Portal</h2>
          <p className="text-xs text-[#94a3b8] mt-0.5">
            Deploy client-side signatures directly inside desktop, webmail, and mobile compose clients as users type.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/outlook-addin/manifest.xml"
            download="zedtwo-mail-addin-manifest.xml"
            className="zt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs tabular-nums"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> Download Manifest v{latestVersion} (.xml)
          </a>
          <a
            href="/outlook-addin/taskpane"
            target="_blank"
            rel="noreferrer"
            className="zt-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <ExternalLink className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" /> Launch Add-in Taskpane
          </a>
        </div>
      </div>

      {needsManifestUpdate && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-semibold text-amber-100 tabular-nums">
              Microsoft 365 Integrated Apps is still running manifest v{deployedVersion} (Outlook on iOS requires v{latestVersion})
            </div>
            <p className="text-amber-200/90 leading-relaxed">
              Outlook on Web and macOS already run with the existing manifest, whereas Outlook for iOS ignores add-ins deployed before{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#080b11] border border-amber-500/30 font-mono text-amber-100">&lt;MobileFormFactor&gt;</code> and the{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#080b11] border border-amber-500/30 font-mono text-amber-100">Mailbox 1.5</code> baseline were added. Download{' '}
              <b className="text-amber-50">Manifest v{latestVersion}</b> above and upload it under{' '}
              <b className="text-amber-50">Microsoft 365 Admin Center &rarr; Settings &rarr; Integrated apps &rarr; ZedTwo Signatures Add-in &rarr; Update add-in</b>{' '}
              (or run the Tenant PS1 script), then force-close and reopen Outlook on iOS.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="zt-card p-5 space-y-2.5">
          <Laptop className="w-5 h-5 text-[#60a5fa]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#f8fafc]">Supported Mail Clients</div>
          <p className="text-xs text-[#94a3b8] leading-relaxed">
            Desktop mail apps (Windows &amp; macOS), Webmail clients, and iOS &amp; Android mobile apps.
          </p>
        </div>
        <div className="zt-card p-5 space-y-2.5">
          <ShieldCheck className="w-5 h-5 text-[#60a5fa]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#f8fafc]">Current Policy Status</div>
          <ul className="text-xs text-[#94a3b8] space-y-1.5">
            <li>
              Mode: <b className="text-[#f8fafc]">{tenant?.signatureMode.toUpperCase() || 'COMBO'}</b>
            </li>
            <li>
              Mobile Add-in: <b className="text-[#f8fafc]">{tenant?.outlookAddin.mobileEnabled ? 'Enabled' : 'Disabled'}</b>
            </li>
            <li>
              Disable Native Sigs: <b className="text-[#f8fafc]">{tenant?.outlookAddin.disableNativeSignatures ? 'Yes' : 'No'}</b>
            </li>
            {deployedVersion && (
              <li className="tabular-nums">
                M365 Manifest: <b className="text-[#f8fafc]">v{deployedVersion}</b>{' '}
                {needsManifestUpdate ? (
                  <span className="text-amber-300">(update to v{latestVersion} for iOS)</span>
                ) : (
                  <span className="text-emerald-400">(Latest)</span>
                )}
              </li>
            )}
            {tenant?.m365Provisioning?.lastAddinPlatform && (
              <li>
                Last Verified Client: <b className="text-[#f8fafc]">{tenant.m365Provisioning.lastAddinPlatform}</b>
              </li>
            )}
          </ul>
          <button
            onClick={onGoToAdminSettings}
            className="text-xs text-[#60a5fa] font-semibold hover:text-[#93c5fd] hover:underline cursor-pointer pt-1"
          >
            Configure Add-in settings &rarr;
          </button>
        </div>
        <div className="zt-card p-5 space-y-2.5">
          <MonitorSmartphone className="w-5 h-5 text-[#60a5fa]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#f8fafc] tabular-nums">Auto-Insert Setup &amp; Deployment (v{latestVersion})</div>
          <ol className="text-xs text-[#94a3b8] list-decimal pl-4 space-y-1.5 leading-relaxed">
            <li>
              Download <code className="px-1 py-0.5 rounded bg-[#080b11] border border-[#232d3f] font-mono text-[#e2e8f0]">zedtwo-mail-addin-manifest.xml</code> (supports Desktop, Web &amp; iOS/Android <code className="font-mono text-[#e2e8f0]">MobileFormFactor</code> with <code className="font-mono text-[#e2e8f0]">OnNewMessageCompose</code>).
            </li>
            <li>
              In Microsoft 365 Admin Center &rarr; <b className="text-[#cbd5e1]">Settings &rarr; Integrated apps</b> (or Outlook Add-ins sideload for web), upload or update the app manifest to v{latestVersion}.
            </li>
            <li>
              Ensure at least one <b className="text-[#cbd5e1]">Client (add-in)</b> rule is published and tenant Signature Mode is <b className="text-[#cbd5e1]">Combo</b> or <b className="text-[#cbd5e1]">Client</b>.
            </li>
          </ol>
        </div>
      </div>

      {/* Live embedded preview of the Add-in Taskpane */}
      <div className="zt-card overflow-hidden">
        <div className="px-4 py-2.5 bg-[#0d121b] border-b border-[#232d3f] text-xs font-semibold text-[#cbd5e1]">
          Live Taskpane Preview (/outlook-addin/taskpane)
        </div>
        <iframe
          title="Mail Client Add-in Taskpane Preview"
          src="/outlook-addin/taskpane?preview=1"
          className="w-full h-[460px] border-0 bg-[#080b11]"
        />
      </div>

      {/* Live Add-in Activation Diagnostics (helps verify Web / Mac / iOS calls) */}
      <div className="zt-card overflow-hidden">
        <div className="px-4 py-2.5 bg-[#0d121b] border-b border-[#232d3f] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cbd5e1]">
            <Activity className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
            Live Client Runtime &amp; LaunchEvent Trace Log
          </div>
          <button
            onClick={loadTelemetry}
            disabled={loadingTrace}
            className="zt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
          >
            <RefreshCw className={`w-3 h-3 ${loadingTrace ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
        {telemetry.length === 0 ? (
          <div className="p-5 text-xs text-[#94a3b8]">
            No runtime trace events captured yet. Open a new compose email in Outlook Web, macOS, or iOS to observe live runtime calls.
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-[#232d3f] text-xs">
            {telemetry.slice(0, 20).map((ev) => (
              <div key={ev.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#192233]/60 transition-colors">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-[#60a5fa]">{ev.stage}</span>
                    {ev.platform && (
                      <span className="px-1.5 py-0.5 rounded bg-[#2563eb]/15 border border-[#3b82f6]/30 text-[#93c5fd] text-[10px] font-semibold whitespace-nowrap">
                        {ev.platform}
                      </span>
                    )}
                    <span className="text-[#cbd5e1]">{ev.detail}</span>
                  </div>
                  {ev.userAgent && (
                    <div className="text-[10px] text-[#64748b] truncate max-w-2xl font-mono">{ev.userAgent}</div>
                  )}
                </div>
                <span className="text-[11px] text-[#94a3b8] tabular-nums shrink-0">
                  {new Date(ev.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
