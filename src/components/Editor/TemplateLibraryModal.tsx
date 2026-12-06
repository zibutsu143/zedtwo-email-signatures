import React, { useMemo, useState } from 'react';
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
    <div className="fixed inset-0 bg-black/55 z-[60] flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#111827]">Template library</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Click any template to quickly customize it and use as your signature.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category filter bar */}
        <div className="px-6 py-3 border-b border-gray-100 flex items-center justify-between relative">
          <div className="relative">
            <button
              onClick={() => setCatOpen((v) => !v)}
              className="px-3.5 py-1.5 border border-gray-300 rounded text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 cursor-pointer"
            >
              Categories ({selectedCategories.length || ALL_CATEGORIES.length} of{' '}
              {ALL_CATEGORIES.length}) &#9662;
            </button>
            {catOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setCatOpen(false)} />
                <div className="absolute left-0 top-9 w-56 bg-white border border-gray-200 rounded shadow-xl p-2 z-20 text-xs space-y-1">
                  <button
                    onClick={() => setSelectedCategories([])}
                    className="w-full text-left px-2 py-1 font-semibold text-[#2563eb] hover:bg-blue-50 rounded cursor-pointer"
                  >
                    Show all
                  </button>
                  {ALL_CATEGORIES.map((cat) => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className="flex items-center gap-2 px-2 py-1 hover:bg-gray-100 rounded cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedCategories((prev) =>
                              e.target.checked ? [...prev, cat] : prev.filter((c) => c !== cat)
                            );
                          }}
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <div className="text-xs text-gray-500">
            Displaying {visibleTemplates.length} of {templates.length}
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {visibleTemplates.map((tpl) => (
            <div key={tpl.id} className="flex flex-col relative">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-xs text-[#111827] truncate">{tpl.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpenId(menuOpenId === tpl.id ? null : tpl.id);
                  }}
                  className="text-gray-400 hover:text-gray-700 p-0.5 cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {menuOpenId === tpl.id && (
                  <div className="absolute right-0 top-6 w-32 bg-white border border-gray-200 rounded shadow-lg py-1 z-20 text-xs">
                    <button
                      onClick={() => {
                        setMenuOpenId(null);
                        onSelectHtml(tpl.html, tpl.plainText);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-gray-100 cursor-pointer"
                    >
                      Open directly
                    </button>
                    {!tpl.isBuiltIn && (
                      <button
                        onClick={async () => {
                          setMenuOpenId(null);
                          await api.deleteTemplate(tpl.id);
                          await onRefreshTemplates();
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-red-50 text-red-600 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={() =>
                  tpl.id === 'tpl-blank'
                    ? onSelectHtml(tpl.html, tpl.plainText)
                    : openQuickCustomize(tpl)
                }
                className="h-44 border border-gray-200 rounded-md bg-white hover:border-[#2563eb] hover:shadow-md transition-all p-2 overflow-hidden text-left cursor-pointer relative"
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

      {/* Quick Customization Modal matching CodeTwo steps/354/media_0.png */}
      {customizingTpl && (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-2xl w-full max-w-4xl flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#111827]">Quick customization</h3>
              <button
                onClick={() => setCustomizingTpl(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 pt-3 text-xs text-gray-600">
              Choose which sections should be included in the template before opening it in the editor.
            </div>

            <div className="p-6 flex-1 min-h-0 flex gap-6 overflow-y-auto">
              {/* Green Toggle Switches */}
              <div className="w-56 shrink-0 space-y-2.5">
                {QUICK_TOGGLES.map((sec) => {
                  const hasSection =
                    customizingTpl.html.includes(`data-zedtwo-visible="${sec}"`) ||
                    customizingTpl.html.includes(`data-codetwo-visible="${sec}"`);
                  const on = toggles[sec];
                  return (
                    <div
                      key={sec}
                      className={`flex items-center justify-between text-xs ${
                        hasSection ? 'text-gray-800' : 'text-gray-400'
                      }`}
                    >
                      <span>{sec}</span>
                      <button
                        type="button"
                        disabled={!hasSection}
                        onClick={() => setToggles((prev) => ({ ...prev, [sec]: !prev[sec] }))}
                        className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer disabled:opacity-40 ${
                          on ? 'bg-[#5cb85c]' : 'bg-gray-300'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            on ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Preview vs Template tabs */}
              <div className="flex-1 border border-gray-200 rounded-md overflow-hidden flex flex-col">
                <div className="flex border-b border-gray-200 bg-gray-50 text-xs font-semibold">
                  <button
                    onClick={() => setPreviewTab('preview')}
                    className={`flex-1 py-2.5 cursor-pointer ${
                      previewTab === 'preview'
                        ? 'bg-[#dbeafe] text-[#1d4ed8] border-b-2 border-[#2563eb]'
                        : 'text-gray-600'
                    }`}
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => setPreviewTab('template')}
                    className={`flex-1 py-2.5 cursor-pointer ${
                      previewTab === 'template'
                        ? 'bg-[#dbeafe] text-[#1d4ed8] border-b-2 border-[#2563eb]'
                        : 'text-gray-600'
                    }`}
                  >
                    Template
                  </button>
                </div>
                <div className="p-5 bg-white flex-1 overflow-auto">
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

            <div className="px-6 py-3.5 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  onSelectHtml(customizedHtml, customizingTpl.plainText);
                  setCustomizingTpl(null);
                }}
                className="px-5 py-1.5 text-xs font-bold text-[#2563eb] hover:bg-blue-50 rounded cursor-pointer"
              >
                OPEN
              </button>
              <button
                onClick={() => setCustomizingTpl(null)}
                className="px-5 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded cursor-pointer"
              >
                CANCEL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
