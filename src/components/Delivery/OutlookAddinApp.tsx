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
    <div className="p-6 max-w-5xl space-y-6 text-[#FFFFFB]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">Mail Client Web Add-in Portal</h2>
          <p className="text-xs text-[#98AEB1] mt-0.5">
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
            <ExternalLink className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" /> Launch Add-in Taskpane
          </a>
        </div>
      </div>

      {needsManifestUpdate && (
        <div className="flex items-start gap-3 rounded-xl border border-[#FBBF24]/60 bg-[#232B45] p-4 text-xs text-[#FCD34D]">
          <AlertCircle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-semibold text-[#FFFFFB] tabular-nums">
              Microsoft 365 Integrated Apps is still running manifest v{deployedVersion} (Outlook on iOS requires v{latestVersion})
            </div>
            <p className="text-[#FCD34D] leading-relaxed">
              Outlook on Web and macOS already run with the existing manifest, whereas Outlook for iOS ignores add-ins deployed before{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#141742] border border-[#FBBF24]/50 font-mono text-[#FFFFFB]">&lt;MobileFormFactor&gt;</code> and the{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#141742] border border-[#FBBF24]/50 font-mono text-[#FFFFFB]">Mailbox 1.5</code> baseline were added. Download{' '}
              <b className="text-[#FFFFFB]">Manifest v{latestVersion}</b> above and upload it under{' '}
              <b className="text-[#FFFFFB]">Microsoft 365 Admin Center &rarr; Settings &rarr; Integrated apps &rarr; ZedTwo Signatures Add-in &rarr; Update add-in</b>{' '}
              (or run the Tenant PS1 script), then force-close and reopen Outlook on iOS.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="zt-card p-5 space-y-2.5">
          <Laptop className="w-5 h-5 text-[#5EC4D4]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#FFFFFB]">Supported Mail Clients</div>
          <p className="text-xs text-[#98AEB1] leading-relaxed">
            Desktop mail apps (Windows &amp; macOS), Webmail clients, and iOS &amp; Android mobile apps.
          </p>
        </div>
        <div className="zt-card p-5 space-y-2.5">
          <ShieldCheck className="w-5 h-5 text-[#5EC4D4]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#FFFFFB]">Current Policy Status</div>
          <ul className="text-xs text-[#98AEB1] space-y-1.5">
            <li>
              Mode: <b className="text-[#FFFFFB]">{tenant?.signatureMode.toUpperCase() || 'COMBO'}</b>
            </li>
            <li>
              Mobile Add-in: <b className="text-[#FFFFFB]">{tenant?.outlookAddin.mobileEnabled ? 'Enabled' : 'Disabled'}</b>
            </li>
            <li>
              Disable Native Sigs: <b className="text-[#FFFFFB]">{tenant?.outlookAddin.disableNativeSignatures ? 'Yes' : 'No'}</b>
            </li>
            {deployedVersion && (
              <li className="tabular-nums">
                M365 Manifest: <b className="text-[#FFFFFB]">v{deployedVersion}</b>{' '}
                {needsManifestUpdate ? (
                  <span className="text-[#FCD34D]">(update to v{latestVersion} for iOS)</span>
                ) : (
                  <span className="text-[#34D399]">(Latest)</span>
                )}
              </li>
            )}
            {tenant?.m365Provisioning?.lastAddinPlatform && (
              <li>
                Last Verified Client: <b className="text-[#FFFFFB]">{tenant.m365Provisioning.lastAddinPlatform}</b>
              </li>
            )}
          </ul>
          <button
            onClick={onGoToAdminSettings}
            className="text-xs text-[#5EC4D4] font-semibold hover:text-[#FFFFFB] hover:underline cursor-pointer pt-1"
          >
            Configure Add-in settings &rarr;
          </button>
        </div>
        <div className="zt-card p-5 space-y-2.5">
          <MonitorSmartphone className="w-5 h-5 text-[#5EC4D4]" aria-hidden="true" />
          <div className="font-semibold text-sm text-[#FFFFFB] tabular-nums">Auto-Insert Setup &amp; Deployment (v{latestVersion})</div>
          <ol className="text-xs text-[#98AEB1] list-decimal pl-4 space-y-1.5 leading-relaxed">
            <li>
              Download <code className="px-1 py-0.5 rounded bg-[#141742] border border-[#3D4F69] font-mono text-[#E6ECEE]">zedtwo-mail-addin-manifest.xml</code> (supports Desktop, Web &amp; iOS/Android <code className="font-mono text-[#E6ECEE]">MobileFormFactor</code> with <code className="font-mono text-[#E6ECEE]">OnNewMessageCompose</code>).
            </li>
            <li>
              In Microsoft 365 Admin Center &rarr; <b className="text-[#E6ECEE]">Settings &rarr; Integrated apps</b> (or Outlook Add-ins sideload for web), upload or update the app manifest to v{latestVersion}.
            </li>
            <li>
              Ensure at least one <b className="text-[#E6ECEE]">Client (add-in)</b> rule is published and tenant Signature Mode is <b className="text-[#E6ECEE]">Combo</b> or <b className="text-[#E6ECEE]">Client</b>.
            </li>
          </ol>
        </div>
      </div>

      {/* Live embedded preview of the Add-in Taskpane */}
      <div className="zt-card overflow-hidden">
        <div className="px-4 py-2.5 bg-[#12143D] border-b border-[#3D4F69] text-xs font-semibold text-[#E6ECEE]">
          Live Taskpane Preview (/outlook-addin/taskpane)
        </div>
        <iframe
          title="Mail Client Add-in Taskpane Preview"
          src="/outlook-addin/taskpane?preview=1"
          className="w-full h-[460px] border-0 bg-[#17184B]"
        />
      </div>

      {/* Live Add-in Activation Diagnostics (helps verify Web / Mac / iOS calls) */}
      <div className="zt-card overflow-hidden">
        <div className="px-4 py-2.5 bg-[#12143D] border-b border-[#3D4F69] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E6ECEE]">
            <Activity className="w-4 h-4 text-[#5EC4D4]" aria-hidden="true" />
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
          <div className="p-5 text-xs text-[#98AEB1]">
            No runtime trace events captured yet. Open a new compose email in Outlook Web, macOS, or iOS to observe live runtime calls.
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-[#3D4F69] text-xs">
            {telemetry.slice(0, 20).map((ev) => (
              <div key={ev.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#36455E]/60 transition-colors">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-[#5EC4D4]">{ev.stage}</span>
                    {ev.platform && (
                      <span className="px-1.5 py-0.5 rounded bg-[#232B45] border border-[#33A6B8]/60 text-[#5EC4D4] text-[10px] font-semibold whitespace-nowrap">
                        {ev.platform}
                      </span>
                    )}
                    <span className="text-[#E6ECEE]">{ev.detail}</span>
                  </div>
                  {ev.userAgent && (
                    <div className="text-[10px] text-[#98AEB1] truncate max-w-2xl font-mono">{ev.userAgent}</div>
                  )}
                </div>
                <span className="text-[11px] text-[#98AEB1] tabular-nums shrink-0">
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
