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

  if (!user) return <div className="p-6 text-sm text-gray-500">No users available.</div>;

  const visibleAttrs = attributes.filter((a) => a.visible);

  return (
    <div className="p-6 max-w-5xl space-y-6">
      {activeNav === 'profile' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">My user info</h2>
            <p className="text-xs text-gray-500">
              Update your personal signature details (only fields enabled by your administrator are editable).
            </p>
          </div>

          <div className="border border-gray-200 rounded-lg p-5 bg-white space-y-5">
            <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-gray-100">
              <img
                src={photoUrl || user.photoUrl}
                alt={user.displayName}
                className="w-16 h-16 rounded-lg object-cover border border-gray-200"
              />
              <div>
                <div className="font-bold text-base">{user.displayName}</div>
                <div className="text-xs text-gray-500 mb-2">{user.email}</div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded text-xs font-semibold hover:bg-gray-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Change Profile Photo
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
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      {attr.label}{' '}
                      {!attr.editable && <span className="text-[10px] text-gray-400">(read-only)</span>}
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
                      className={`w-full px-3 py-1.5 border rounded text-sm ${
                        attr.editable
                          ? 'border-gray-300 bg-white'
                          : 'border-gray-200 bg-gray-50 text-gray-500'
                      }`}
                    />
                  </div>
                );
              })}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Preferred Client Signature
                </label>
                <select
                  value={preferredSigId}
                  onChange={(e) => setPreferredSigId(e.target.value)}
                  className="w-full max-w-md px-3 py-1.5 border border-gray-300 rounded text-sm bg-white"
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

            <div className="flex items-center gap-3 pt-2">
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
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> SAVE CHANGES
              </button>
              {savedMsg && <span className="text-xs text-emerald-700 font-medium">{savedMsg}</span>}
            </div>
          </div>
        </div>
      )}

      {/* Personal Signature Cards (always accessible below or on My Signatures tab) */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-[#111827]">
          {activeNav === 'my-signatures' ? 'My Personalized Signatures' : 'Live Preview of Your Signatures'}
        </h3>
        <div className="grid grid-cols-1 gap-4">
          {sigRules.map((rule) => {
            const rendered = renderedMap[rule.id];
            const isCopied = copiedId === rule.id;
            return (
              <div key={rule.id} className="border border-gray-200 rounded-lg p-4 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100 mb-3">
                  <div>
                    <span className="font-bold text-sm text-[#111827]">{rule.name}</span>
                    <span className="ml-2 px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-medium uppercase">
                      {rule.kind === 'outlook' ? 'client' : rule.kind}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        if (!rendered) return;
                        await copyRichSignature(rendered.html, rendered.plainText);
                        setCopiedId(rule.id);
                        setTimeout(() => setCopiedId(null), 2500);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> .HTML
                    </button>
                  </div>
                </div>
                <div
                  className="p-3 border border-dashed border-gray-200 rounded bg-white overflow-x-auto"
                  dangerouslySetInnerHTML={{ __html: rendered?.html || '<span class="text-xs text-gray-400">Rendering...</span>' }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
