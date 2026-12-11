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
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
    const fullName = sampleUser.displayName || `${sampleUser.firstName} ${sampleUser.lastName}`.trim();
    const initials = `${sampleUser.firstName?.[0] || ''}${sampleUser.lastName?.[0] || ''}`.toUpperCase();
    return html
      .replaceAll('{Display name}', fullName)
      .replaceAll('{Full name}', fullName)
      .replaceAll('{Initials}', initials)
      .replaceAll('{First name}', sampleUser.firstName)
      .replaceAll('{Last name}', sampleUser.lastName)
      .replaceAll('{Title}', sampleUser.title)
      .replaceAll('{Department}', sampleUser.department)
      .replaceAll('{Company}', sampleUser.company)
      .replaceAll('{Office}', sampleUser.office)
      .replaceAll('{Fax}', sampleUser.fax)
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
      <div className="p-4 sm:p-6 max-w-4xl space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Access rights</h2>
          <p className="text-xs text-[#53727D] mt-0.5">
            Manage who can create, edit, publish, and reorder signature rules in the Signatures app.
          </p>
        </div>
        <div className="zt-table-wrap">
          <table className="w-full text-left text-xs">
            <thead className="zt-table-head">
              <tr>
                <th className="py-3 px-4">Administrator / User</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C2D5DC]/80">
              {admins.map((a) => (
                <tr key={a.id} className="hover:bg-[#EBF3F5]/65">
                  <td className="py-3 px-4 font-semibold text-[#0B0B0D]">{a.name}</td>
                  <td className="py-3 px-4 font-mono text-[#1E293B]">{a.email}</td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EBF3F5] border border-[#53727D]/55 text-[#192F60] text-xs font-medium">
                      {a.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#53727D]">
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
      <div className="p-4 sm:p-6 max-w-6xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Signature Template Library</h2>
            <p className="text-xs text-[#53727D] mt-0.5">
              Click any template to create a new signature rule pre-loaded with that design in the Ribbon Editor.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#EBF3F5] border border-[#C2D5DC] text-xs font-medium text-[#192F60] tabular-nums">
            {templates.length} templates
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <button
              type="button"
              key={tpl.id}
              onClick={() => onQuickUseTemplate(tpl)}
              className="text-left zt-card p-3.5 hover:border-[#192F60] hover:bg-[#FFFFFF] transition-all cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="font-bold text-sm text-[#0B0B0D] group-hover:text-[#192F60] transition-colors truncate">
                    {tpl.name}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FFFFFF] border border-[#53727D]/55 text-[#192F60] shrink-0">
                    {tpl.category}
                  </span>
                </div>
                <div className="border border-[#53727D]/70 rounded-lg bg-white text-gray-900 h-28 overflow-hidden relative p-1.5 shadow-inner">
                  <div
                    className="origin-top-left scale-[0.42] w-[480px] pointer-events-none"
                    dangerouslySetInnerHTML={{ __html: renderThumbHtml(tpl.html) }}
                  />
                </div>
              </div>
              <div className="mt-2.5 text-xs text-[#53727D] flex items-center justify-between">
                <span className="truncate">{tpl.description}</span>
                <span className="text-[#155E8A] font-semibold shrink-0 ml-2 group-hover:translate-x-0.5 transition-transform">
                  Use &rarr;
                </span>
              </div>
            </button>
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
    <div className="p-4 sm:p-6 max-w-6xl space-y-5">
      {/* Primary Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 zt-card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* + CREATE RULE dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setCreateMenuOpen((v) => !v);
                setMoreMenuOpen(false);
              }}
              aria-expanded={createMenuOpen}
              className="zt-btn-primary py-2.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> CREATE RULE
            </button>
            {createMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setCreateMenuOpen(false)} />
                <div className="absolute left-0 top-11 w-[min(20rem,calc(100vw-5.75rem))] bg-[#FFFFFF] border border-[#53727D]/70 rounded-xl shadow-xl py-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => handleCreateRule('cloud')}
                    className="w-full text-left px-4 py-2.5 hover:bg-[#EBF3F5] cursor-pointer flex items-start gap-3"
                  >
                    <Cloud className="w-4 h-4 text-[#155E8A] mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-[#0B0B0D]">
                        Cloud (server-side) signature
                      </div>
                      <div className="text-[11px] text-[#53727D] mt-0.5">
                        Added after email is sent &ndash; works with all email apps &amp; devices
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateRule('outlook')}
                    className="w-full text-left px-4 py-2.5 hover:bg-[#EBF3F5] cursor-pointer flex items-start gap-3"
                  >
                    <Laptop className="w-4 h-4 text-[#155E8A] mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-[#0B0B0D]">
                        Client (add-in) signature
                      </div>
                      <div className="text-[11px] text-[#53727D] mt-0.5">
                        Added live in desktop, webmail, and mobile compose apps
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateRule('autoresponder')}
                    className="w-full text-left px-4 py-2.5 hover:bg-[#EBF3F5] cursor-pointer flex items-start gap-3"
                  >
                    <Reply className="w-4 h-4 text-[#155E8A] mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-[#0B0B0D]">Autoresponder</div>
                      <div className="text-[11px] text-[#53727D] mt-0.5">
                        Automatically replies to emails sent to individual users or groups
                      </div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setTestModalOpen(true)}
            className="zt-btn-secondary py-2.5"
          >
            <PlayCircle className="w-4 h-4 text-[#155E8A]" aria-hidden="true" /> TEST RULES
          </button>

          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#DCFCE7] text-[#166534] text-[11px] font-medium border border-[#15803D]/40 whitespace-nowrap"
            title="Published rules, templates, and placeholder changes go live immediately in connected mail clients on the next compose window — no Microsoft 365 XML re-upload required."
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
            Live Client Auto-Sync Active
          </span>

          {/* Import/Export overflow */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((v) => !v);
                setCreateMenuOpen(false);
              }}
              aria-expanded={moreMenuOpen}
              aria-label="Import or Export rules"
              className="zt-btn-secondary px-3 py-2.5"
              title="Import / Export rules"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
            {moreMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMoreMenuOpen(false)} />
                <div className="absolute right-0 sm:left-0 sm:right-auto top-11 w-52 max-w-[calc(100vw-2rem)] bg-[#FFFFFF] border border-[#53727D]/70 rounded-xl shadow-xl py-1.5 z-30 text-xs">
                  <label className="flex items-center gap-2 px-3.5 py-2 hover:bg-[#EBF3F5] text-[#0B0B0D] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" /> Import rule(s)
                    <input type="file" accept=".json" className="hidden" onChange={handleImportFile} />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextFile(
                        'zedtwo-rules-export.json',
                        JSON.stringify({ rules }, null, 2),
                        'application/json'
                      );
                      setMoreMenuOpen(false);
                    }}
                    className="w-full text-left flex items-center gap-2 px-3.5 py-2 hover:bg-[#EBF3F5] text-[#0B0B0D] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" /> Export all rules
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <select
            id="rules-density"
            name="density"
            value={density}
            onChange={(e) => setDensity(e.target.value as ViewDensity)}
            aria-label="Row density"
            className="zt-input py-2 text-xs w-auto"
          >
            <option value="Large">View: Large</option>
            <option value="Standard">View: Standard</option>
            <option value="Compact">View: Compact</option>
            <option value="Small">View: Small</option>
          </select>

          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-[#53727D] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="rules-search"
              name="rulesSearch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rules..."
              aria-label="Search rules"
              className="zt-input pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Contextual Selection Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#EBF3F5] border border-[#192F60] text-[#0B0B0D] px-4 py-2.5 rounded-xl flex flex-wrap items-center gap-4 text-xs shadow-md">
          <span className="font-bold pr-3 border-r border-[#53727D]/50 text-[#192F60] tabular-nums">
            {selectedIds.length} selected
          </span>
          {selectedIds.length === 1 && (
            <button
              type="button"
              onClick={() => {
                const target = rules.find((r) => r.id === selectedIds[0]);
                if (target) setEditingRule(target);
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#155E8A] cursor-pointer font-medium"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" /> Edit
            </button>
          )}
          <button
            type="button"
            onClick={handleBulkDelete}
            className="inline-flex items-center gap-1.5 hover:text-[#991B1B] cursor-pointer font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete
          </button>
          <button
            type="button"
            onClick={() => handleBulkPublish(!selectedRules.every((r) => r.published))}
            className="inline-flex items-center gap-1.5 hover:text-[#166534] cursor-pointer font-medium"
          >
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            {selectedRules.every((r) => r.published) ? 'Unpublish' : 'Publish'}
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(
                'zedtwo-selected-rules.json',
                JSON.stringify({ rules: selectedRules }, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 hover:text-[#155E8A] cursor-pointer font-medium"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export
          </button>
          <button
            type="button"
            onClick={handleBulkClone}
            className="inline-flex items-center gap-1.5 hover:text-[#155E8A] cursor-pointer font-medium"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" /> Clone
          </button>
          {selectedRules.some((r) => r.kind !== 'autoresponder') && (
            <button
              type="button"
              onClick={handleBulkConvert}
              className="inline-flex items-center gap-1.5 hover:text-[#155E8A] cursor-pointer font-medium"
            >
              <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" /> Convert
            </button>
          )}
          {selectedIds.length === 1 && (
            <>
              <button
                type="button"
                onClick={() => handleMove(-1)}
                className="inline-flex items-center gap-1 hover:text-[#155E8A] cursor-pointer font-medium"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" /> Move up
              </button>
              <button
                type="button"
                onClick={() => handleMove(1)}
                className="inline-flex items-center gap-1 hover:text-[#155E8A] cursor-pointer font-medium"
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" /> Move down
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
            icon: <Cloud className="w-4 h-4 text-[#192F60]" aria-hidden="true" />,
            disabledHint: '',
          },
          {
            kind: 'outlook' as RuleKind,
            title: 'Client (add-in) signatures',
            icon: <Laptop className="w-4 h-4 text-[#192F60]" aria-hidden="true" />,
            disabledHint: '',
          },
          {
            kind: 'autoresponder' as RuleKind,
            title: 'Autoresponders',
            icon: <Reply className="w-4 h-4 text-[#192F60]" aria-hidden="true" />,
            disabledHint:
              tenant && !tenant.autoresponderEnabled ? '(disabled by administrator)' : '',
          },
        ] as const
      ).map((group) => {
        const list = grouped[group.kind];
        const isOpen = expandedGroups[group.kind];
        return (
          <div key={group.kind} className="zt-card overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setExpandedGroups((prev) => ({ ...prev, [group.kind]: !prev[group.kind] }))
              }
              aria-expanded={isOpen}
              className="w-full flex items-center gap-2.5 px-4 py-3 bg-[#EBF3F5] border-b border-[#C2D5DC] text-left cursor-pointer hover:bg-[#FFFFFF] transition-colors"
            >
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-[#53727D]" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[#53727D]" aria-hidden="true" />
              )}
              {group.icon}
              <span className="font-bold text-sm text-[#0B0B0D]">
                {group.title}{' '}
                <span className="text-[#53727D] font-semibold tabular-nums">({list.length})</span>
              </span>
              {group.disabledHint && (
                <span className="text-xs text-[#53727D] italic">{group.disabledHint}</span>
              )}
            </button>

            {isOpen && (
              <div className="bg-[#FFFFFF]">
                {list.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="zt-table-head">
                          <th className="w-12 py-2.5 pl-3">
                            <input
                              type="checkbox"
                              aria-label={`Select all ${group.title}`}
                              checked={list.length > 0 && list.every((r) => selectedIds.includes(r.id))}
                              onChange={(e) => {
                                const ids = list.map((r) => r.id);
                                setSelectedIds((prev) =>
                                  e.target.checked
                                    ? Array.from(new Set([...prev, ...ids]))
                                    : prev.filter((x) => !ids.includes(x))
                                );
                              }}
                              className="accent-[#192F60]"
                            />
                          </th>
                          {density !== 'Small' && <th className="py-2.5 px-3 w-52">Preview</th>}
                          <th className="py-2.5 px-3">Name</th>
                          <th className="py-2.5 px-3 w-52">Last edited</th>
                          <th className="py-2.5 px-3 w-24 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#C2D5DC]/80">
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
                                checked ? 'bg-[#38A1DB]/12' : 'hover:bg-[#EBF3F5]/65'
                              }`}
                            >
                              <td className={`${rowPad} pl-3 align-middle`}>
                                <div className="flex items-center gap-1.5">
                                  <GripVertical className="w-3.5 h-3.5 text-[#53727D] group-hover:text-[#0B0B0D] cursor-grab" aria-hidden="true" />
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${rule.name}`}
                                    checked={checked}
                                    onChange={() => toggleSelect(rule.id)}
                                    className="accent-[#192F60]"
                                  />
                                </div>
                              </td>
                              {density !== 'Small' && (
                                <td className={`${rowPad} px-3 align-middle`}>
                                  <div
                                    onClick={() => setEditingRule(rule)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setEditingRule(rule);
                                      }
                                    }}
                                    aria-label={`Edit design for ${rule.name}`}
                                    className="sig-thumb-box cursor-pointer hover:border-[#192F60] transition-colors"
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
                                  type="button"
                                  onClick={() => setEditingRule(rule)}
                                  className="font-bold text-sm text-[#0B0B0D] hover:text-[#155E8A] cursor-pointer text-left block transition-colors"
                                >
                                  {rule.name}
                                </button>
                                {density !== 'Small' && rule.description && (
                                  <div className="text-xs text-[#53727D] mt-0.5 line-clamp-1">
                                    {rule.description}
                                  </div>
                                )}
                              </td>
                              <td className={`${rowPad} px-3 text-xs text-[#1E293B] align-middle`}>
                                <div>{new Date(rule.lastEditedAt).toLocaleString()}</div>
                                <div className="text-[#53727D] mt-0.5">by: {rule.lastEditedBy}</div>
                              </td>
                              <td className={`${rowPad} px-3 text-center align-middle`}>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.updateRule(rule.id, { published: !rule.published });
                                    await onRefresh();
                                  }}
                                  aria-label={rule.published ? `Unpublish ${rule.name}` : `Publish ${rule.name}`}
                                  title={rule.published ? 'Published (click to unpublish)' : 'Draft (click to publish)'}
                                  className="cursor-pointer p-1 rounded-full hover:bg-[#EBF3F5] transition-colors"
                                >
                                  {rule.published ? (
                                    <CheckCircle2 className="w-5 h-5 text-[#166534] inline" aria-hidden="true" />
                                  ) : (
                                    <XCircle className="w-5 h-5 text-[#53727D] inline" aria-hidden="true" />
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="px-4 py-3 border-t border-[#C2D5DC] bg-[#F8FBF8]">
                  <button
                    type="button"
                    onClick={() => handleCreateRule(group.kind)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-[#53727D] rounded-lg text-xs text-[#192F60] hover:border-[#192F60] hover:bg-[#EBF3F5] cursor-pointer transition-colors font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Create rule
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
