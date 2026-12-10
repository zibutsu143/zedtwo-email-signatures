import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Save, Upload } from 'lucide-react';
import { api } from '../../api/client.ts';
import type { AttributeConfig, DirectoryUser, SignatureRule } from '../../types/models.ts';
import { copyRichSignature, downloadTextFile } from '../../utils/clipboard.ts';

interface MyUserInfoAppProps {
  activeNav: string;
  users: DirectoryUser[];
  activeUserEmail: string;
  attributes: AttributeConfig[];
  rules: SignatureRule[];
  onRefresh: () => Promise<void>;
}

export const MyUserInfoApp: React.FC<MyUserInfoAppProps> = ({
  activeNav,
  users,
  activeUserEmail,
  attributes,
  rules,
  onRefresh,
}) => {
  const user = users.find((u) => u.email.toLowerCase() === activeUserEmail.toLowerCase()) ?? users[0];
  const [fields, setFields] = useState<Record<string, string>>({});
  const [codeTwoAttrs, setCodeTwoAttrs] = useState<Record<string, string>>({});
  const [photoUrl, setPhotoUrl] = useState('');
  const [preferredSigId, setPreferredSigId] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [renderedMap, setRenderedMap] = useState<Record<string, { html: string; plainText: string }>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const f: Record<string, string> = {};
    for (const a of attributes) {
      if (a.source === 'entra') {
        f[a.key] = String((user as unknown as Record<string, unknown>)[a.key] ?? '');
      }
    }
    setFields(f);
    setCodeTwoAttrs({ ...(user.codeTwoAttributes ?? {}) });
    setPhotoUrl(user.photoUrl);
    setPreferredSigId(user.preferredOutlookSignatureId ?? '');
  }, [user?.id, attributes]);

  const sigRules = rules.filter((r) => r.kind === 'cloud' || r.kind === 'outlook');

  useEffect(() => {
    if (!user) return;
    Promise.all(
      sigRules.map(async (r) => {
        const res = await api.renderRuleForUser(r.id, { userEmail: user.email });
        return [r.id, { html: res.html, plainText: res.plainText }] as const;
      })
    ).then((entries) => {
      setRenderedMap(Object.fromEntries(entries));
    });
  }, [user?.email, user?.displayName, user?.title, user?.phone, user?.mobile, user?.photoUrl, rules]);

  if (!user) return <div className="p-6 text-sm text-[#98AEB1]">No users available.</div>;

  const visibleAttrs = attributes.filter((a) => a.visible);

  return (
    <div className="p-6 max-w-5xl space-y-6 text-[#FFFFFB]">
      {activeNav === 'profile' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#FFFFFB] tracking-tight">My user info</h2>
            <p className="text-xs text-[#98AEB1] mt-0.5">
              Update your personal signature details (only fields enabled by your administrator are editable).
            </p>
          </div>

          <div className="zt-card p-5 space-y-5">
            <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#3D4F69]">
              <img
                src={photoUrl || user.photoUrl}
                alt={user.displayName}
                className="w-16 h-16 rounded-lg object-cover border border-[#80989B]/70 bg-[#141742]"
              />
              <div>
                <div className="font-bold text-base text-[#FFFFFB]">{user.displayName}</div>
                <div className="text-xs text-[#98AEB1] mb-2">{user.email}</div>
                <label className="zt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#5EC4D4]" aria-hidden="true" /> Change Profile Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') setPhotoUrl(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {visibleAttrs.map((attr) => {
                const value =
                  attr.source === 'codetwo'
                    ? codeTwoAttrs[attr.key] ?? ''
                    : fields[attr.key] ?? '';
                return (
                  <div key={attr.key}>
                    <label className="block text-xs font-semibold text-[#E6ECEE] mb-1">
                      {attr.label}{' '}
                      {!attr.editable && <span className="text-[10px] text-[#98AEB1]">(read-only)</span>}
                    </label>
                    <input
                      value={value}
                      disabled={!attr.editable}
                      onChange={(e) => {
                        if (attr.source === 'codetwo') {
                          setCodeTwoAttrs({ ...codeTwoAttrs, [attr.key]: e.target.value });
                        } else {
                          setFields({ ...fields, [attr.key]: e.target.value });
                        }
                      }}
                      className={`zt-input w-full text-sm ${
                        attr.editable ? '' : 'opacity-60 cursor-not-allowed bg-[#12143D]'
                      }`}
                    />
                  </div>
                );
              })}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#E6ECEE] mb-1">
                  Preferred Client Signature
                </label>
                <select
                  value={preferredSigId}
                  onChange={(e) => setPreferredSigId(e.target.value)}
                  className="zt-input w-full max-w-md text-sm"
                >
                  <option value="">Automatic (match active rules)</option>
                  {rules
                    .filter((r) => r.kind === 'outlook')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={async () => {
                  await api.updateMyInfo(user.id, {
                    fields,
                    codeTwoAttributes: codeTwoAttrs,
                    photoUrl,
                    preferredOutlookSignatureId: preferredSigId,
                  });
                  setSavedMsg('Your info was saved and signature previews refreshed.');
                  await onRefresh();
                }}
                className="zt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> SAVE CHANGES
              </button>
              {savedMsg && <span className="text-xs text-[#6EE7B7] font-medium">{savedMsg}</span>}
            </div>
          </div>
        </div>
      )}

      {/* Personal Signature Cards (always accessible below or on My Signatures tab) */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-[#FFFFFB] tracking-tight">
          {activeNav === 'my-signatures' ? 'My Personalized Signatures' : 'Live Preview of Your Signatures'}
        </h3>
        <div className="grid grid-cols-1 gap-4">
          {sigRules.map((rule) => {
            const rendered = renderedMap[rule.id];
            const isCopied = copiedId === rule.id;
            return (
              <div key={rule.id} className="zt-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#3D4F69]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-sm text-[#FFFFFB] truncate">{rule.name}</span>
                    <span className="px-2 py-0.5 rounded bg-[#232B45] border border-[#33A6B8]/60 text-[#5EC4D4] text-[11px] font-medium uppercase whitespace-nowrap">
                      {rule.kind === 'outlook' ? 'client' : rule.kind}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        if (!rendered) return;
                        await copyRichSignature(rendered.html, rendered.plainText);
                        setCopiedId(rule.id);
                        setTimeout(() => setCopiedId(null), 2500);
                      }}
                      className="zt-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      {isCopied ? 'Copied Rich HTML!' : 'Copy Signature'}
                    </button>
                    <button
                      onClick={() => {
                        if (!rendered) return;
                        downloadTextFile(
                          `${rule.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`,
                          `<!doctype html><html><head><meta charset="utf-8"/></head><body>${rendered.html}</body></html>`,
                          'text/html;charset=utf-8'
                        );
                      }}
                      className="zt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      <Download className="w-3.5 h-3.5 text-[#5EC4D4]" aria-hidden="true" /> .HTML
                    </button>
                  </div>
                </div>
                <div
                  className="p-4 border border-[#80989B]/70 rounded-lg bg-white text-[#111827] overflow-x-auto shadow-md"
                  dangerouslySetInnerHTML={{ __html: rendered?.html || '<span class="text-xs text-gray-500">Rendering...</span>' }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
