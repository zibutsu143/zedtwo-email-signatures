import React, { useEffect, useMemo, useState } from 'react';
import { MoreHorizontal, Trash2, X } from 'lucide-react';
import { api } from '../../api/client.ts';
import type { DirectoryUser, SignatureTemplate } from '../../types/models.ts';

interface TemplateLibraryModalProps {
  templates: SignatureTemplate[];
  sampleUser: DirectoryUser | null;
  onSelectHtml: (html: string, plainText: string) => void;
  onRefreshTemplates: () => Promise<void>;
  onClose: () => void;
}

const ALL_CATEGORIES = [
  'Auto reply',
  'Banner',
  'Disclaimer',
  'Layout only',
  'Logo',
  'Photo',
  'Social links',
  'Text only',
  'Custom',
];

const QUICK_TOGGLES = [
  'Logo',
  'Name',
  'Job title',
  'Photo',
  'Phone',
  'Email',
  'Company address',
  'Social links',
  'Banner',
  'Website',
  'Disclaimer',
] as const;

function applySectionVisibility(html: string, toggles: Record<string, boolean>): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const [section, visible] of Object.entries(toggles)) {
    if (!visible) {
      doc.querySelectorAll(`[data-zedtwo-visible="${section}"], [data-codetwo-visible="${section}"]`).forEach((el) => {
        el.remove();
      });
    }
  }
  return doc.body.innerHTML;
}

function renderSamplePreview(html: string, user: DirectoryUser | null): string {
  const u = user ?? {
    firstName: 'David',
    lastName: 'Johnson',
    title: 'Marketing Manager',
    department: 'Marketing',
    company: 'Your Company',
    phone: '555-800-9017',
    mobile: '555-202-0109',
    email: 'd.johnson@yourdomain.url',
    street: '22 Branding Blvd',
    city: 'Blue Ridge',
    state: 'NV',
    postalCode: '89404',
    country: 'USA',
    webPage: 'www.yourdomain.url',
    photoUrl: '',
  };
  return html
    .replaceAll('{First name}', u.firstName)
    .replaceAll('{Last name}', u.lastName)
    .replaceAll('{Title}', u.title)
    .replaceAll('{Department}', u.department)
    .replaceAll('{Company}', u.company)
    .replaceAll('{Phone}', u.phone)
    .replaceAll('{Mobile}', u.mobile)
    .replaceAll('{E-mail}', u.email)
    .replaceAll('{Street}', u.street)
    .replaceAll('{City}', u.city)
    .replaceAll('{State}', u.state)
    .replaceAll('{Postal code}', u.postalCode)
    .replaceAll('{Country}', u.country)
    .replaceAll('{Web page}', u.webPage)
    .replaceAll(
      '{Photo}',
      u.photoUrl
        ? `<img src="${u.photoUrl}" width="76" height="76" style="border-radius:6px;border:0;" alt="Photo" />`
        : '<div style="width:72px;height:72px;background:#e5e7eb;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;color:#6b7280;">Photo</div>'
    )
    .replaceAll(
      '{QR Code}',
      '<div style="width:72px;height:72px;border:2px solid #111;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:bold;">QR</div>'
    )
    .replaceAll('{Future date}', 'Dec 18, 2026')
    .replaceAll('{Message subject}', 'Product Demo Request')
    .replaceAll('{RT}', '')
    .replaceAll('{/RT}', '');
}

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  templates,
  sampleUser,
  onSelectHtml,
  onRefreshTemplates,
  onClose,
}) => {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [catOpen, setCatOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [customizingTpl, setCustomizingTpl] = useState<SignatureTemplate | null>(null);
  const [previewTab, setPreviewTab] = useState<'preview' | 'template'>('preview');
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(QUICK_TOGGLES.map((k) => [k, true]))
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCatOpen(false);
        setMenuOpenId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visibleTemplates = useMemo(() => {
    if (selectedCategories.length === 0) return templates;
    return templates.filter(
      (t) =>
        selectedCategories.includes(t.category) ||
        t.tags.some((tag) => selectedCategories.includes(tag))
    );
  }, [templates, selectedCategories]);

  const openQuickCustomize = (tpl: SignatureTemplate) => {
    setCustomizingTpl(tpl);
    setToggles(Object.fromEntries(QUICK_TOGGLES.map((k) => [k, true])));
    setPreviewTab('preview');
  };

  const customizedHtml = useMemo(() => {
    if (!customizingTpl) return '';
    return applySectionVisibility(customizingTpl.html, toggles);
  }, [customizingTpl, toggles]);

  return (
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
      <div className="bg-[#F8FBF8] border border-[#53727D]/70 rounded-xl shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col text-[#0B0B0D]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#C2D5DC] rounded-t-xl flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0B0B0D]">Template library</h3>
            <p className="text-xs text-[#53727D] mt-0.5">
              Click any template to quickly customize it and use as your signature.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Template library"
            className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1 rounded"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Category filter bar */}
        <div className="px-6 py-3 bg-[#EBF3F5] border-b border-[#C2D5DC] flex items-center justify-between relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setCatOpen((v) => !v);
                setMenuOpenId(null);
              }}
              aria-expanded={catOpen}
              className="zt-btn-secondary py-1.5"
            >
              Categories ({selectedCategories.length || ALL_CATEGORIES.length} of{' '}
              {ALL_CATEGORIES.length}) &#9662;
            </button>
            {catOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setCatOpen(false)} />
                <div className="absolute left-0 top-9 w-56 bg-[#FFFFFF] border border-[#53727D]/70 rounded-xl shadow-xl p-2 z-20 text-xs space-y-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategories([])}
                    className="w-full text-left px-2.5 py-1.5 font-semibold text-[#155E8A] hover:bg-[#EBF3F5] rounded-lg cursor-pointer"
                  >
                    Show all
                  </button>
                  {ALL_CATEGORIES.map((cat) => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#EBF3F5] rounded-lg cursor-pointer text-[#1E293B]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedCategories((prev) =>
                              e.target.checked ? [...prev, cat] : prev.filter((c) => c !== cat)
                            );
                          }}
                          className="accent-[#192F60]"
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <div className="text-xs text-[#53727D] tabular-nums">
            Displaying {visibleTemplates.length} of {templates.length}
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {visibleTemplates.map((tpl) => (
            <div key={tpl.id} className="flex flex-col relative zt-card-elevated p-2.5 hover:border-[#192F60] transition-colors">
              <div className="flex items-center justify-between mb-2 px-0.5">
                <span className="font-bold text-xs text-[#0B0B0D] truncate">{tpl.name}</span>
                <button
                  type="button"
                  aria-label={`More actions for ${tpl.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCatOpen(false);
                    setMenuOpenId(menuOpenId === tpl.id ? null : tpl.id);
                  }}
                  className="text-[#53727D] hover:text-[#0B0B0D] p-1 cursor-pointer rounded"
                >
                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
                {menuOpenId === tpl.id && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />
                    <div className="absolute right-2 top-8 w-36 bg-[#FFFFFF] border border-[#53727D]/70 rounded-lg shadow-xl py-1 z-20 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpenId(null);
                          onSelectHtml(tpl.html, tpl.plainText);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-[#EBF3F5] text-[#1E293B] cursor-pointer"
                      >
                        Open directly
                      </button>
                      {!tpl.isBuiltIn && (
                        <button
                          type="button"
                          onClick={async () => {
                            setMenuOpenId(null);
                            await api.deleteTemplate(tpl.id);
                            await onRefreshTemplates();
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#FEE2E2] text-[#991B1B] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" /> Delete
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  tpl.id === 'tpl-blank'
                    ? onSelectHtml(tpl.html, tpl.plainText)
                    : openQuickCustomize(tpl)
                }
                className="h-44 border border-[#53727D]/70 rounded-lg bg-white text-gray-900 hover:border-[#192F60] transition-all p-2 overflow-hidden text-left cursor-pointer relative shadow-inner"
              >
                <div
                  className="origin-top-left scale-[0.44] w-[500px] pointer-events-none"
                  dangerouslySetInnerHTML={{
                    __html: renderSamplePreview(tpl.html, sampleUser),
                  }}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Customization Modal */}
      {customizingTpl && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
          <div className="bg-[#F8FBF8] border border-[#53727D]/70 rounded-xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[88vh] text-[#0B0B0D]">
            <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#C2D5DC] rounded-t-xl flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B0B0D]">Quick customization</h3>
              <button
                type="button"
                onClick={() => setCustomizingTpl(null)}
                aria-label="Close Quick customization"
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer p-1 rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="px-6 pt-3 text-xs text-[#53727D]">
              Choose which sections should be included in the template before opening it in the editor.
            </div>

            <div className="p-6 flex-1 min-h-0 flex flex-col md:flex-row gap-6 overflow-y-auto">
              {/* Toggle Switches */}
              <div className="w-full md:w-56 shrink-0 space-y-2.5">
                {QUICK_TOGGLES.map((sec) => {
                  const hasSection =
                    customizingTpl.html.includes(`data-zedtwo-visible="${sec}"`) ||
                    customizingTpl.html.includes(`data-codetwo-visible="${sec}"`);
                  const on = toggles[sec];
                  return (
                    <div
                      key={sec}
                      className={`flex items-center justify-between text-xs rounded-lg border border-[#C2D5DC] bg-[#EBF3F5] px-3 py-2 ${
                        hasSection ? 'text-[#0B0B0D]' : 'text-[#53727D] opacity-60'
                      }`}
                    >
                      <span>{sec}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`Toggle ${sec}`}
                        disabled={!hasSection}
                        onClick={() => setToggles((prev) => ({ ...prev, [sec]: !prev[sec] }))}
                        className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer disabled:opacity-40 ${
                          on ? 'bg-[#192F60]' : 'bg-[#C2D5DC]'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-[#FFFFFF] shadow transition-transform ${
                            on ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Preview vs Template tabs (white email paper body framed in washi chrome) */}
              <div className="flex-1 border border-[#53727D]/70 rounded-xl overflow-hidden flex flex-col bg-[#FFFFFF]">
                <div className="flex border-b border-[#C2D5DC] bg-[#EBF3F5] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('preview')}
                    className={`flex-1 py-2.5 cursor-pointer transition-colors ${
                      previewTab === 'preview'
                        ? 'bg-[#FFFFFF] text-[#192F60] border-b-2 border-[#192F60]'
                        : 'text-[#53727D] hover:text-[#0B0B0D]'
                    }`}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('template')}
                    className={`flex-1 py-2.5 cursor-pointer transition-colors ${
                      previewTab === 'template'
                        ? 'bg-[#FFFFFF] text-[#192F60] border-b-2 border-[#192F60]'
                        : 'text-[#53727D] hover:text-[#0B0B0D]'
                    }`}
                  >
                    Template
                  </button>
                </div>
                <div className="p-5 bg-white text-gray-900 flex-1 overflow-auto">
                  <div
                    dangerouslySetInnerHTML={{
                      __html:
                        previewTab === 'preview'
                          ? renderSamplePreview(customizedHtml, sampleUser)
                          : customizedHtml,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-[#EBF3F5] border-t border-[#C2D5DC] rounded-b-xl flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCustomizingTpl(null)}
                className="zt-btn-secondary"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectHtml(customizedHtml, customizingTpl.plainText);
                  setCustomizingTpl(null);
                }}
                className="zt-btn-primary px-5"
              >
                OPEN IN EDITOR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
