import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { api } from '../../api/client.ts';
import { SOCIAL_ICONS } from './socialIconsClient.ts';
import type {
  ConditionalPlaceholder,
  DirectoryUser,
  Survey,
  TrackedLink,
} from '../../types/models.ts';

// 1. Email Preview Modal (steps/621/media_0.png)
export const EmailPreviewModal: React.FC<{
  html: string;
  plainText: string;
  users: DirectoryUser[];
  onClose: () => void;
}> = ({ html, plainText, users, onClose }) => {
  const [senderEmail, setSenderEmail] = useState(users[0]?.email || '');
  const [tab, setTab] = useState<'html' | 'plain'>('html');
  const [renderedHtml, setRenderedHtml] = useState('');
  const [renderedPlain, setRenderedPlain] = useState('');

  const refresh = async () => {
    const res = await api.previewHtml({ html, plainText, userEmail: senderEmail });
    setRenderedHtml(res.html);
    setRenderedPlain(res.plainText);
  };

  useEffect(() => {
    refresh();
  }, [senderEmail, html, plainText]);

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#111827]">Email preview</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-gray-700">Sender:</span>
            <select
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              className="flex-1 px-3 py-1.5 border border-gray-300 rounded text-sm bg-white"
            >
              {users.map((u) => (
                <option key={u.id} value={u.email}>
                  {u.displayName} ({u.email})
                </option>
              ))}
            </select>
            <button
              onClick={refresh}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded text-xs font-semibold hover:bg-gray-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="border border-gray-200 rounded-md flex-1 flex flex-col overflow-hidden">
            <div className="flex border-b border-gray-200 bg-gray-50 text-xs font-semibold">
              <button
                onClick={() => setTab('html')}
                className={`flex-1 py-2.5 cursor-pointer ${
                  tab === 'html'
                    ? 'bg-[#dbeafe] text-[#1d4ed8] border-b-2 border-[#2563eb]'
                    : 'text-gray-600'
                }`}
              >
                HTML
              </button>
              <button
                onClick={() => setTab('plain')}
                className={`flex-1 py-2.5 cursor-pointer ${
                  tab === 'plain'
                    ? 'bg-[#dbeafe] text-[#1d4ed8] border-b-2 border-[#2563eb]'
                    : 'text-gray-600'
                }`}
              >
                Plain text
              </button>
            </div>
            <div className="p-5 bg-white overflow-auto text-sm flex-1">
              {tab === 'html' ? (
                <div className="space-y-4">
                  <div className="text-gray-700 space-y-2 text-[13px]">
                    <p>Hi!</p>
                    <p>
                      This section mimics a new message in an email thread. Your current email signature design is shown below.
                    </p>
                    <p>Best regards,</p>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: renderedHtml }} />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap font-mono text-xs text-gray-800">
                  {`Hi!\n\nThis section mimics a new message in an email thread.\n\nBest regards,\n\n${renderedPlain}`}
                </pre>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-3 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-1.5 text-xs font-bold text-[#2563eb] hover:bg-blue-50 rounded cursor-pointer"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
};

// 2. HTML Source Code Editor Modal (steps/635/media_0.png)
export const HtmlSourceModal: React.FC<{
  html: string;
  onSave: (newHtml: string) => void;
  onClose: () => void;
}> = ({ html, onSave, onClose }) => {
  const [code, setCode] = useState(html);
  const [findTerm, setFindTerm] = useState('');
  const [matchMsg, setMatchMsg] = useState('');

  const handleFind = () => {
    if (!findTerm) return;
    const count = code.toLowerCase().split(findTerm.toLowerCase()).length - 1;
    setMatchMsg(count > 0 ? `${count} match(es)` : 'Not found');
  };

  return (
    <div className="fixed inset-0 bg-black/55 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden">
        <div className="bg-[#0b0e14] text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-semibold">HTML source code editor</span>
          <button onClick={onClose} className="text-gray-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-4 py-2 bg-[#f3f4f6] border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCode((c) => `${c}\n{RT}...{/RT}`)}
              className="px-2.5 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 cursor-pointer"
            >
              + {'{RT}...{/RT}'}
            </button>
            <button
              onClick={() => setCode((c) => `${c}\n{First name} {Last name}`)}
              className="px-2.5 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 cursor-pointer"
            >
              + {'{First name}'}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={findTerm}
              onChange={(e) => setFindTerm(e.target.value)}
              placeholder="Find text..."
              className="px-2.5 py-1 border border-gray-300 rounded bg-white"
            />
            <button
              onClick={handleFind}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" /> Find
            </button>
            {matchMsg && <span className="text-gray-500">{matchMsg}</span>}
          </div>
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          className="flex-1 p-4 font-mono text-xs bg-[#fcfcfd] text-[#1e293b] focus:outline-none resize-none"
        />
        <div className="px-5 py-3 border-t border-gray-200 flex justify-end gap-2 bg-white">
          <button onClick={onClose} className="px-4 py-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            onClick={() => {
              onSave(code);
              onClose();
            }}
            className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
          >
            APPLY HTML
          </button>
        </div>
      </div>
    </div>
  );
};

// 3. Insert Picture Modal (steps/530)
export const InsertPictureModal: React.FC<{
  onInsert: (imgHtml: string) => void;
  onClose: () => void;
}> = ({ onInsert, onClose }) => {
  const [sourceType, setSourceType] = useState<'embedded' | 'online'>('embedded');
  const [dataUri, setDataUri] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('https://');
  const [width, setWidth] = useState(120);
  const [height, setHeight] = useState(80);
  const [alt, setAlt] = useState('Company image');

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setDataUri(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const src = sourceType === 'embedded' ? dataUri : onlineUrl;

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-md p-5 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base">Insert picture</h4>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 text-xs">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              checked={sourceType === 'embedded'}
              onChange={() => setSourceType('embedded')}
            />
            <div>
              <div className="font-semibold">Embedded picture</div>
              <div className="text-gray-500">
                Automatically CID-embedded so recipients never have to click &quot;download pictures&quot;.
              </div>
              {sourceType === 'embedded' && (
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                  className="mt-2 block"
                />
              )}
            </div>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              checked={sourceType === 'online'}
              onChange={() => setSourceType('online')}
            />
            <div className="flex-1">
              <div className="font-semibold">Online picture</div>
              <input
                disabled={sourceType !== 'online'}
                value={onlineUrl}
                onChange={(e) => setOnlineUrl(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 border border-gray-300 rounded disabled:bg-gray-100"
              />
            </div>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Width (px)</label>
            <input
              type="number"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value) || 0)}
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Height (px)</label>
            <input
              type="number"
              value={height}
              onChange={(e) => setHeight(Number(e.target.value) || 0)}
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded"
            />
          </div>
        </div>
        <div className="text-xs">
          <label className="block font-semibold text-gray-600 mb-1">Alternative text</label>
          <input
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-gray-300 rounded"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-1.5 text-xs text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            disabled={!src || src === 'https://'}
            onClick={() => {
              onInsert(
                `<img src="${src}" alt="${alt}" width="${width}" height="${height}" style="width:${width}px;height:${height}px;border:0;display:inline-block;" />`
              );
              onClose();
            }}
            className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded disabled:opacity-40 cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// 4. Insert Link + UTM Tracking Modal (steps/583/media_0.png)
export const InsertLinkModal: React.FC<{
  ruleId?: string;
  onInsert: (linkHtml: string) => void;
  onClose: () => void;
}> = ({ ruleId, onInsert, onClose }) => {
  const [text, setText] = useState('');
  const [url, setUrl] = useState('https://');
  const [tooltip, setTooltip] = useState('');
  const [showTracking, setShowTracking] = useState(false);
  const [tool, setTool] = useState<TrackedLink['trackingProvider']>('google_analytics');
  const [utmCampaign, setUtmCampaign] = useState('');
  const [utmSource, setUtmSource] = useState('email_signature');
  const [utmMedium, setUtmMedium] = useState('email');
  const [utmContent, setUtmContent] = useState('');
  const [utmTerm, setUtmTerm] = useState('');
  const [trackClicksLocally, setTrackClicksLocally] = useState(true);

  const handleInsert = async () => {
    let finalHref = url.trim();
    if (showTracking && trackClicksLocally) {
      const created = await api.createTrackedLink({
        ruleId,
        label: text.trim() || finalHref,
        destinationUrl: finalHref,
        trackingProvider: tool,
        utmCampaign,
        utmSource,
        utmMedium,
        utmContent,
        utmTerm,
      });
      finalHref = `${window.location.origin}/t/${created.link.id}`;
    } else if (showTracking && tool !== 'none') {
      try {
        const u = new URL(/^https?:\/\//i.test(finalHref) ? finalHref : `https://${finalHref}`);
        if (utmCampaign) u.searchParams.set('utm_campaign', utmCampaign);
        if (utmSource) u.searchParams.set('utm_source', utmSource);
        if (utmMedium) u.searchParams.set('utm_medium', utmMedium);
        if (utmContent) u.searchParams.set('utm_content', utmContent);
        if (utmTerm) u.searchParams.set('utm_term', utmTerm);
        finalHref = u.toString();
      } catch {
        // keep raw
      }
    }
    const label = text.trim() || url.trim();
    onInsert(
      `<a href="${finalHref}" target="_blank" title="${tooltip || label}" style="color:#005799;text-decoration:underline;">${label}</a>`
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-lg p-5 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base">Insert link</h4>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2.5 text-xs">
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Display text:</label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Visit our website"
              className="w-full px-3 py-1.5 border border-gray-300 rounded"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">URL address:</label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full px-3 py-1.5 border border-gray-300 rounded"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Tooltip text:</label>
            <input
              value={tooltip}
              onChange={(e) => setTooltip(e.target.value)}
              className="w-full px-3 py-1.5 border border-gray-300 rounded"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowTracking((v) => !v)}
            className="text-[#2563eb] font-semibold hover:underline cursor-pointer"
          >
            {showTracking ? 'Hide email tracking parameters' : 'Add email tracking parameters (UTM)'}
          </button>

          {showTracking && (
            <div className="p-3 rounded bg-gray-50 border border-gray-200 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Tracking tool:</label>
                  <select
                    value={tool}
                    onChange={(e) => setTool(e.target.value as TrackedLink['trackingProvider'])}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  >
                    <option value="google_analytics">Google Analytics</option>
                    <option value="woopra">Woopra</option>
                    <option value="matomo">Matomo (Piwik)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Campaign name:</label>
                  <input
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Campaign source:</label>
                  <input
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Campaign medium:</label>
                  <input
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Campaign content:</label>
                  <input
                    value={utmContent}
                    onChange={(e) => setUtmContent(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Campaign term:</label>
                  <input
                    value={utmTerm}
                    onChange={(e) => setUtmTerm(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={trackClicksLocally}
                  onChange={(e) => setTrackClicksLocally(e.target.checked)}
                />
                Also track click counts in Insights (/t/...)
              </label>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-1.5 text-xs text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            onClick={handleInsert}
            className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// 5. Insert Social Link Modal
export const InsertSocialModal: React.FC<{
  onInsert: (html: string) => void;
  onClose: () => void;
}> = ({ onInsert, onClose }) => {
  const [media, setMedia] = useState<'linkedin' | 'facebook' | 'x' | 'youtube' | 'instagram'>('linkedin');
  const [url, setUrl] = useState('https://www.linkedin.com/company/northwind');
  const [label, setLabel] = useState('LinkedIn');

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-md p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base">Insert social link</h4>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">Media:</label>
          <select
            value={media}
            onChange={(e) => {
              const m = e.target.value as typeof media;
              setMedia(m);
              setLabel(m === 'x' ? 'X' : m.charAt(0).toUpperCase() + m.slice(1));
            }}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          >
            <option value="linkedin">LinkedIn</option>
            <option value="facebook">Facebook</option>
            <option value="x">X (Twitter)</option>
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">URL (supports {'{Placeholder}'}):</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          />
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">Label / Alt text:</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-1.5 text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            onClick={() => {
              onInsert(
                `<a href="${url}" target="_blank" title="${label}" style="display:inline-block;text-decoration:none;margin-right:4px;"><img src="${SOCIAL_ICONS[media]}" alt="${label}" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>`
              );
              onClose();
            }}
            className="px-4 py-1.5 font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// 6. Insert Meeting Link Modal
export const InsertMeetingModal: React.FC<{
  onInsert: (html: string) => void;
  onClose: () => void;
}> = ({ onInsert, onClose }) => {
  const [type, setType] = useState<'calendly' | 'teams' | 'custom'>('calendly');
  const [url, setUrl] = useState('{ZedTwo.CalendlyUrl}');
  const [label, setLabel] = useState('Book a meeting with me');

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-md p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base">Insert meeting link</h4>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">Type:</label>
          <select
            value={type}
            onChange={(e) => {
              const t = e.target.value as typeof type;
              setType(t);
              if (t === 'calendly') {
                setUrl('{ZedTwo.CalendlyUrl}');
                setLabel('Schedule a meeting');
              } else if (t === 'teams') {
                setUrl('https://meet.zedtwo.io/{E-mail}');
                setLabel('Start Video Call');
              }
            }}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          >
            <option value="calendly">Calendly booking page</option>
            <option value="teams">Direct Video Call</option>
            <option value="custom">Custom meeting link</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">Meeting URL:</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          />
        </div>
        <div>
          <label className="block font-semibold text-gray-600 mb-1">Button / Link text:</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full px-3 py-1.5 border border-gray-300 rounded"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-1.5 text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            onClick={() => {
              const bg = type === 'teams' ? '#464EB8' : '#006BFF';
              onInsert(
                `<a href="${url}" target="_blank" style="display:inline-block;background-color:${bg};color:#ffffff;font-family:Arial,sans-serif;font-size:8.5pt;font-weight:bold;padding:6px 12px;border-radius:4px;text-decoration:none;">&#128197; ${label}</a>`
              );
              onClose();
            }}
            className="px-4 py-1.5 font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// 7. Insert One-Click Survey Modal
export const InsertSurveyModal: React.FC<{
  surveys: Survey[];
  onInsert: (html: string) => void;
  onClose: () => void;
}> = ({ surveys, onInsert, onClose }) => {
  const [selectedId, setSelectedId] = useState(surveys[0]?.id || '');
  const selected = surveys.find((s) => s.id === selectedId);

  const buildSurveySnippet = (s: Survey) => {
    const emojis5 = ['😡', '😞', '😐', '🙂', '😄'];
    const emojis4 = ['😞', '🙁', '🙂', '😄'];
    const emojis3 = ['😞', '😐', '😄'];
    const icons =
      s.iconStyle === 'stars'
        ? Array.from({ length: s.scale }, (_, i) => `${'⭐'.repeat(i + 1)}`)
        : s.iconStyle === 'thumbs'
        ? s.scale === 3
          ? ['👎', '👌', '👍']
          : Array.from({ length: s.scale }, (_, i) => (i < s.scale / 2 ? '👎' : '👍'))
        : s.scale === 3
        ? emojis3
        : s.scale === 4
        ? emojis4
        : emojis5;

    const links = icons
      .map((ic, idx) => {
        const score = idx + 1;
        const lbl = s.labels[idx] || `${score}/${s.scale}`;
        return `<a href="/survey/${s.id}/rate?score=${score}&sender={E-mail}" title="${lbl}" style="text-decoration:none;font-size:${s.iconSize}px;margin-right:8px;">${ic}</a>`;
      })
      .join('');

    return `<table cellspacing="0" cellpadding="8" style="border-collapse:collapse;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-top:8px;"><tr><td><p style="margin:0 0 6px 0;font-family:Arial,sans-serif;font-size:9.5pt;font-weight:bold;color:#0f172a;">${s.questionText}</p><p style="margin:0;">${links}</p></td></tr></table>`;
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-md p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base">Insert one-click survey</h4>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {surveys.length === 0 ? (
          <p className="text-gray-500">No surveys created yet. Create one in the Insights app.</p>
        ) : (
          <>
            <div>
              <label className="block font-semibold text-gray-600 mb-1">Select CSAT survey:</label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full px-3 py-1.5 border border-gray-300 rounded"
              >
                {surveys.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.scale}-point {s.iconStyle})
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <div
                className="p-3 border border-gray-200 rounded bg-white"
                dangerouslySetInnerHTML={{ __html: buildSurveySnippet(selected) }}
              />
            )}
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-1.5 text-gray-600 cursor-pointer">
            CANCEL
          </button>
          <button
            disabled={!selected}
            onClick={() => {
              if (selected) onInsert(buildSurveySnippet(selected));
              onClose();
            }}
            className="px-4 py-1.5 font-semibold bg-[#2563eb] text-white rounded disabled:opacity-40 cursor-pointer"
          >
            INSERT SURVEY
          </button>
        </div>
      </div>
    </div>
  );
};

// 8. Conditional Placeholders Manager Modal
export const ConditionalManagerModal: React.FC<{
  conditionals: ConditionalPlaceholder[];
  onRefresh: () => Promise<void>;
  onInsertToken: (token: string) => void;
  onClose: () => void;
}> = ({ conditionals, onRefresh, onInsertToken, onClose }) => {
  const [editing, setEditing] = useState<ConditionalPlaceholder | null>(
    conditionals[0] ? structuredClone(conditionals[0]) : null
  );
  const [newName, setNewName] = useState('');

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const res = await api.createConditional({
      name: newName.trim().replace(/\s+/g, ''),
      branches: [
        {
          id: `b-${Date.now()}`,
          field: 'department',
          operator: 'equals',
          value: 'Sales',
          outputHtml: 'Sales Priority Line: +1 555 0140',
        },
      ],
      fallbackHtml: 'Main Line: +1 555 0100',
    });
    setNewName('');
    await onRefresh();
    setEditing(res.conditional);
  };

  return (
    <div className="fixed inset-0 bg-black/55 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h4 className="font-bold text-base">Conditional placeholders manager</h4>
            <p className="text-xs text-gray-500">
              Define dynamic blocks whose output changes per sender attribute (first matching rule wins).
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="w-56 border-r border-gray-200 p-3 space-y-2 overflow-y-auto bg-gray-50 text-xs">
            <div className="flex gap-1">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New placeholder name"
                className="flex-1 px-2 py-1 border border-gray-300 rounded bg-white min-w-0"
              />
              <button
                onClick={handleCreate}
                className="px-2 py-1 bg-[#2563eb] text-white rounded cursor-pointer"
                title="Create"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {conditionals.map((c) => (
              <button
                key={c.id}
                onClick={() => setEditing(structuredClone(c))}
                className={`w-full text-left px-2.5 py-2 rounded cursor-pointer ${
                  editing?.id === c.id ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold' : 'hover:bg-gray-200/60'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="flex-1 p-4 overflow-y-auto text-xs space-y-3">
            {!editing ? (
              <div className="text-gray-400">Select or create a conditional placeholder on the left.</div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">{editing.name}</div>
                    <div className="text-gray-500 font-mono">{`{Conditional:${editing.name}}`}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        onInsertToken(`{Conditional:${editing.name}}`);
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                    >
                      Insert into Signature
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteConditional(editing.id);
                        setEditing(null);
                        await onRefresh();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between font-semibold text-gray-700">
                    <span>Ordered Conditions:</span>
                    <button
                      onClick={() =>
                        setEditing({
                          ...editing,
                          branches: [
                            ...editing.branches,
                            {
                              id: `b-${Date.now()}`,
                              field: 'department',
                              operator: 'equals',
                              value: '',
                              outputHtml: '',
                            },
                          ],
                        })
                      }
                      className="text-[#2563eb] hover:underline cursor-pointer"
                    >
                      + Add branch
                    </button>
                  </div>
                  {editing.branches.map((br, idx) => (
                    <div key={br.id} className="p-2.5 border border-gray-200 rounded bg-gray-50 space-y-2">
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={br.field}
                          onChange={(e) => {
                            const next = [...editing.branches];
                            next[idx] = { ...br, field: e.target.value };
                            setEditing({ ...editing, branches: next });
                          }}
                          className="px-2 py-1 border border-gray-300 rounded bg-white"
                        >
                          <option value="department">Department</option>
                          <option value="country">Country</option>
                          <option value="city">City</option>
                          <option value="title">Title</option>
                          <option value="mobile">Mobile</option>
                        </select>
                        <select
                          value={br.operator}
                          onChange={(e) => {
                            const next = [...editing.branches];
                            next[idx] = {
                              ...br,
                              operator: e.target.value as ConditionalPlaceholder['branches'][0]['operator'],
                            };
                            setEditing({ ...editing, branches: next });
                          }}
                          className="px-2 py-1 border border-gray-300 rounded bg-white"
                        >
                          <option value="equals">equals</option>
                          <option value="not_equals">not equals</option>
                          <option value="contains">contains</option>
                          <option value="is_empty">is empty</option>
                          <option value="is_not_empty">is not empty</option>
                        </select>
                        <input
                          value={br.value}
                          onChange={(e) => {
                            const next = [...editing.branches];
                            next[idx] = { ...br, value: e.target.value };
                            setEditing({ ...editing, branches: next });
                          }}
                          placeholder="Value"
                          className="px-2 py-1 border border-gray-300 rounded bg-white"
                        />
                      </div>
                      <input
                        value={br.outputHtml}
                        onChange={(e) => {
                          const next = [...editing.branches];
                          next[idx] = { ...br, outputHtml: e.target.value };
                          setEditing({ ...editing, branches: next });
                        }}
                        placeholder="Output text or HTML when matched"
                        className="w-full px-2 py-1 border border-gray-300 rounded bg-white"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Default fallback (when no conditions match):
                  </label>
                  <input
                    value={editing.fallbackHtml}
                    onChange={(e) => setEditing({ ...editing, fallbackHtml: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded"
                  />
                </div>

                <button
                  onClick={async () => {
                    await api.updateConditional(editing.id, editing);
                    await onRefresh();
                  }}
                  className="px-4 py-1.5 bg-[#2563eb] text-white font-semibold rounded cursor-pointer"
                >
                  Save Conditional Placeholder
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
