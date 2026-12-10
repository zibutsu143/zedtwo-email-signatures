import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Edit3,
  GripVertical,
  Laptop,
  MoreHorizontal,
  PlayCircle,
  Plus,
  Reply,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type {
  AdminMember,
  DirectoryUser,
  RuleKind,
  SignatureRule,
  SignatureTemplate,
  Tenant,
} from '../../types/models.ts';
import { downloadTextFile } from '../../utils/clipboard.ts';
import { composeDesignPreviewHtml } from '../../utils/signatureDesign.ts';
import { RuleWizardDrawer } from './RuleWizardDrawer.tsx';
import { TestRulesModal } from './TestRulesModal.tsx';

interface RulesManagerAppProps {
  activeNav: string;
  tenant: Tenant | null;
  rules: SignatureRule[];
  templates: SignatureTemplate[];
  users: DirectoryUser[];
  groups: string[];
  admins: AdminMember[];
  onRefresh: () => Promise<void>;
  onOpenEditor: (rule: SignatureRule, target: 'primary' | 'subsequent') => void;
  onQuickUseTemplate: (tpl: SignatureTemplate) => void;
}

type ViewDensity = 'Large' | 'Standard' | 'Compact' | 'Small';

export const RulesManagerApp: React.FC<RulesManagerAppProps> = ({
  activeNav,
  tenant,
  rules,
  templates,
  users,
  groups,
  admins,
  onRefresh,
  onOpenEditor,
  onQuickUseTemplate,
}) => {
  const [search, setSearch] = useState('');
  const [density, setDensity] = useState<ViewDensity>('Standard');
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingRule, setEditingRule] = useState<SignatureRule | null>(null);

  useEffect(() => {
    setEditingRule((prev) => {
      if (!prev) return null;
      const fresh = rules.find((r) => r.id === prev.id);
      if (!fresh) return prev;
      if (
        fresh.lastEditedAt !== prev.lastEditedAt ||
        fresh.published !== prev.published ||
        fresh.name !== prev.name ||
        fresh.description !== prev.description ||
        JSON.stringify(fresh.design) !== JSON.stringify(prev.design)
      ) {
        return fresh;
      }
      return prev;
    });
  }, [rules]);
  const [draggedRuleId, setDraggedRuleId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<RuleKind, boolean>>({
    cloud: true,
    outlook: true,
    autoresponder: true,
  });

  const filteredRules = useMemo(
    () =>
      rules.filter(
        (r) =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          r.description.toLowerCase().includes(search.toLowerCase())
      ),
    [rules, search]
  );

  const grouped: Record<RuleKind, SignatureRule[]> = {
    cloud: filteredRules.filter((r) => r.kind === 'cloud').sort((a, b) => a.priority - b.priority),
    outlook: filteredRules.filter((r) => r.kind === 'outlook').sort((a, b) => a.priority - b.priority),
    autoresponder: filteredRules
      .filter((r) => r.kind === 'autoresponder')
      .sort((a, b) => a.priority - b.priority),
  };

  const sampleUser = users[0];

  const renderThumbHtml = (html: string) => {
    if (!html) return '<div style="color:#9ca3af;font-size:11px;padding:12px;">No design yet</div>';
    if (!sampleUser) return html;
    return html
      .replaceAll('{First name}', sampleUser.firstName)
      .replaceAll('{Last name}', sampleUser.lastName)
      .replaceAll('{Title}', sampleUser.title)
      .replaceAll('{Department}', sampleUser.department)
      .replaceAll('{Company}', sampleUser.company)
      .replaceAll('{Mobile}', sampleUser.mobile)
      .replaceAll('{Phone}', sampleUser.phone)
      .replaceAll('{E-mail}', sampleUser.email)
      .replaceAll('{Street}', sampleUser.street)
      .replaceAll('{City}', sampleUser.city)
      .replaceAll('{State}', sampleUser.state)
      .replaceAll('{Postal code}', sampleUser.postalCode)
      .replaceAll('{Country}', sampleUser.country)
      .replaceAll('{Web page}', sampleUser.webPage)
      .replaceAll('{Photo}', `<img src="${sampleUser.photoUrl}" width="72" height="72" style="border-radius:4px;" />`)
      .replaceAll('{RT}', '')
      .replaceAll('{/RT}', '');
  };

  const handleCreateRule = async (kind: RuleKind) => {
    setCreateMenuOpen(false);
    const res = await api.createRule({ kind });
    await onRefresh();
    setEditingRule(res.rule);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedRules = rules.filter((r) => selectedIds.includes(r.id));

  const handleBulkDelete = async () => {
    await Promise.all(selectedIds.map((id) => api.deleteRule(id)));
    setSelectedIds([]);
    await onRefresh();
  };

  const handleBulkPublish = async (publish: boolean) => {
    await Promise.all(selectedIds.map((id) => api.updateRule(id, { published: publish })));
    await onRefresh();
  };

  const handleBulkClone = async () => {
    await Promise.all(selectedIds.map((id) => api.cloneRule(id)));
    setSelectedIds([]);
    await onRefresh();
  };

  const handleBulkConvert = async () => {
    for (const r of selectedRules) {
      if (r.kind !== 'autoresponder') {
        await api.convertRule(r.id);
      }
    }
    setSelectedIds([]);
    await onRefresh();
  };

  const handleMove = async (dir: -1 | 1) => {
    if (selectedIds.length !== 1) return;
    const target = rules.find((r) => r.id === selectedIds[0]);
    if (!target) return;
    const siblings = [...grouped[target.kind]];
    const idx = siblings.findIndex((s) => s.id === target.id);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    [siblings[idx], siblings[swapIdx]] = [siblings[swapIdx], siblings[idx]];
    await api.reorderRules(siblings.map((s) => s.id));
    await onRefresh();
  };

  const handleDropReorder = async (targetRule: SignatureRule) => {
    if (!draggedRuleId || draggedRuleId === targetRule.id) return;
    const dragged = rules.find((r) => r.id === draggedRuleId);
    if (!dragged || dragged.kind !== targetRule.kind) return;
    const siblings = grouped[targetRule.kind].filter((r) => r.id !== dragged.id);
    const targetIdx = siblings.findIndex((r) => r.id === targetRule.id);
    siblings.splice(targetIdx, 0, dragged);
    await api.reorderRules(siblings.map((s) => s.id));
    setDraggedRuleId(null);
    await onRefresh();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = JSON.parse(text) as { rules?: SignatureRule[] } | SignatureRule[];
    const list = Array.isArray(parsed) ? parsed : parsed.rules ?? [];
    if (list.length > 0) {
      await api.importRules(list);
      await onRefresh();
    }
    setMoreMenuOpen(false);
  };

  if (activeNav === 'access') {
    return (
      <div className="p-6 max-w-4xl space-y-4">
        <h2 className="text-lg font-bold text-[#111827]">Access rights</h2>
        <p className="text-sm text-gray-600">
          Manage who can create, edit, publish, and reorder signature rules in the Signatures app.
        </p>
        <div className="border border-gray-200 rounded-md overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500">
              <tr>
                <th className="py-2.5 px-4">Administrator / User</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-semibold">{a.name}</td>
                  <td className="py-3 px-4 text-gray-600">{a.email}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                      {a.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-gray-500">
                    {a.isGlobalAdmin || a.allowedRuleIds.length === 0
                      ? 'All rules (Tenant-wide)'
                      : `${a.allowedRuleIds.length} scoped rule(s)`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeNav === 'templates') {
    return (
      <div className="p-6 max-w-6xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">Signature Template Library</h2>
            <p className="text-xs text-gray-500">
              Click any template to create a new signature rule pre-loaded with that design in the Ribbon Editor.
            </p>
          </div>
          <span className="text-xs text-gray-500">{templates.length} templates</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              onClick={() => onQuickUseTemplate(tpl)}
              className="border border-gray-200 rounded-lg p-3 hover:border-[#2563eb] hover:shadow-md transition-all cursor-pointer bg-white flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-[#111827]">{tpl.name}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                    {tpl.category}
                  </span>
                </div>
                <div className="border border-gray-100 rounded bg-white h-28 overflow-hidden relative p-1.5">
                  <div
                    className="origin-top-left scale-[0.42] w-[480px] pointer-events-none"
                    dangerouslySetInnerHTML={{ __html: renderThumbHtml(tpl.html) }}
                  />
                </div>
              </div>
              <div className="mt-2 text-xs text-gray-500 flex items-center justify-between">
                <span className="truncate">{tpl.description}</span>
                <span className="text-[#2563eb] font-semibold shrink-0 ml-2">Use &rarr;</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const rowPad =
    density === 'Large'
      ? 'py-4'
      : density === 'Compact'
      ? 'py-1.5'
      : density === 'Small'
      ? 'py-1'
      : 'py-3';

  return (
    <div className="p-6 max-w-6xl space-y-4">
      {/* Primary Toolbar matching CodeTwo Signatures */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {/* + CREATE RULE dropdown */}
          <div className="relative">
            <button
              onClick={() => setCreateMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-4 py-2.5 rounded shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" /> CREATE RULE
            </button>
            {createMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setCreateMenuOpen(false)} />
                <div className="absolute left-0 top-11 w-80 bg-white border border-gray-200 rounded-md shadow-xl py-1.5 z-30">
                  <button
                    onClick={() => handleCreateRule('cloud')}
                    className="w-full text-left px-4 py-2.5 hover:bg-blue-50/60 cursor-pointer flex items-start gap-3"
                  >
                    <Cloud className="w-4 h-4 text-[#2563eb] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">
                        Cloud (server-side) signature
                      </div>
                      <div className="text-xs text-gray-500">
                        Added after email is sent &ndash; works with all email apps &amp; devices
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => handleCreateRule('outlook')}
                    className="w-full text-left px-4 py-2.5 hover:bg-blue-50/60 cursor-pointer flex items-start gap-3"
                  >
                    <Laptop className="w-4 h-4 text-[#2563eb] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">
                        Client (add-in) signature
                      </div>
                      <div className="text-xs text-gray-500">
                        Added live in desktop, webmail, and mobile compose apps
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => handleCreateRule('autoresponder')}
                    className="w-full text-left px-4 py-2.5 hover:bg-blue-50/60 cursor-pointer flex items-start gap-3"
                  >
                    <Reply className="w-4 h-4 text-[#2563eb] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">Autoresponder</div>
                      <div className="text-xs text-gray-500">
                        Automatically replies to emails sent to individual users or groups
                      </div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setTestModalOpen(true)}
            className="inline-flex items-center gap-1.5 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 text-xs font-semibold px-4 py-2.5 rounded cursor-pointer"
          >
            <PlayCircle className="w-4 h-4" /> TEST RULES
          </button>

          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b0e14] text-white text-[11px] font-medium border border-[#2563eb]/60"
            title="Published rules, templates, and placeholder changes go live immediately in connected mail clients on the next compose window — no Microsoft 365 XML re-upload required."
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#3b82f6]" />
            Live Client Auto-Sync Active
          </span>

          {/* ... Import/Export overflow */}
          <div className="relative">
            <button
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-3 py-2.5 rounded cursor-pointer"
              title="Import / Export rules"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {moreMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMoreMenuOpen(false)} />
                <div className="absolute left-0 top-11 w-48 bg-white border border-gray-200 rounded shadow-lg py-1 z-30 text-xs">
                  <label className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Import rule(s)
                    <input type="file" accept=".json" className="hidden" onChange={handleImportFile} />
                  </label>
                  <button
                    onClick={() => {
                      downloadTextFile(
                        'zedtwo-rules-export.json',
                        JSON.stringify({ rules }, null, 2),
                        'application/json'
                      );
                      setMoreMenuOpen(false);
                    }}
                    className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export all rules
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={density}
            onChange={(e) => setDensity(e.target.value as ViewDensity)}
            className="px-3 py-2 text-xs border border-gray-300 rounded bg-white text-gray-700"
          >
            <option value="Large">View: Large</option>
            <option value="Standard">View: Standard</option>
            <option value="Compact">View: Compact</option>
            <option value="Small">View: Small</option>
          </select>

          <div className="relative w-60">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rules"
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded"
            />
          </div>
        </div>
      </div>

      {/* Contextual Dark Selection Bar matching screenshot */}
      {selectedIds.length > 0 && (
        <div className="bg-[#0b0e14] text-white px-4 py-2 rounded flex flex-wrap items-center gap-4 text-xs shadow-sm">
          <span className="font-semibold pr-3 border-r border-gray-600">
            {selectedIds.length} selected
          </span>
          {selectedIds.length === 1 && (
            <button
              onClick={() => {
                const target = rules.find((r) => r.id === selectedIds[0]);
                if (target) setEditingRule(target);
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#60a5fa] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          <button
            onClick={handleBulkDelete}
            className="inline-flex items-center gap-1.5 hover:text-red-400 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          <button
            onClick={() => handleBulkPublish(!selectedRules.every((r) => r.published))}
            className="inline-flex items-center gap-1.5 hover:text-emerald-400 cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5" />
            {selectedRules.every((r) => r.published) ? 'Unpublish' : 'Publish'}
          </button>
          <button
            onClick={() => {
              downloadTextFile(
                'zedtwo-selected-rules.json',
                JSON.stringify({ rules: selectedRules }, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 hover:text-[#60a5fa] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            onClick={handleBulkClone}
            className="inline-flex items-center gap-1.5 hover:text-[#60a5fa] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Clone
          </button>
          {selectedRules.some((r) => r.kind !== 'autoresponder') && (
            <button
              onClick={handleBulkConvert}
              className="inline-flex items-center gap-1.5 hover:text-[#60a5fa] cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" /> Convert
            </button>
          )}
          {selectedIds.length === 1 && (
            <>
              <button
                onClick={() => handleMove(-1)}
                className="inline-flex items-center gap-1 hover:text-[#60a5fa] cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" /> Move up
              </button>
              <button
                onClick={() => handleMove(1)}
                className="inline-flex items-center gap-1 hover:text-[#60a5fa] cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" /> Move down
              </button>
            </>
          )}
        </div>
      )}

      {/* Three Collapsible Rule Accordions */}
      {(
        [
          {
            kind: 'cloud' as RuleKind,
            title: 'Cloud (server-side) signatures',
            icon: <Cloud className="w-4 h-4 text-gray-500" />,
            disabledHint: '',
          },
          {
            kind: 'outlook' as RuleKind,
            title: 'Client (add-in) signatures',
            icon: <Laptop className="w-4 h-4 text-gray-500" />,
            disabledHint: '',
          },
          {
            kind: 'autoresponder' as RuleKind,
            title: 'Autoresponders',
            icon: <Reply className="w-4 h-4 text-gray-500" />,
            disabledHint:
              tenant && !tenant.autoresponderEnabled ? '(disabled by administrator)' : '',
          },
        ] as const
      ).map((group) => {
        const list = grouped[group.kind];
        const isOpen = expandedGroups[group.kind];
        return (
          <div key={group.kind} className="space-y-1">
            <button
              onClick={() =>
                setExpandedGroups((prev) => ({ ...prev, [group.kind]: !prev[group.kind] }))
              }
              className="w-full flex items-center gap-2.5 py-2 border-b border-[#2563eb]/50 text-left cursor-pointer"
            >
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
              {group.icon}
              <span className="font-bold text-sm text-[#111827]">
                {group.title} ({list.length})
              </span>
              {group.disabledHint && (
                <span className="text-xs text-gray-400 italic">{group.disabledHint}</span>
              )}
            </button>

            {isOpen && (
              <div className="bg-white">
                {list.length > 0 && (
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="text-xs text-gray-500 border-b border-gray-200">
                        <th className="w-12 py-2 pl-2">
                          <input
                            type="checkbox"
                            checked={list.length > 0 && list.every((r) => selectedIds.includes(r.id))}
                            onChange={(e) => {
                              const ids = list.map((r) => r.id);
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, ...ids]))
                                  : prev.filter((x) => !ids.includes(x))
                              );
                            }}
                          />
                        </th>
                        {density !== 'Small' && <th className="py-2 px-3 w-48">Preview</th>}
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3 w-52">Last edited</th>
                        <th className="py-2 px-3 w-20 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {list.map((rule) => {
                        const checked = selectedIds.includes(rule.id);
                        return (
                          <tr
                            key={rule.id}
                            draggable
                            onDragStart={() => setDraggedRuleId(rule.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropReorder(rule)}
                            className={`group transition-colors ${
                              checked ? 'bg-[#dbeafe]/50' : 'hover:bg-gray-50'
                            }`}
                          >
                            <td className={`${rowPad} pl-2 align-middle`}>
                              <div className="flex items-center gap-1">
                                <GripVertical className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-500 cursor-grab" />
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelect(rule.id)}
                                />
                              </div>
                            </td>
                            {density !== 'Small' && (
                              <td className={`${rowPad} px-3 align-middle`}>
                                <div
                                  onClick={() => setEditingRule(rule)}
                                  className="sig-thumb-box cursor-pointer hover:border-[#2563eb]"
                                >
                                  <div
                                    className="sig-thumb-inner"
                                    dangerouslySetInnerHTML={{
                                      __html: renderThumbHtml(composeDesignPreviewHtml(rule.design, 'primary')),
                                    }}
                                  />
                                </div>
                              </td>
                            )}
                            <td className={`${rowPad} px-3 align-middle`}>
                              <button
                                onClick={() => setEditingRule(rule)}
                                className="font-bold text-[#111827] hover:text-[#2563eb] cursor-pointer text-left block"
                              >
                                {rule.name}
                              </button>
                              {density !== 'Small' && rule.description && (
                                <div className="text-xs text-gray-500 mt-0.5 line-clamp-1">
                                  {rule.description}
                                </div>
                              )}
                            </td>
                            <td className={`${rowPad} px-3 text-xs text-gray-600 align-middle`}>
                              <div>{new Date(rule.lastEditedAt).toLocaleString()}</div>
                              <div className="text-gray-400">by: {rule.lastEditedBy}</div>
                            </td>
                            <td className={`${rowPad} px-3 text-center align-middle`}>
                              <button
                                onClick={async () => {
                                  await api.updateRule(rule.id, { published: !rule.published });
                                  await onRefresh();
                                }}
                                title={rule.published ? 'Published (click to unpublish)' : 'Draft (click to publish)'}
                                className="cursor-pointer"
                              >
                                {rule.published ? (
                                  <CheckCircle2 className="w-5 h-5 text-emerald-500 inline" />
                                ) : (
                                  <XCircle className="w-5 h-5 text-gray-400 inline" />
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                <div className="pt-2 pb-3">
                  <button
                    onClick={() => handleCreateRule(group.kind)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-gray-300 rounded text-xs text-gray-600 hover:border-[#2563eb] hover:text-[#2563eb] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create rule
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Rule Configuration Slide-over Drawer */}
      {editingRule && (
        <RuleWizardDrawer
          rule={editingRule}
          users={users}
          groups={groups}
          onClose={() => setEditingRule(null)}
          onSave={async (updated, publish) => {
            const payload =
              typeof publish === 'boolean' ? { ...updated, published: publish } : updated;
            await api.updateRule(updated.id, payload);
            await onRefresh();
            setEditingRule(null);
          }}
          onOpenEditor={(r, target) => {
            setEditingRule(r);
            onOpenEditor(r, target);
          }}
        />
      )}

      {/* Test Rules Simulator Modal */}
      {testModalOpen && (
        <TestRulesModal tenant={tenant} users={users} onClose={() => setTestModalOpen(false)} />
      )}
    </div>
  );
};
