import React, { useState } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type { AttributeConfig, DirectoryUser } from '../../types/models.ts';

interface AttributesManagerAppProps {
  activeNav: string;
  users: DirectoryUser[];
  attributes: AttributeConfig[];
  onRefresh: () => Promise<void>;
}

export const AttributesManagerApp: React.FC<AttributesManagerAppProps> = ({
  activeNav,
  users,
  attributes,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState<DirectoryUser | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'selective' | 'overwrite'>('selective');
  const [csvText, setCsvText] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const [newAttrKey, setNewAttrKey] = useState('');
  const [newAttrLabel, setNewAttrLabel] = useState('');
  const [newAttrDefault, setNewAttrDefault] = useState('');

  const [newUser, setNewUser] = useState({
    firstName: '',
    lastName: '',
    email: '',
    title: '',
    department: '',
    company: 'Northwind Traders',
    phone: '',
    mobile: '',
    city: '',
    country: '',
    webPage: 'www.northwind.io',
    groups: 'All Company',
  });

  const filteredUsers = users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.department.toLowerCase().includes(search.toLowerCase()) ||
      u.title.toLowerCase().includes(search.toLowerCase())
  );

  const codeTwoAttrs = attributes.filter((a) => a.source === 'codetwo');

  const handlePhotoUpload = (file: File, onDone: (dataUri: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onDone(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="p-6 max-w-6xl">
      {activeNav === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#111827]">Attributes manager — Cached Directory</h2>
              <p className="text-xs text-gray-500">
                Manage employee attributes, photos, groups, and bulk CSV updates without changing external directories.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-3.5 py-2 rounded cursor-pointer"
              >
                <UserPlus className="w-4 h-4" /> ADD USER
              </button>
              <a
                href="/api/directory/export.csv"
                download="zedtwo-directory-attributes.csv"
                className="inline-flex items-center gap-1.5 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 text-xs font-semibold px-3 py-2 rounded"
              >
                <Download className="w-3.5 h-3.5" /> EXPORT CSV
              </a>
              <button
                onClick={() => {
                  setImportOpen(true);
                  setImportFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold px-3 py-2 rounded cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> IMPORT CSV
              </button>
            </div>
          </div>

          <div className="relative w-96 max-w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name, email, department..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded"
            />
          </div>

          <div className="border border-gray-200 rounded-md overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500">
                <tr>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Title &amp; Department</th>
                  <th className="py-2.5 px-4">Phone / Mobile</th>
                  <th className="py-2.5 px-4">Groups</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4 w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={u.photoUrl}
                          alt={u.displayName}
                          className="w-9 h-9 rounded object-cover border border-gray-200 shrink-0"
                        />
                        <div>
                          <div className="font-semibold text-[#111827]">{u.displayName}</div>
                          <div className="text-xs text-gray-500">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-gray-800">{u.title || '—'}</div>
                      <div className="text-xs text-gray-500">{u.department || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">
                      <div>P: {u.phone || '—'}</div>
                      <div>M: {u.mobile || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {u.groups.map((g) => (
                          <span
                            key={g}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">
                      {[u.city, u.country].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        onClick={() => setEditingUser(structuredClone(u))}
                        className="text-gray-500 hover:text-[#2563eb] cursor-pointer"
                        title="Edit user attributes"
                      >
                        <Edit3 className="w-4 h-4 inline" />
                      </button>
                      <button
                        onClick={async () => {
                          await api.deleteUser(u.id);
                          await onRefresh();
                        }}
                        className="text-gray-400 hover:text-red-600 cursor-pointer"
                        title="Delete user"
                      >
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeNav === 'visibility' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">
              Attribute visibility &amp; ZedTwo custom attributes
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Control which attributes appear in the <b>My user info</b> self-service app and whether employees can edit them.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAttrKey.trim()) return;
              await api.createAttribute({
                key: newAttrKey.trim(),
                label: newAttrLabel.trim() || newAttrKey.trim(),
                defaultValue: newAttrDefault,
                visible: true,
                editable: true,
              });
              setNewAttrKey('');
              setNewAttrLabel('');
              setNewAttrDefault('');
              await onRefresh();
            }}
            className="flex flex-wrap items-end gap-3 bg-[#f8fafc] border border-gray-200 rounded-lg p-3"
          >
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Custom Attribute Key
              </label>
              <input
                value={newAttrKey}
                onChange={(e) => setNewAttrKey(e.target.value)}
                placeholder="e.g. BookingLink"
                className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Display Label</label>
              <input
                value={newAttrLabel}
                onChange={(e) => setNewAttrLabel(e.target.value)}
                placeholder="e.g. Booking URL"
                className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">Default Value</label>
              <input
                value={newAttrDefault}
                onChange={(e) => setNewAttrDefault(e.target.value)}
                placeholder="Optional"
                className="px-3 py-1.5 text-sm border border-gray-300 rounded bg-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> ADD CUSTOM ATTRIBUTE
            </button>
          </form>

          <div className="border border-gray-200 rounded-md overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500">
                <tr>
                  <th className="py-2.5 px-4">Attribute</th>
                  <th className="py-2.5 px-4">Placeholder tag</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4 text-center">Visible in My user info</th>
                  <th className="py-2.5 px-4 text-center">Editable by user</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {attributes.map((attr) => (
                  <tr key={attr.key}>
                    <td className="py-2.5 px-4 font-medium">{attr.label}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-blue-700">{attr.placeholderTag}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          attr.source === 'codetwo'
                            ? 'bg-blue-50 text-[#2563eb]'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {attr.source === 'codetwo' ? 'ZedTwo custom' : 'Directory'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={attr.visible}
                        onChange={async (e) => {
                          await api.updateAttribute(attr.key, { visible: e.target.checked });
                          await onRefresh();
                        }}
                        className="cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={attr.editable}
                        disabled={!attr.visible}
                        onChange={async (e) => {
                          await api.updateAttribute(attr.key, { editable: e.target.checked });
                          await onRefresh();
                        }}
                        className="cursor-pointer"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base">Add Directory User</h3>
              <button onClick={() => setCreateOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
              {createError && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {createError}
                </div>
              )}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCreateError(null);
                  try {
                    await api.createUser({
                      ...newUser,
                      groups: newUser.groups
                        .split(',')
                        .map((g) => g.trim())
                        .filter(Boolean),
                    });
                    setCreateOpen(false);
                    await onRefresh();
                    window.dispatchEvent(new CustomEvent('zedtwo:session-refresh'));
                  } catch (err) {
                    setCreateError(
                      err instanceof Error ? err.message : 'Unable to add user within license limit'
                    );
                  }
                }}
                className="grid grid-cols-2 gap-3 text-sm"
              >
              <input
                required
                placeholder="First name"
                value={newUser.firstName}
                onChange={(e) => setNewUser({ ...newUser, firstName: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                required
                placeholder="Last name"
                value={newUser.lastName}
                onChange={(e) => setNewUser({ ...newUser, lastName: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                required
                type="email"
                placeholder="Email (e.g. alex@northwind.io)"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="col-span-2 px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Job title"
                value={newUser.title}
                onChange={(e) => setNewUser({ ...newUser, title: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Department"
                value={newUser.department}
                onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Phone"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Mobile"
                value={newUser.mobile}
                onChange={(e) => setNewUser({ ...newUser, mobile: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="City"
                value={newUser.city}
                onChange={(e) => setNewUser({ ...newUser, city: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Country"
                value={newUser.country}
                onChange={(e) => setNewUser({ ...newUser, country: e.target.value })}
                className="px-3 py-1.5 border border-gray-300 rounded"
              />
              <input
                placeholder="Groups (comma-separated)"
                value={newUser.groups}
                onChange={(e) => setNewUser({ ...newUser, groups: e.target.value })}
                className="col-span-2 px-3 py-1.5 border border-gray-300 rounded"
              />
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-1.5 text-xs font-semibold text-gray-600 cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
                >
                  CREATE USER
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold text-base">Edit Attributes — {editingUser.displayName}</h3>
              <button onClick={() => setEditingUser(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2 flex items-center gap-4 pb-2 border-b border-gray-100">
                <img
                  src={editingUser.photoUrl}
                  alt={editingUser.displayName}
                  className="w-14 h-14 rounded object-cover border border-gray-200"
                />
                <div>
                  <label className="inline-block px-3 py-1.5 border border-gray-300 rounded text-xs font-semibold cursor-pointer hover:bg-gray-50">
                    Upload User Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoUpload(f, (uri) => setEditingUser({ ...editingUser, photoUrl: uri }));
                      }}
                    />
                  </label>
                  <div className="text-[11px] text-gray-500 mt-1">
                    Used dynamically wherever <code>{'{Photo}'}</code> appears.
                  </div>
                </div>
              </div>

              {(
                [
                  ['firstName', 'First name'],
                  ['lastName', 'Last name'],
                  ['displayName', 'Display name'],
                  ['title', 'Title'],
                  ['department', 'Department'],
                  ['company', 'Company'],
                  ['office', 'Office'],
                  ['phone', 'Phone'],
                  ['mobile', 'Mobile'],
                  ['fax', 'Fax'],
                  ['street', 'Street'],
                  ['city', 'City'],
                  ['state', 'State'],
                  ['postalCode', 'Postal code'],
                  ['country', 'Country'],
                  ['webPage', 'Web page'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">{label}</label>
                  <input
                    value={String(editingUser[field] ?? '')}
                    onChange={(e) => setEditingUser({ ...editingUser, [field]: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm"
                  />
                </div>
              ))}

              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Groups (comma-separated)
                </label>
                <input
                  value={editingUser.groups.join(', ')}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      groups: e.target.value
                        .split(',')
                        .map((g) => g.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm"
                />
              </div>

              {codeTwoAttrs.map((ca) => (
                <div key={ca.key}>
                  <label className="block text-[11px] font-semibold text-purple-700 mb-1">
                    {ca.label} ({ca.placeholderTag})
                  </label>
                  <input
                    value={editingUser.codeTwoAttributes[ca.key] ?? ''}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        codeTwoAttributes: { ...editingUser.codeTwoAttributes, [ca.key]: e.target.value },
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-gray-200 flex justify-end gap-2">
              <button
                onClick={() => setEditingUser(null)}
                className="px-4 py-1.5 text-xs font-semibold text-gray-600 cursor-pointer"
              >
                CANCEL
              </button>
              <button
                onClick={async () => {
                  await api.updateUser(editingUser.id, editingUser);
                  setEditingUser(null);
                  await onRefresh();
                }}
                className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
              >
                SAVE ATTRIBUTES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Bulk Import Attributes from CSV</h3>
              <button onClick={() => setImportOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-gray-600">
              Export existing users first to get exact column headers. Use <code>#empty#</code> to clear a value.
            </p>
            <div className="flex gap-4 text-xs font-medium">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={importMode === 'selective'}
                  onChange={() => setImportMode('selective')}
                />
                Selective import (skip blank cells)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={importMode === 'overwrite'}
                  onChange={() => setImportMode('overwrite')}
                />
                Import &amp; overwrite
              </label>
            </div>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then(setCsvText);
              }}
              className="text-xs"
            />
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              placeholder="email,title,phone,ZedTwo.Pronouns&#10;david.johnson@northwind.io,VP Marketing,+1 555 0100,he/him"
              className="w-full p-2.5 border border-gray-300 rounded font-mono text-xs"
            />
            {importFeedback && <div className="text-xs text-emerald-700 font-semibold">{importFeedback}</div>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setImportOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold text-gray-600 cursor-pointer"
              >
                CLOSE
              </button>
              <button
                onClick={async () => {
                  const res = await api.importUsersCsv(csvText, importMode);
                  setImportFeedback(`Updated ${res.updatedCount} user(s) successfully.`);
                  await onRefresh();
                }}
                className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
              >
                RUN IMPORT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
