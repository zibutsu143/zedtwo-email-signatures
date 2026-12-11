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
    <div className="p-6 max-w-6xl text-[#0B0B0D]">
      {activeNav === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Attributes manager &mdash; Cached Directory</h2>
              <p className="text-xs text-[#53727D] mt-0.5">
                Manage employee attributes, photos, groups, and bulk CSV updates without changing external directories.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCreateOpen(true)}
                className="zt-btn-primary inline-flex items-center gap-1.5 text-xs px-3.5 py-2"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" /> ADD USER
              </button>
              <a
                href="/api/directory/export.csv"
                download="zedtwo-directory-attributes.csv"
                className="zt-btn-secondary inline-flex items-center gap-1.5 text-xs px-3 py-2"
              >
                <Download className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" /> EXPORT CSV
              </a>
              <button
                onClick={() => {
                  setImportOpen(true);
                  setImportFeedback(null);
                }}
                className="zt-btn-secondary inline-flex items-center gap-1.5 text-xs px-3 py-2"
              >
                <Upload className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" /> IMPORT CSV
              </button>
            </div>
          </div>

          <div className="relative w-96 max-w-full">
            <Search className="w-4 h-4 text-[#53727D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name, email, department..."
              aria-label="Search directory users"
              className="zt-input w-full pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <div className="zt-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="zt-table-head">
                <tr>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Title &amp; Department</th>
                  <th className="py-2.5 px-4">Phone / Mobile</th>
                  <th className="py-2.5 px-4">Groups</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4 w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C2D5DC]">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#EBF3F5]/65 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={u.photoUrl}
                          alt={u.displayName}
                          className="w-9 h-9 rounded-md object-cover border border-[#53727D]/70 shrink-0 bg-[#FFFFFF]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0B0B0D] truncate">{u.displayName}</div>
                          <div className="text-xs text-[#53727D] truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0B0B0D]">{u.title || '—'}</div>
                      <div className="text-xs text-[#53727D]">{u.department || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#1E293B] tabular-nums">
                      <div>P: {u.phone || '—'}</div>
                      <div>M: {u.mobile || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {u.groups.map((g) => (
                          <span
                            key={g}
                            className="px-2 py-0.5 rounded bg-[#EBF3F5] border border-[#C2D5DC] text-[#192F60] text-[11px] whitespace-nowrap"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#1E293B]">
                      {[u.city, u.country].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => setEditingUser(structuredClone(u))}
                        className="text-[#53727D] hover:text-[#192F60] cursor-pointer transition-colors"
                        title="Edit user attributes"
                        aria-label={`Edit ${u.displayName}`}
                      >
                        <Edit3 className="w-4 h-4 inline" aria-hidden="true" />
                      </button>
                      <button
                        onClick={async () => {
                          await api.deleteUser(u.id);
                          await onRefresh();
                        }}
                        className="text-[#53727D] hover:text-[#991B1B] cursor-pointer transition-colors"
                        title="Delete user"
                        aria-label={`Delete ${u.displayName}`}
                      >
                        <Trash2 className="w-4 h-4 inline" aria-hidden="true" />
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
            <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">
              Attribute visibility &amp; ZedTwo custom attributes
            </h2>
            <p className="text-xs text-[#53727D] mt-0.5">
              Control which attributes appear in the <b className="text-[#1E293B]">My user info</b> self-service app and whether employees can edit them.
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
            className="flex flex-wrap items-end gap-3 zt-card p-4"
          >
            <div>
              <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                Custom Attribute Key
              </label>
              <input
                value={newAttrKey}
                onChange={(e) => setNewAttrKey(e.target.value)}
                placeholder="e.g. BookingLink"
                className="zt-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">Display Label</label>
              <input
                value={newAttrLabel}
                onChange={(e) => setNewAttrLabel(e.target.value)}
                placeholder="e.g. Booking URL"
                className="zt-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">Default Value</label>
              <input
                value={newAttrDefault}
                onChange={(e) => setNewAttrDefault(e.target.value)}
                placeholder="Optional"
                className="zt-input text-sm"
              />
            </div>
            <button
              type="submit"
              className="zt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> ADD CUSTOM ATTRIBUTE
            </button>
          </form>

          <div className="zt-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="zt-table-head">
                <tr>
                  <th className="py-2.5 px-4">Attribute</th>
                  <th className="py-2.5 px-4">Placeholder tag</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4 text-center">Visible in My user info</th>
                  <th className="py-2.5 px-4 text-center">Editable by user</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C2D5DC]">
                {attributes.map((attr) => (
                  <tr key={attr.key} className="hover:bg-[#EBF3F5]/65 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-[#0B0B0D]">{attr.label}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#155E8A]">{attr.placeholderTag}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                          attr.source === 'codetwo'
                            ? 'bg-[#38A1DB]/15 border border-[#38A1DB] text-[#0B0B0D]'
                            : 'bg-[#EBF3F5] border border-[#C2D5DC] text-[#1E293B]'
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
                        aria-label={`Visible in My user info for ${attr.label}`}
                        className="cursor-pointer accent-[#192F60]"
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
                        aria-label={`Editable by user for ${attr.label}`}
                        className="cursor-pointer accent-[#192F60] disabled:opacity-40"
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
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="font-bold text-base text-[#0B0B0D]">Add Directory User</h3>
              <button
                onClick={() => setCreateOpen(false)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {createError && (
              <div className="p-2.5 rounded-lg bg-[#FEE2E2] border border-[#B91C1C]/40 text-[#991B1B] text-xs font-medium">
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
                className="zt-input"
              />
              <input
                required
                placeholder="Last name"
                value={newUser.lastName}
                onChange={(e) => setNewUser({ ...newUser, lastName: e.target.value })}
                className="zt-input"
              />
              <input
                required
                type="email"
                placeholder="Email (e.g. alex@northwind.io)"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="col-span-2 zt-input"
              />
              <input
                placeholder="Job title"
                value={newUser.title}
                onChange={(e) => setNewUser({ ...newUser, title: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="Department"
                value={newUser.department}
                onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="Phone"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="Mobile"
                value={newUser.mobile}
                onChange={(e) => setNewUser({ ...newUser, mobile: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="City"
                value={newUser.city}
                onChange={(e) => setNewUser({ ...newUser, city: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="Country"
                value={newUser.country}
                onChange={(e) => setNewUser({ ...newUser, country: e.target.value })}
                className="zt-input"
              />
              <input
                placeholder="Groups (comma-separated)"
                value={newUser.groups}
                onChange={(e) => setNewUser({ ...newUser, groups: e.target.value })}
                className="col-span-2 zt-input"
              />
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="zt-btn-secondary px-4 py-1.5 text-xs"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="zt-btn-primary px-4 py-1.5 text-xs"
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
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#C2D5DC] flex items-center justify-between">
              <h3 className="font-bold text-base text-[#0B0B0D]">Edit Attributes &mdash; {editingUser.displayName}</h3>
              <button
                onClick={() => setEditingUser(null)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2 flex items-center gap-4 pb-3 border-b border-[#C2D5DC]">
                <img
                  src={editingUser.photoUrl}
                  alt={editingUser.displayName}
                  className="w-14 h-14 rounded-lg object-cover border border-[#53727D]/70 bg-[#FFFFFF]"
                />
                <div>
                  <label className="zt-btn-secondary inline-block px-3 py-1.5 text-xs cursor-pointer">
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
                  <div className="text-[11px] text-[#53727D] mt-1.5">
                    Used dynamically wherever <code className="font-mono text-[#155E8A]">{'{Photo}'}</code> appears.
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
                  <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">{label}</label>
                  <input
                    value={String(editingUser[field] ?? '')}
                    onChange={(e) => setEditingUser({ ...editingUser, [field]: e.target.value })}
                    className="zt-input w-full text-sm"
                  />
                </div>
              ))}

              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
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
                  className="zt-input w-full text-sm"
                />
              </div>

              {codeTwoAttrs.map((ca) => (
                <div key={ca.key}>
                  <label className="block text-[11px] font-semibold text-[#155E8A] mb-1">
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
                    className="zt-input w-full text-sm"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-[#C2D5DC] flex justify-end gap-2">
              <button
                onClick={() => setEditingUser(null)}
                className="zt-btn-secondary px-4 py-1.5 text-xs"
              >
                CANCEL
              </button>
              <button
                onClick={async () => {
                  await api.updateUser(editingUser.id, editingUser);
                  setEditingUser(null);
                  await onRefresh();
                }}
                className="zt-btn-primary px-4 py-1.5 text-xs"
              >
                SAVE ATTRIBUTES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-lg p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="font-bold text-base text-[#0B0B0D]">Bulk Import Attributes from CSV</h3>
              <button
                onClick={() => setImportOpen(false)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#53727D]">
              Export existing users first to get exact column headers. Use{' '}
              <code className="px-1 py-0.5 rounded bg-[#EBF3F5] border border-[#C2D5DC] font-mono text-[#192F60]">#empty#</code> to clear a value.
            </p>
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#1E293B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={importMode === 'selective'}
                  onChange={() => setImportMode('selective')}
                  className="accent-[#192F60]"
                />
                Selective import (skip blank cells)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={importMode === 'overwrite'}
                  onChange={() => setImportMode('overwrite')}
                  className="accent-[#192F60]"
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
              className="text-xs text-[#1E293B] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#53727D] file:bg-[#EBF3F5] file:text-[#0B0B0D] file:cursor-pointer hover:file:bg-[#DCE8EC]"
            />
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              placeholder="email,title,phone,ZedTwo.Pronouns&#10;david.johnson@northwind.io,VP Marketing,+1 555 0100,he/him"
              className="zt-input w-full p-2.5 font-mono text-xs"
            />
            {importFeedback && <div className="text-xs text-[#166534] font-semibold">{importFeedback}</div>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setImportOpen(false)}
                className="zt-btn-secondary px-4 py-1.5 text-xs"
              >
                CLOSE
              </button>
              <button
                onClick={async () => {
                  const res = await api.importUsersCsv(csvText, importMode);
                  setImportFeedback(`Updated ${res.updatedCount} user(s) successfully.`);
                  await onRefresh();
                }}
                className="zt-btn-primary px-4 py-1.5 text-xs"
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
