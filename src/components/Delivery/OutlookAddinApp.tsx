import React from 'react';
import { Download, ExternalLink, Laptop, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import type { Tenant } from '../../types/models.ts';

interface OutlookAddinAppProps {
  tenant: Tenant | null;
  onGoToAdminSettings: () => void;
}

export const OutlookAddinApp: React.FC<OutlookAddinAppProps> = ({
  tenant,
  onGoToAdminSettings,
}) => {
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
            <Download className="w-4 h-4" /> Download Manifest (.xml)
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
          <div className="font-bold text-sm">Auto-Insert Setup &amp; Deployment (v1.0.2.0)</div>
          <ol className="text-xs text-gray-600 list-decimal pl-4 space-y-1">
            <li>Download <code>zedtwo-mail-addin-manifest.xml</code> (supports Desktop, Web &amp; iOS/Android <code>MobileFormFactor</code> with <code>OnNewMessageCompose</code>).</li>
            <li>In Microsoft 365 Admin Center &rarr; <b>Settings &rarr; Integrated apps</b> (or Outlook Add-ins sideload for web), upload or update the app manifest.</li>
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
    </div>
  );
};
