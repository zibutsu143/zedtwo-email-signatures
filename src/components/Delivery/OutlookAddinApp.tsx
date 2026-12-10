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
  const latestVersion = '1.0.4.0';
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
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111827]">Mail Client Web Add-in Portal</h2>
          <p className="text-xs text-gray-500">
            Deploy client-side signatures directly inside desktop, webmail, and mobile compose clients as users type.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href="/outlook-addin/manifest.xml"
            download="zedtwo-mail-addin-manifest.xml"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded"
          >
            <Download className="w-4 h-4" /> Download Manifest v{latestVersion} (.xml)
          </a>
          <a
            href="/outlook-addin/taskpane"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 text-xs font-semibold rounded"
          >
            <ExternalLink className="w-4 h-4" /> Launch Add-in Taskpane
          </a>
        </div>
      </div>

      {needsManifestUpdate && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">
              Microsoft 365 Integrated Apps is still running manifest v{deployedVersion} (Outlook on iOS requires v{latestVersion})
            </div>
            <p className="text-amber-900">
              Outlook on Web and macOS already run with the existing manifest, whereas Outlook for iOS ignores add-ins deployed before{' '}
              <code>&lt;MobileFormFactor&gt;</code> and the <code>Mailbox 1.5</code> baseline were added. Download{' '}
              <b>Manifest v{latestVersion}</b> above and upload it under{' '}
              <b>Microsoft 365 Admin Center &rarr; Settings &rarr; Integrated apps &rarr; ZedTwo Signatures Add-in &rarr; Update add-in</b>{' '}
              (or run the Tenant PS1 script), then force-close and reopen Outlook on iOS.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-2">
          <Laptop className="w-5 h-5 text-[#2563eb]" />
          <div className="font-bold text-sm">Supported Mail Clients</div>
          <p className="text-xs text-gray-600">
            Desktop mail apps (Windows &amp; macOS), Webmail clients, and iOS &amp; Android mobile apps.
          </p>
        </div>
        <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-2">
          <ShieldCheck className="w-5 h-5 text-[#2563eb]" />
          <div className="font-bold text-sm">Current Policy Status</div>
          <ul className="text-xs text-gray-600 space-y-1">
            <li>Mode: <b>{tenant?.signatureMode.toUpperCase() || 'COMBO'}</b></li>
            <li>Mobile Add-in: <b>{tenant?.outlookAddin.mobileEnabled ? 'Enabled' : 'Disabled'}</b></li>
            <li>Disable Native Sigs: <b>{tenant?.outlookAddin.disableNativeSignatures ? 'Yes' : 'No'}</b></li>
            {deployedVersion && (
              <li>M365 Manifest: <b>v{deployedVersion}</b> {needsManifestUpdate ? `(update to v${latestVersion} for iOS)` : '(Latest)'}</li>
            )}
            {tenant?.m365Provisioning?.lastAddinPlatform && (
              <li>Last Verified Client: <b>{tenant.m365Provisioning.lastAddinPlatform}</b></li>
            )}
          </ul>
          <button
            onClick={onGoToAdminSettings}
            className="text-xs text-[#2563eb] font-semibold hover:underline cursor-pointer pt-1"
          >
            Configure Add-in settings &rarr;
          </button>
        </div>
        <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-2">
          <MonitorSmartphone className="w-5 h-5 text-[#2563eb]" />
          <div className="font-bold text-sm">Auto-Insert Setup &amp; Deployment (v{latestVersion})</div>
          <ol className="text-xs text-gray-600 list-decimal pl-4 space-y-1">
            <li>Download <code>zedtwo-mail-addin-manifest.xml</code> (supports Desktop, Web &amp; iOS/Android <code>MobileFormFactor</code> with <code>OnNewMessageCompose</code>).</li>
            <li>In Microsoft 365 Admin Center &rarr; <b>Settings &rarr; Integrated apps</b> (or Outlook Add-ins sideload for web), upload or update the app manifest to v{latestVersion}.</li>
            <li>Ensure at least one <b>Client (add-in)</b> rule is published and tenant Signature Mode is <b>Combo</b> or <b>Client</b>.</li>
          </ol>
        </div>
      </div>

      {/* Live embedded preview of the Add-in Taskpane */}
      <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
        <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 text-xs font-bold text-gray-800">
          Live Taskpane Preview (/outlook-addin/taskpane)
        </div>
        <iframe
          title="Mail Client Add-in Taskpane Preview"
          src="/outlook-addin/taskpane?preview=1"
          className="w-full h-[460px] border-0"
        />
      </div>

      {/* Live Add-in Activation Diagnostics (helps verify Web / Mac / iOS calls) */}
      <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
        <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
            <Activity className="w-4 h-4 text-[#2563eb]" />
            Live Client Runtime &amp; LaunchEvent Trace Log
          </div>
          <button
            onClick={loadTelemetry}
            disabled={loadingTrace}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-gray-300 bg-white hover:bg-gray-50 rounded text-[11px] font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loadingTrace ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
        {telemetry.length === 0 ? (
          <div className="p-4 text-xs text-gray-500">
            No runtime trace events captured yet. Open a new compose email in Outlook Web, macOS, or iOS to observe live runtime calls.
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 text-xs">
            {telemetry.slice(0, 20).map((ev) => (
              <div key={ev.id} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#1d4ed8]">{ev.stage}</span>
                    {ev.platform && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#1d4ed8] text-[10px] font-semibold">
                        {ev.platform}
                      </span>
                    )}
                    <span className="text-gray-700">{ev.detail}</span>
                  </div>
                  {ev.userAgent && (
                    <div className="text-[10px] text-gray-400 truncate max-w-2xl">{ev.userAgent}</div>
                  )}
                </div>
                <span className="text-[11px] text-gray-400">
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
