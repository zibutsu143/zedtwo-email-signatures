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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="bg-[#F8FBF8] border border-[#53727D]/70 rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col text-[#0B0B0D]">
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#C2D5DC] rounded-t-xl flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B0B0D]">Email preview</h3>
          <button type="button" onClick={onClose} aria-label="Close Email preview" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#1E293B]">Sender:</span>
            <select
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              className="zt-input py-1.5 flex-1"
            >
              {users.map((u) => (
                <option key={u.id} value={u.email}>
                  {u.displayName} ({u.email})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={refresh}
              className="zt-btn-secondary py-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
            </button>
          </div>

          <div className="border border-[#53727D]/70 rounded-xl flex-1 flex flex-col overflow-hidden bg-[#FFFFFF]">
            <div className="flex border-b border-[#C2D5DC] bg-[#EBF3F5] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('html')}
                className={`flex-1 py-2.5 cursor-pointer ${
                  tab === 'html'
                    ? 'bg-[#FFFFFF] text-[#192F60] border-b-2 border-[#192F60]'
                    : 'text-[#53727D] hover:text-[#0B0B0D]'
                }`}
              >
                HTML
              </button>
              <button
                type="button"
                onClick={() => setTab('plain')}
                className={`flex-1 py-2.5 cursor-pointer ${
                  tab === 'plain'
                    ? 'bg-[#FFFFFF] text-[#192F60] border-b-2 border-[#192F60]'
                    : 'text-[#53727D] hover:text-[#0B0B0D]'
                }`}
              >
                Plain text
              </button>
            </div>
            {tab === 'html' ? (
              <div className="p-5 bg-white text-gray-900 overflow-auto text-sm flex-1">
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
              </div>
            ) : (
              <pre className="p-5 bg-[#EBF3F5] overflow-auto flex-1 whitespace-pre-wrap font-mono text-xs text-[#0B0B0D]">
                {`Hi!\n\nThis section mimics a new message in an email thread.\n\nBest regards,\n\n${renderedPlain}`}
              </pre>
            )}
          </div>
        </div>

        <div className="px-6 py-3 bg-[#EBF3F5] border-t border-[#C2D5DC] rounded-b-xl flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="zt-btn-secondary"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="bg-[#F8FBF8] border border-[#53727D]/70 rounded-xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden text-[#0B0B0D]">
        <div className="bg-[#FFFFFF] border-b border-[#C2D5DC] text-[#0B0B0D] px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-bold">HTML source code editor</span>
          <button type="button" onClick={onClose} aria-label="Close HTML source editor" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="px-4 py-2.5 bg-[#EBF3F5] border-b border-[#C2D5DC] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCode((c) => `${c}\n{RT}...{/RT}`)}
              className="zt-btn-secondary py-1 font-mono"
            >
              + {'{RT}...{/RT}'}
            </button>
            <button
              type="button"
              onClick={() => setCode((c) => `${c}\n{First name} {Last name}`)}
              className="zt-btn-secondary py-1 font-mono"
            >
              + {'{First name}'}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={findTerm}
              onChange={(e) => setFindTerm(e.target.value)}
              placeholder="Find text..."
              className="zt-input py-1 w-48"
            />
            <button
              type="button"
              onClick={handleFind}
              className="zt-btn-secondary py-1"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" /> Find
            </button>
            {matchMsg && <span className="text-[#155E8A] font-medium">{matchMsg}</span>}
          </div>
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          className="flex-1 p-4 font-mono text-xs bg-[#FFFFFF] text-[#0B0B0D] focus:outline-none resize-none leading-relaxed"
        />
        <div className="px-5 py-3 border-t border-[#C2D5DC] flex justify-end gap-2 bg-[#EBF3F5]">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(code);
              onClose();
            }}
            className="zt-btn-primary"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-4 text-xs text-[#0B0B0D]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[#0B0B0D]">Insert picture</h4>
          <button type="button" onClick={onClose} aria-label="Close Insert picture" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-[#C2D5DC] bg-[#EBF3F5] p-3">
            <input
              type="radio"
              checked={sourceType === 'embedded'}
              onChange={() => setSourceType('embedded')}
              className="accent-[#192F60] mt-0.5"
            />
            <div className="min-w-0">
              <div className="font-semibold text-[#0B0B0D]">Embedded picture</div>
              <div className="text-[#53727D] mt-0.5">
                Automatically CID-embedded so recipients never have to click &quot;download pictures&quot;.
              </div>
              {sourceType === 'embedded' && (
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                  className="mt-2 block text-[11px] text-[#1E293B] file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-[#192F60] file:text-[#F8FBF8] file:text-xs file:font-bold"
                />
              )}
            </div>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-[#C2D5DC] bg-[#EBF3F5] p-3">
            <input
              type="radio"
              checked={sourceType === 'online'}
              onChange={() => setSourceType('online')}
              className="accent-[#192F60] mt-0.5"
            />
            <div className="flex-1">
              <div className="font-semibold text-[#0B0B0D]">Online picture</div>
              <input
                disabled={sourceType !== 'online'}
                value={onlineUrl}
                onChange={(e) => setOnlineUrl(e.target.value)}
                className="zt-input mt-1.5 py-1.5 disabled:opacity-45"
              />
            </div>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-[#1E293B] mb-1">Width (px)</label>
            <input
              type="number"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value) || 0)}
              className="zt-input py-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#1E293B] mb-1">Height (px)</label>
            <input
              type="number"
              value={height}
              onChange={(e) => setHeight(Number(e.target.value) || 0)}
              className="zt-input py-1.5 tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Alternative text</label>
          <input
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            className="zt-input py-1.5"
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            disabled={!src || src === 'https://'}
            onClick={() => {
              onInsert(
                `<img src="${src}" alt="${alt}" width="${width}" height="${height}" style="width:${width}px;height:${height}px;border:0;display:inline-block;" />`
              );
              onClose();
            }}
            className="zt-btn-primary px-5"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="zt-card-elevated shadow-2xl w-full max-w-lg p-5 space-y-3.5 text-xs text-[#0B0B0D]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[#0B0B0D]">Insert link</h4>
          <button type="button" onClick={onClose} aria-label="Close Insert link" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block font-semibold text-[#1E293B] mb-1">Display text:</label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Visit our website"
              className="zt-input py-1.5"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#1E293B] mb-1">URL address:</label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="zt-input py-1.5"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#1E293B] mb-1">Tooltip text:</label>
            <input
              value={tooltip}
              onChange={(e) => setTooltip(e.target.value)}
              className="zt-input py-1.5"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowTracking((v) => !v)}
            className="text-[#155E8A] hover:text-[#192F60] font-semibold hover:underline cursor-pointer"
          >
            {showTracking ? 'Hide email tracking parameters' : 'Add email tracking parameters (UTM)'}
          </button>

          {showTracking && (
            <div className="p-3.5 rounded-xl bg-[#EBF3F5] border border-[#C2D5DC] space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Tracking tool:</label>
                  <select
                    value={tool}
                    onChange={(e) => setTool(e.target.value as TrackedLink['trackingProvider'])}
                    className="zt-input py-1.5 px-2"
                  >
                    <option value="google_analytics">Google Analytics</option>
                    <option value="woopra">Woopra</option>
                    <option value="matomo">Matomo (Piwik)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Campaign name:</label>
                  <input
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    className="zt-input py-1.5 px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Campaign source:</label>
                  <input
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    className="zt-input py-1.5 px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Campaign medium:</label>
                  <input
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    className="zt-input py-1.5 px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Campaign content:</label>
                  <input
                    value={utmContent}
                    onChange={(e) => setUtmContent(e.target.value)}
                    className="zt-input py-1.5 px-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Campaign term:</label>
                  <input
                    value={utmTerm}
                    onChange={(e) => setUtmTerm(e.target.value)}
                    className="zt-input py-1.5 px-2"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1 text-[#1E293B]">
                <input
                  type="checkbox"
                  checked={trackClicksLocally}
                  onChange={(e) => setTrackClicksLocally(e.target.checked)}
                  className="accent-[#192F60]"
                />
                Also track click counts in Insights (/t/...)
              </label>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            onClick={handleInsert}
            className="zt-btn-primary px-5"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3.5 text-xs text-[#0B0B0D]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[#0B0B0D]">Insert social link</h4>
          <button type="button" onClick={onClose} aria-label="Close Insert social link" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Media:</label>
          <select
            value={media}
            onChange={(e) => {
              const m = e.target.value as typeof media;
              setMedia(m);
              setLabel(m === 'x' ? 'X' : m.charAt(0).toUpperCase() + m.slice(1));
            }}
            className="zt-input py-1.5"
          >
            <option value="linkedin">LinkedIn</option>
            <option value="facebook">Facebook</option>
            <option value="x">X (Twitter)</option>
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">URL (supports {'{Placeholder}'}):</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="zt-input py-1.5"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Label / Alt text:</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="zt-input py-1.5"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => {
              onInsert(
                `<a href="${url}" target="_blank" title="${label}" style="display:inline-block;text-decoration:none;margin-right:4px;"><img src="${SOCIAL_ICONS[media]}" alt="${label}" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>`
              );
              onClose();
            }}
            className="zt-btn-primary px-5"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3.5 text-xs text-[#0B0B0D]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[#0B0B0D]">Insert meeting link</h4>
          <button type="button" onClick={onClose} aria-label="Close Insert meeting link" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Type:</label>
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
            className="zt-input py-1.5"
          >
            <option value="calendly">Calendly booking page</option>
            <option value="teams">Direct Video Call</option>
            <option value="custom">Custom meeting link</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Meeting URL:</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="zt-input py-1.5"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#1E293B] mb-1">Button / Link text:</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="zt-input py-1.5"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => {
              const bg = type === 'teams' ? '#464EB8' : '#006BFF';
              onInsert(
                `<a href="${url}" target="_blank" style="display:inline-block;background-color:${bg};color:#ffffff;font-family:Arial,sans-serif;font-size:8.5pt;font-weight:bold;padding:6px 12px;border-radius:4px;text-decoration:none;">&#128197; ${label}</a>`
              );
              onClose();
            }}
            className="zt-btn-primary px-5"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3.5 text-xs text-[#0B0B0D]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[#0B0B0D]">Insert one-click survey</h4>
          <button type="button" onClick={onClose} aria-label="Close Insert survey" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {surveys.length === 0 ? (
          <p className="text-[#53727D]">No surveys created yet. Create one in the Insights app.</p>
        ) : (
          <>
            <div>
              <label className="block font-semibold text-[#1E293B] mb-1">Select CSAT survey:</label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="zt-input py-1.5"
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
                className="p-3 border border-[#53727D]/70 rounded-lg bg-white text-gray-900"
                dangerouslySetInnerHTML={{ __html: buildSurveySnippet(selected) }}
              />
            )}
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="zt-btn-secondary">
            CANCEL
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              if (selected) onInsert(buildSurveySnippet(selected));
              onClose();
            }}
            className="zt-btn-primary"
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
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
      <div className="bg-[#F8FBF8] border border-[#53727D]/70 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col text-[#0B0B0D]">
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#C2D5DC] rounded-t-xl flex items-center justify-between">
          <div>
            <h4 className="font-bold text-base text-[#0B0B0D]">Conditional placeholders manager</h4>
            <p className="text-xs text-[#53727D] mt-0.5">
              Define dynamic blocks whose output changes per sender attribute (first matching rule wins).
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Conditional placeholders manager" className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-56 border-b md:border-b-0 md:border-r border-[#C2D5DC] p-3 space-y-2 overflow-y-auto max-h-44 md:max-h-none bg-[#EBF3F5] text-xs shrink-0">
            <div className="flex gap-1.5">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New placeholder"
                className="zt-input py-1.5 px-2 min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={handleCreate}
                className="zt-btn-primary px-2.5 py-1.5 shrink-0"
                title="Create"
                aria-label="Create conditional placeholder"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {conditionals.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => setEditing(structuredClone(c))}
                className={`w-full text-left px-2.5 py-2 rounded-lg cursor-pointer border transition-colors ${
                  editing?.id === c.id
                    ? 'bg-[#192F60] border-[#192F60] text-[#F8FBF8] font-semibold'
                    : 'border-transparent text-[#1E293B] hover:bg-[#DCE8EC]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="flex-1 p-5 overflow-y-auto text-xs space-y-4 bg-[#F8FBF8]">
            {!editing ? (
              <div className="text-[#53727D]">Select or create a conditional placeholder on the left.</div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#0B0B0D]">{editing.name}</div>
                    <div className="text-[#155E8A] font-mono mt-0.5">{`{Conditional:${editing.name}}`}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onInsertToken(`{Conditional:${editing.name}}`);
                        onClose();
                      }}
                      className="inline-flex items-center px-3 py-1.5 bg-[#166534] hover:bg-[#15803D] text-[#F8FBF8] rounded-lg font-bold cursor-pointer"
                    >
                      Insert into Signature
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteConditional(editing.id);
                        setEditing(null);
                        await onRefresh();
                      }}
                      aria-label={`Delete ${editing.name}`}
                      className="p-1.5 text-[#991B1B] hover:bg-[#FEE2E2] rounded-lg border border-transparent hover:border-[#B91C1C]/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-semibold text-[#1E293B]">
                    <span>Ordered Conditions:</span>
                    <button
                      type="button"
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
                      className="text-[#155E8A] hover:text-[#192F60] hover:underline cursor-pointer"
                    >
                      + Add branch
                    </button>
                  </div>
                  {editing.branches.map((br, idx) => (
                    <div key={br.id} className="p-3 border border-[#C2D5DC] rounded-xl bg-[#EBF3F5] space-y-2">
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={br.field}
                          onChange={(e) => {
                            const next = [...editing.branches];
                            next[idx] = { ...br, field: e.target.value };
                            setEditing({ ...editing, branches: next });
                          }}
                          className="zt-input py-1.5 px-2"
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
                          className="zt-input py-1.5 px-2"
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
                          className="zt-input py-1.5 px-2"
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
                        className="zt-input py-1.5 px-2"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">
                    Default fallback (when no conditions match):
                  </label>
                  <input
                    value={editing.fallbackHtml}
                    onChange={(e) => setEditing({ ...editing, fallbackHtml: e.target.value })}
                    className="zt-input py-1.5"
                  />
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await api.updateConditional(editing.id, editing);
                    await onRefresh();
                  }}
                  className="zt-btn-primary"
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
