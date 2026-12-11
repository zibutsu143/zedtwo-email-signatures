import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Calendar,
  Code2,
  Eye,
  FileText,
  Image as ImageIcon,
  Italic,
  LayoutGrid,
  Link2,
  MessageSquare,
  Redo2,
  RemoveFormatting,
  Save,
  Share2,
  SmilePlus,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  UserCircle2,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type {
  AttributeConfig,
  ConditionalPlaceholder,
  DirectoryUser,
  SectionRepeatMode,
  SignaturePosition,
  SignatureRule,
  SignatureTemplate,
  Survey,
} from '../../types/models.ts';
import { downloadTextFile } from '../../utils/clipboard.ts';
import {
  ConditionalManagerModal,
  EmailPreviewModal,
  HtmlSourceModal,
  InsertLinkModal,
  InsertMeetingModal,
  InsertPictureModal,
  InsertSocialModal,
  InsertSurveyModal,
} from './EditorDialogs.tsx';
import { TemplateLibraryModal } from './TemplateLibraryModal.tsx';

interface SignatureEditorModalProps {
  rule: SignatureRule;
  target: 'primary' | 'subsequent';
  templates: SignatureTemplate[];
  users: DirectoryUser[];
  attributes: AttributeConfig[];
  conditionals: ConditionalPlaceholder[];
  surveys: Survey[];
  onRefreshTemplates: () => Promise<void>;
  onRefreshConditionals: () => Promise<void>;
  onApply: (updatedRule: SignatureRule) => Promise<void>;
  onClose: () => void;
}

type RibbonTab = 'main' | 'layout' | 'formatting' | 'table' | 'placeholder';
type ActiveSection = 'signature' | 'header' | 'leftBanner' | 'rightBanner';

export const SignatureEditorModal: React.FC<SignatureEditorModalProps> = ({
  rule,
  target,
  templates,
  users,
  attributes,
  conditionals,
  surveys,
  onRefreshTemplates,
  onRefreshConditionals,
  onApply,
  onClose,
}) => {
  const [draftRule, setDraftRule] = useState<SignatureRule>(() => structuredClone(rule));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RibbonTab>('main');
  const [activeSection, setActiveSection] = useState<ActiveSection>('signature');
  const [formatMode, setFormatMode] = useState<'html' | 'plain'>('html');
  const [showSampleThread, setShowSampleThread] = useState(false);

  const initialHtml =
    target === 'subsequent' ? rule.design.subsequentHtml : rule.design.primaryHtml;
  const initialPlain =
    target === 'subsequent' ? rule.design.subsequentPlainText : rule.design.primaryPlainText;

  const [htmlState, setHtmlState] = useState(initialHtml || '');
  const [plainState, setPlainState] = useState(initialPlain || '');
  const [plainManuallyEdited, setPlainManuallyEdited] = useState(false);
  const [history, setHistory] = useState<string[]>([initialHtml || '']);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Dialog states
  const [templatesOpen, setTemplatesOpen] = useState(!initialHtml);
  const [ribbonMenu, setRibbonMenu] = useState<{
    kind: 'template' | 'placeholder' | 'customAttrs';
    top: number;
    left: number;
  } | null>(null);
  const toggleRibbonMenu = (
    kind: 'template' | 'placeholder' | 'customAttrs',
    btnEl: HTMLElement,
    widthPx: number
  ) => {
    setRibbonMenu((prev) => {
      if (prev?.kind === kind) return null;
      const rect = btnEl.getBoundingClientRect();
      return {
        kind,
        top: Math.min(rect.bottom + 6, window.innerHeight - 280),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - widthPx - 12)),
      };
    });
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRibbonMenu(null);
    };
    const closeMenu = () => setRibbonMenu(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeMenu);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeMenu);
    };
  }, []);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [picOpen, setPicOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [condOpen, setCondOpen] = useState(false);
  const [saveTplPrompt, setSaveTplPrompt] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableRows, setTableRows] = useState(2);
  const [tableCols, setTableCols] = useState(2);
  const [snippetOpen, setSnippetOpen] = useState(false);
  const [snippetCode, setSnippetCode] = useState('');

  // Formatting & Table controls state
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState('10pt');
  const [textColor, setTextColor] = useState('#1f2937');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [cellWidthPx, setCellWidthPx] = useState(140);
  const [cellPaddingPx, setCellPaddingPx] = useState(6);
  const [cellShade, setCellShade] = useState('#f8fafc');
  const [marginTopPt, setMarginTopPt] = useState(0.1);
  const [marginBottomPt, setMarginBottomPt] = useState(0.1);
  const [lineSpacing, setLineSpacing] = useState(1.25);

  const canvasRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const selectedCellRef = useRef<HTMLTableCellElement | null>(null);
  const [inTable, setInTable] = useState(false);

  const setCanvasHtmlImperative = (nextHtml: string, pushHistory = true) => {
    setHtmlState(nextHtml);
    if (canvasRef.current && formatMode === 'html') {
      canvasRef.current.innerHTML = nextHtml || '<p><br/></p>';
    }
    if (pushHistory) {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const updated = [...sliced, nextHtml];
        setHistoryIdx(updated.length - 1);
        return updated;
      });
    }
    syncHtmlIntoSection(nextHtml);
  };

  const syncHtmlIntoSection = (nextHtml: string) => {
    setDraftRule((prev) => {
      const next = structuredClone(prev);
      if (activeSection === 'signature') {
        if (target === 'subsequent') next.design.subsequentHtml = nextHtml;
        else next.design.primaryHtml = nextHtml;
      } else if (activeSection === 'header') {
        next.design.headerHtml = nextHtml;
      } else if (activeSection === 'leftBanner') {
        next.design.leftBannerHtml = nextHtml;
      } else if (activeSection === 'rightBanner') {
        next.design.rightBannerHtml = nextHtml;
      }
      return next;
    });
  };

  const switchSection = (sec: ActiveSection) => {
    // Capture current HTML first
    const curHtml = canvasRef.current ? canvasRef.current.innerHTML : htmlState;
    syncHtmlIntoSection(curHtml);
    setActiveSection(sec);
    let nextHtml = '';
    if (sec === 'signature') {
      nextHtml = target === 'subsequent' ? draftRule.design.subsequentHtml : draftRule.design.primaryHtml;
    } else if (sec === 'header') {
      nextHtml =
        draftRule.design.headerHtml ||
        '<p style="font-family:Arial,sans-serif;font-size:9pt;color:#1e40af;background:#eff6ff;padding:8px 12px;border-radius:4px;">Announcement header banner &mdash; edit or link here</p>';
    } else if (sec === 'leftBanner') {
      nextHtml =
        draftRule.design.leftBannerHtml ||
        '<p style="font-family:Arial,sans-serif;font-size:8.5pt;background:#f8fafc;border:1px solid #cbd5e1;padding:10px;">Left vertical campaign banner</p>';
    } else if (sec === 'rightBanner') {
      nextHtml =
        draftRule.design.rightBannerHtml ||
        '<p style="font-family:Arial,sans-serif;font-size:8.5pt;background:#f8fafc;border:1px solid #cbd5e1;padding:10px;">Right vertical campaign banner</p>';
    }
    setHtmlState(nextHtml);
    setTimeout(() => {
      if (canvasRef.current) canvasRef.current.innerHTML = nextHtml || '<p><br/></p>';
    }, 0);
  };

  useEffect(() => {
    if (canvasRef.current && formatMode === 'html') {
      canvasRef.current.innerHTML = htmlState || '<p>Click here to start designing your email signature</p>';
    }
  }, [formatMode]);

  const captureSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !canvasRef.current) return;
    const range = sel.getRangeAt(0);
    if (canvasRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
      let node: Node | null = range.startContainer;
      let foundCell: HTMLTableCellElement | null = null;
      while (node && node !== canvasRef.current) {
        if (node instanceof HTMLTableCellElement) {
          foundCell = node;
          break;
        }
        node = node.parentNode;
      }
      canvasRef.current.querySelectorAll('td.selected-cell').forEach((el) => el.classList.remove('selected-cell'));
      if (foundCell) {
        foundCell.classList.add('selected-cell');
        selectedCellRef.current = foundCell;
        setInTable(true);
      } else {
        selectedCellRef.current = null;
        setInTable(false);
      }
    }
  };

  const restoreSelectionAndInsertHtml = (snippet: string) => {
    if (formatMode === 'plain') {
      setPlainState((p) => `${p}${snippet.replace(/<[^>]+>/g, '')}`);
      return;
    }
    if (!canvasRef.current) return;
    canvasRef.current.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && canvasRef.current.contains(savedRangeRef.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    document.execCommand('insertHTML', false, snippet);
    const updated = canvasRef.current.innerHTML;
    setHtmlState(updated);
    syncHtmlIntoSection(updated);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      const next = [...sliced, updated];
      setHistoryIdx(next.length - 1);
      return next;
    });
  };

  const execFormat = (command: string, value?: string) => {
    if (!canvasRef.current || formatMode !== 'html') return;
    canvasRef.current.focus();
    document.execCommand(command, false, value);
    const updated = canvasRef.current.innerHTML;
    setHtmlState(updated);
    syncHtmlIntoSection(updated);
  };

  const wrapSelectionWithRT = () => {
    const sel = window.getSelection();
    const selectedText = sel?.toString() ?? '';
    if (selectedText) {
      restoreSelectionAndInsertHtml(`{RT}${selectedText}{/RT}`);
    } else {
      restoreSelectionAndInsertHtml(`{RT}Label: {Mobile}{/RT}`);
    }
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const prevIdx = historyIdx - 1;
    setHistoryIdx(prevIdx);
    const val = history[prevIdx];
    setHtmlState(val);
    if (canvasRef.current) canvasRef.current.innerHTML = val;
    syncHtmlIntoSection(val);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    const val = history[nextIdx];
    setHtmlState(val);
    if (canvasRef.current) canvasRef.current.innerHTML = val;
    syncHtmlIntoSection(val);
  };

  const handleTableAction = (action: string) => {
    const cell = selectedCellRef.current;
    if (!cell || !canvasRef.current) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest('table');
    if (!row || !table) return;
    const cellIndex = cell.cellIndex;

    if (action === 'insert_above' || action === 'insert_below') {
      const newRow = table.insertRow(action === 'insert_above' ? row.rowIndex : row.rowIndex + 1);
      for (let i = 0; i < row.cells.length; i += 1) {
        const td = newRow.insertCell();
        td.style.padding = `${cellPaddingPx}px`;
        td.innerHTML = '&nbsp;';
      }
    } else if (action === 'insert_left' || action === 'insert_right') {
      const insertAt = action === 'insert_left' ? cellIndex : cellIndex + 1;
      for (const r of Array.from(table.rows)) {
        const td = r.insertCell(Math.min(insertAt, r.cells.length));
        td.style.padding = `${cellPaddingPx}px`;
        td.innerHTML = '&nbsp;';
      }
    } else if (action === 'delete_row') {
      if (table.rows.length > 1) row.remove();
    } else if (action === 'delete_col') {
      for (const r of Array.from(table.rows)) {
        if (r.cells.length > 1 && r.cells[cellIndex]) r.deleteCell(cellIndex);
      }
    } else if (action === 'delete_table') {
      table.remove();
      selectedCellRef.current = null;
      setInTable(false);
    } else if (action === 'set_width') {
      cell.style.width = `${cellWidthPx}px`;
    } else if (action === 'set_padding') {
      cell.style.padding = `${cellPaddingPx}px`;
    } else if (action === 'set_shade') {
      cell.style.backgroundColor = cellShade;
    } else if (action === 'toggle_cell_border') {
      cell.style.border = cell.style.border ? '' : '1px solid #cbd5e1';
    } else if (action === 'toggle_table_border') {
      table.style.border = table.style.border ? '' : '1px solid #94a3b8';
    } else if (action.startsWith('align_')) {
      const [, vAlign, hAlign] = action.split('_');
      cell.style.verticalAlign = vAlign;
      cell.style.textAlign = hAlign;
    }

    const updated = canvasRef.current.innerHTML;
    setHtmlState(updated);
    syncHtmlIntoSection(updated);
  };

  const handleSaveAndApply = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    const cleanDomHtml = (() => {
      if (!canvasRef.current) return htmlState;
      const clone = canvasRef.current.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.selected-cell').forEach((el) => el.classList.remove('selected-cell'));
      return clone.innerHTML;
    })();

    const nextRule = structuredClone(draftRule);
    if (activeSection === 'signature') {
      let resolvedPlain = plainState;
      if (!plainManuallyEdited && cleanDomHtml !== initialHtml) {
        try {
          const converted = await api.htmlToText(cleanDomHtml);
          if (typeof converted.plainText === 'string') resolvedPlain = converted.plainText;
        } catch {
          resolvedPlain = cleanDomHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        }
      }
      if (target === 'subsequent') {
        nextRule.design.subsequentHtml = cleanDomHtml;
        nextRule.design.subsequentPlainText = resolvedPlain;
      } else {
        nextRule.design.primaryHtml = cleanDomHtml;
        nextRule.design.primaryPlainText = resolvedPlain;
      }
    } else if (activeSection === 'header') {
      nextRule.design.headerHtml = cleanDomHtml;
    } else if (activeSection === 'leftBanner') {
      nextRule.design.leftBannerHtml = cleanDomHtml;
    } else if (activeSection === 'rightBanner') {
      nextRule.design.rightBannerHtml = cleanDomHtml;
    }

    try {
      await onApply(nextRule);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save signature changes.');
    } finally {
      setSaving(false);
    }
  };

  const senderPlaceholders = [
    'First name',
    'Last name',
    'Display name',
    'Initials',
    'Title',
    'Department',
    'Company',
    'Office',
    'E-mail',
    'E-mail as link',
    'Phone',
    'Phone as link',
    'Mobile',
    'Mobile as link',
    'Fax',
    'Street',
    'City',
    'State',
    'Postal code',
    'Country',
    'Web page',
    'Web page as link',
    'Photo',
    'CustomAttribute1',
    'CustomAttribute2',
  ];

  const customCodeTwoAttrs = attributes.filter((a) => a.source === 'codetwo');

  return (
    <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[60] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-[#F8FBF8] border border-[#53727D]/70 w-full h-full max-w-[1440px] max-h-[94vh] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#0B0B0D]">
        {/* Top Washi Ribbon Titlebar */}
        <div className="h-11 bg-[#FFFFFF] border-b border-[#C2D5DC] text-[#0B0B0D] px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveAndApply}
              disabled={saving}
              title="Apply & Save Signature"
              className="px-3 py-1.5 rounded-md bg-[#192F60] hover:bg-[#234182] text-[#F8FBF8] disabled:opacity-50 cursor-pointer flex items-center gap-1.5 text-xs font-bold shadow-sm transition-colors"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Apply & Save'}
            </button>
            <div className="h-4 w-px bg-[#C2D5DC] mx-1" />
            <button
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              className="p-1.5 rounded-md hover:bg-[#EBF3F5] text-[#1E293B] disabled:opacity-35 cursor-pointer transition-colors"
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={handleRedo}
              disabled={historyIdx >= history.length - 1}
              className="p-1.5 rounded-md hover:bg-[#EBF3F5] text-[#1E293B] disabled:opacity-35 cursor-pointer transition-colors"
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="text-xs font-semibold text-[#1E293B] truncate">
            Signature Studio &mdash; {draftRule.name}{' '}
            <span className="ml-1.5 px-2 py-0.5 rounded bg-[#EBF3F5] border border-[#53727D]/60 text-[10px] font-mono text-[#192F60]">
              {activeSection}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[#EBF3F5] text-[#53727D] hover:text-[#0B0B0D] cursor-pointer transition-colors"
            title="Close without saving"
            aria-label="Close without saving"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Ribbon Tab Strip */}
        {saveError && (
          <div className="bg-[#FEE2E2] border-b border-[#B91C1C]/40 px-4 py-1.5 text-xs text-[#991B1B] flex items-center justify-between shrink-0">
            <span>{saveError}</span>
            <button onClick={() => setSaveError(null)} className="text-[#991B1B] hover:text-[#0B0B0D] font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
        <div className="bg-[#FFFFFF] border-b border-[#C2D5DC] px-4 flex items-center gap-5 text-[13px] shrink-0">
          {(
            [
              { id: 'main', label: 'Main' },
              { id: 'layout', label: 'Email layout' },
              { id: 'formatting', label: 'Formatting' },
              { id: 'table', label: inTable ? 'Table layout *' : 'Table layout' },
              { id: 'placeholder', label: 'Placeholder' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setActiveTab(t.id);
                setRibbonMenu(null);
              }}
              className={`py-2.5 px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === t.id
                  ? 'border-[#192F60] font-semibold text-[#192F60]'
                  : 'border-transparent text-[#53727D] hover:text-[#0B0B0D]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Ribbon Toolbar Groups */}
        <div className="bg-[#EBF3F5] border-b border-[#C2D5DC] px-2.5 py-1.5 flex items-stretch gap-1.5 overflow-x-auto shrink-0 text-[11px] text-[#1E293B]">
          {activeTab === 'main' && (
            <>
              {/* Template Group */}
              <div className="flex flex-col justify-between pr-1.5 border-r border-[#C2D5DC] relative">
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={(e) => toggleRibbonMenu('template', e.currentTarget, 224)}
                    aria-expanded={ribbonMenu?.kind === 'template'}
                    className="flex flex-col items-center px-1.5 py-1 rounded-md hover:bg-[#DCE8EC] hover:text-[#0B0B0D] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <LayoutGrid className="w-5 h-5 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Templates &#9662;</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Template</div>
              </div>

              {/* Format Group */}
              <div className="flex flex-col justify-between pr-1.5 border-r border-[#C2D5DC]">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setFormatMode('html')}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      formatMode === 'html'
                        ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border border-transparent hover:bg-[#DCE8EC]'
                    }`}
                  >
                    <span className="text-sm font-bold leading-5">Aa</span>
                    <span>HTML</span>
                  </button>
                  <button
                    onClick={() => setFormatMode('plain')}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      formatMode === 'plain'
                        ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border border-transparent hover:bg-[#DCE8EC]'
                    }`}
                  >
                    <FileText className="w-4 h-4 mb-0.5" aria-hidden="true" />
                    <span>Plain text</span>
                  </button>
                  <button
                    onClick={async () => {
                      const cur = canvasRef.current?.innerHTML || htmlState;
                      const res = await api.htmlToText(cur);
                      setPlainState(res.plainText);
                      setPlainManuallyEdited(true);
                      setFormatMode('plain');
                    }}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors"
                    title="Convert HTML signature to Plain text"
                  >
                    <span className="text-xs font-semibold text-[#155E8A] leading-5">&rarr; TXT</span>
                    <span>HTML to plain</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Format</div>
              </div>

              {/* View Group */}
              <div className="flex flex-col justify-between pr-2 border-r border-[#C2D5DC]">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPreviewOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors"
                  >
                    <Eye className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Signature preview</span>
                  </button>
                  <button
                    onClick={() => setSourceOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors"
                  >
                    <Code2 className="w-4 h-4 text-[#1E293B] mb-0.5" aria-hidden="true" />
                    <span>HTML source</span>
                  </button>
                  <button
                    onClick={() => setShowSampleThread((v) => !v)}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      showSampleThread
                        ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border border-transparent hover:bg-[#DCE8EC]'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 mb-0.5" aria-hidden="true" />
                    <span>Sample thread</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">View</div>
              </div>

              {/* Font Group */}
              <div className="flex flex-col justify-between pr-2 border-r border-[#C2D5DC]">
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <select
                      value={fontFamily}
                      onChange={(e) => {
                        setFontFamily(e.target.value);
                        execFormat('fontName', e.target.value);
                      }}
                      aria-label="Font family"
                      className="px-1.5 py-0.5 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] text-[11px]"
                    >
                      <option>Arial</option>
                      <option>Segoe UI</option>
                      <option>Georgia</option>
                      <option>Verdana</option>
                      <option>Tahoma</option>
                      <option>Courier New</option>
                    </select>
                    <select
                      value={fontSize}
                      onChange={(e) => {
                        setFontSize(e.target.value);
                        const map: Record<string, string> = {
                          '8pt': '1',
                          '10pt': '2',
                          '12pt': '3',
                          '14pt': '4',
                          '18pt': '5',
                        };
                        execFormat('fontSize', map[e.target.value] || '2');
                      }}
                      aria-label="Font size"
                      className="px-1.5 py-0.5 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] text-[11px]"
                    >
                      <option>8pt</option>
                      <option>10pt</option>
                      <option>12pt</option>
                      <option>14pt</option>
                      <option>18pt</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button onClick={() => execFormat('bold')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Bold" aria-label="Bold">
                      <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('italic')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Italic" aria-label="Italic">
                      <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('underline')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Underline" aria-label="Underline">
                      <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('strikeThrough')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Strikethrough" aria-label="Strikethrough">
                      <Strikethrough className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('removeFormat')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Clear formatting" aria-label="Clear formatting">
                      <RemoveFormatting className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => {
                        setTextColor(e.target.value);
                        execFormat('foreColor', e.target.value);
                      }}
                      title="Text color"
                      aria-label="Text color"
                      className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                    />
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => {
                        setBgColor(e.target.value);
                        execFormat('hiliteColor', e.target.value);
                      }}
                      title="Highlight color"
                      aria-label="Highlight color"
                      className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Font</div>
              </div>

              {/* Alignment Group */}
              <div className="flex flex-col justify-between pr-2 border-r border-[#C2D5DC]">
                <div className="grid grid-cols-2 gap-0.5">
                  <button onClick={() => execFormat('justifyLeft')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Align left" aria-label="Align left">
                    <AlignLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyCenter')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Align center" aria-label="Align center">
                    <AlignCenter className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyRight')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Align right" aria-label="Align right">
                    <AlignRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyFull')} className="p-1 rounded hover:bg-[#DCE8EC] cursor-pointer" title="Justify" aria-label="Justify">
                    <AlignJustify className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Alignment</div>
              </div>

              {/* Insert Group */}
              <div className="flex flex-col justify-between">
                <div className="flex items-center gap-0">
                  <button
                    onClick={() => setTableModalOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Table className="w-4 h-4 mb-0.5 text-[#1E293B]" aria-hidden="true" />
                    <span>Table</span>
                  </button>
                  <button
                    onClick={() => setPicOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <ImageIcon className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Picture</span>
                  </button>
                  <button
                    onClick={() => setLinkOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Link2 className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Link</span>
                  </button>
                  <button
                    onClick={() => setSocialOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Share2 className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Social link</span>
                  </button>
                  <button
                    onClick={() => setMeetingOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Calendar className="w-4 h-4 text-[#1E293B] mb-0.5" aria-hidden="true" />
                    <span>Meeting link</span>
                  </button>
                  <button
                    onClick={() => setSurveyOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <SmilePlus className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>One-click survey</span>
                  </button>
                  <button
                    onClick={(e) => toggleRibbonMenu('placeholder', e.currentTarget, 288)}
                    aria-expanded={ribbonMenu?.kind === 'placeholder'}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <UserCircle2 className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>Placeholder &#9662;</span>
                  </button>
                  <button
                    onClick={(e) => toggleRibbonMenu('customAttrs', e.currentTarget, 320)}
                    aria-expanded={ribbonMenu?.kind === 'customAttrs'}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span className="font-mono font-bold text-xs text-[#192F60] leading-4">{'{Z2}'}</span>
                    <span>ZedTwo attribs</span>
                  </button>
                  <button
                    onClick={() => setCondOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span className="font-mono font-bold text-xs text-[#1E293B] leading-4">{'{*}'}</span>
                    <span>Conditional</span>
                  </button>
                  <button
                    onClick={wrapSelectionWithRT}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                    title="Wrap selected text with {RT}...{/RT} so empty placeholders remove the whole label"
                  >
                    <span className="font-mono font-bold text-xs text-[#B91C1C] leading-4">{'{x}'}</span>
                    <span>Remove if blank</span>
                  </button>
                  <button
                    onClick={() => setSnippetOpen(true)}
                    className="flex flex-col items-center px-1 py-1 rounded-md hover:bg-[#DCE8EC] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Code2 className="w-4 h-4 text-[#155E8A] mb-0.5" aria-hidden="true" />
                    <span>HTML snippet</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Insert</div>
              </div>
            </>
          )}

          {activeTab === 'layout' && (
            <>
              <div className="flex flex-col justify-between pr-3 border-r border-[#C2D5DC]">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      setDraftRule((p) => ({
                        ...p,
                        design: { ...p.design, signaturePosition: 'under_latest_reply' },
                      }))
                    }
                    className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                      draftRule.design.signaturePosition === 'under_latest_reply'
                        ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border border-transparent hover:bg-[#DCE8EC]'
                    }`}
                  >
                    Under the latest reply
                  </button>
                  <button
                    onClick={() =>
                      setDraftRule((p) => ({
                        ...p,
                        design: { ...p.design, signaturePosition: 'very_bottom' },
                      }))
                    }
                    className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                      draftRule.design.signaturePosition === 'very_bottom'
                        ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                        : 'border border-transparent hover:bg-[#DCE8EC]'
                    }`}
                  >
                    At the very bottom
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Signature position</div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#C2D5DC]">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['signature', 'Signature'],
                      ['header', 'Header'],
                      ['leftBanner', 'Left banner'],
                      ['rightBanner', 'Right banner'],
                    ] as const
                  ).map(([sec, lbl]) => (
                    <button
                      key={sec}
                      onClick={() => switchSection(sec)}
                      className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                        activeSection === sec
                          ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                          : 'border border-transparent hover:bg-[#DCE8EC]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">
                  Edit email section (currently: {activeSection})
                </div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#C2D5DC]">
                <div className="flex items-center gap-2 px-1">
                  <span className="text-[#53727D]">Repeat rule:</span>
                  <select
                    value={draftRule.design.sectionBehaviors[activeSection].repeatMode}
                    onChange={(e) => {
                      const repeatMode = e.target.value as SectionRepeatMode;
                      setDraftRule((p) => ({
                        ...p,
                        design: {
                          ...p.design,
                          sectionBehaviors: {
                            ...p.design.sectionBehaviors,
                            [activeSection]: {
                              ...p.design.sectionBehaviors[activeSection],
                              repeatMode,
                            },
                          },
                        },
                      }));
                    }}
                    className="px-2 py-1 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D]"
                  >
                    <option value="every_email">Add to every email</option>
                    <option value="first_only">Add to the first email only</option>
                    <option value="first_and_remove_subsequent">
                      First email only &amp; remove on replies
                    </option>
                    <option value="every_and_deduplicate">
                      Add to every email &amp; remove previous occurrences
                    </option>
                  </select>
                </div>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">Section settings</div>
              </div>

              <div className="flex flex-col justify-between">
                <button
                  onClick={() => setShowSampleThread((v) => !v)}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    showSampleThread
                      ? 'bg-[#192F60] border border-[#192F60] text-[#F8FBF8] font-semibold'
                      : 'border border-transparent hover:bg-[#DCE8EC]'
                  }`}
                >
                  Show sample email thread
                </button>
                <div className="text-[10px] text-center text-[#53727D] pt-0.5">View</div>
              </div>
            </>
          )}

          {activeTab === 'formatting' && (
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 text-[#1E293B]">
                Top margin (pt):
                <input
                  type="number"
                  step="0.5"
                  value={marginTopPt}
                  onChange={(e) => setMarginTopPt(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#1E293B]">
                Bottom margin (pt):
                <input
                  type="number"
                  step="0.5"
                  value={marginBottomPt}
                  onChange={(e) => setMarginBottomPt(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#1E293B]">
                Line spacing:
                <input
                  type="number"
                  step="0.05"
                  value={lineSpacing}
                  onChange={(e) => setLineSpacing(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] tabular-nums"
                />
              </label>
              <button
                onClick={() => {
                  const sel = window.getSelection();
                  const block = sel?.anchorNode?.parentElement?.closest('p,td,div') as HTMLElement | null;
                  if (block && canvasRef.current?.contains(block)) {
                    block.style.marginTop = `${marginTopPt}pt`;
                    block.style.marginBottom = `${marginBottomPt}pt`;
                    block.style.lineHeight = String(lineSpacing);
                    const updated = canvasRef.current.innerHTML;
                    setHtmlState(updated);
                    syncHtmlIntoSection(updated);
                  }
                }}
                className="px-3 py-1 bg-[#192F60] hover:bg-[#234182] text-[#F8FBF8] font-bold rounded-md cursor-pointer transition-colors"
              >
                Apply to Block
              </button>
            </div>
          )}

          {activeTab === 'table' && (
            <div className="flex items-center gap-3 flex-wrap">
              {!inTable && (
                <span className="text-[#92400E] font-medium">
                  Click inside any signature table cell to enable cell editing:
                </span>
              )}
              <div className="flex items-center gap-1 border-r border-[#C2D5DC] pr-2">
                <button onClick={() => handleTableAction('delete_row')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Del row
                </button>
                <button onClick={() => handleTableAction('delete_col')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Del col
                </button>
                <button onClick={() => handleTableAction('delete_table')} className="px-2 py-1 hover:bg-[#FEE2E2] text-[#991B1B] rounded cursor-pointer">
                  Del table
                </button>
              </div>
              <div className="flex items-center gap-1 border-r border-[#C2D5DC] pr-2">
                <button onClick={() => handleTableAction('insert_above')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  + Above
                </button>
                <button onClick={() => handleTableAction('insert_below')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  + Below
                </button>
                <button onClick={() => handleTableAction('insert_left')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  + Left
                </button>
                <button onClick={() => handleTableAction('insert_right')} className="px-2 py-1 hover:bg-[#DCE8EC] rounded cursor-pointer">
                  + Right
                </button>
              </div>
              <div className="flex items-center gap-1 border-r border-[#C2D5DC] pr-2">
                <input
                  type="number"
                  value={cellWidthPx}
                  onChange={(e) => setCellWidthPx(Number(e.target.value))}
                  aria-label="Cell width pixels"
                  className="w-14 px-1.5 py-0.5 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] tabular-nums"
                />
                <button onClick={() => handleTableAction('set_width')} className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#DCE8EC] border border-[#53727D] text-[#0B0B0D] rounded cursor-pointer">
                  Width px
                </button>
                <input
                  type="number"
                  value={cellPaddingPx}
                  onChange={(e) => setCellPaddingPx(Number(e.target.value))}
                  aria-label="Cell padding pixels"
                  className="w-12 px-1.5 py-0.5 border border-[#53727D] rounded bg-[#FFFFFF] text-[#0B0B0D] tabular-nums"
                />
                <button onClick={() => handleTableAction('set_padding')} className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#DCE8EC] border border-[#53727D] text-[#0B0B0D] rounded cursor-pointer">
                  Pad px
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => handleTableAction('align_top_left')} className="px-1.5 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Top-L
                </button>
                <button onClick={() => handleTableAction('align_middle_center')} className="px-1.5 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Mid-C
                </button>
                <button onClick={() => handleTableAction('align_bottom_right')} className="px-1.5 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Bot-R
                </button>
                <button onClick={() => handleTableAction('toggle_cell_border')} className="px-2 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Cell border
                </button>
                <button onClick={() => handleTableAction('toggle_table_border')} className="px-2 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Table border
                </button>
                <input
                  type="color"
                  value={cellShade}
                  onChange={(e) => setCellShade(e.target.value)}
                  aria-label="Cell shade color"
                  className="w-5 h-5 cursor-pointer bg-transparent border-0"
                />
                <button onClick={() => handleTableAction('set_shade')} className="px-2 py-0.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] rounded cursor-pointer">
                  Shade
                </button>
              </div>
            </div>
          )}

          {activeTab === 'placeholder' && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCondOpen(true)}
                className="px-3 py-1.5 bg-[#192F60] hover:bg-[#234182] text-[#F8FBF8] rounded-md font-bold cursor-pointer transition-colors"
              >
                Manage Conditional Placeholders
              </button>
              <button
                onClick={() => restoreSelectionAndInsertHtml('{Photo}')}
                className="px-3 py-1.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] text-[#0B0B0D] rounded-md cursor-pointer transition-colors"
              >
                Insert {'{Photo}'}
              </button>
              <button
                onClick={() => restoreSelectionAndInsertHtml('{QR Code}')}
                className="px-3 py-1.5 border border-[#53727D] bg-[#FFFFFF] hover:bg-[#DCE8EC] text-[#0B0B0D] rounded-md cursor-pointer transition-colors"
              >
                Insert {'{QR Code}'} vCard
              </button>
            </div>
          )}
        </div>

        {/* Dropdown Menus anchored dynamically below trigger button */}
        {ribbonMenu?.kind === 'template' && (
          <>
            <div className="fixed inset-0 z-[65]" onClick={() => setRibbonMenu(null)} />
            <div
              style={{ top: ribbonMenu.top, left: ribbonMenu.left }}
              className="fixed w-56 max-w-[calc(100vw-24px)] bg-[#FFFFFF] border border-[#53727D]/70 rounded-lg shadow-xl py-1.5 z-[70] text-xs text-[#0B0B0D]"
            >
              <button
                onClick={() => {
                  setRibbonMenu(null);
                  setTemplatesOpen(true);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#EBF3F5] cursor-pointer"
              >
                Open template library...
              </button>
              <button
                onClick={() => {
                  setRibbonMenu(null);
                  setSaveTplPrompt(true);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#EBF3F5] cursor-pointer"
              >
                Save as custom template...
              </button>
              <label className="block px-3 py-2 hover:bg-[#EBF3F5] cursor-pointer">
                Load from HTML file...
                <input
                  type="file"
                  accept=".html,.htm"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const txt = await f.text();
                      setCanvasHtmlImperative(txt);
                    }
                    setRibbonMenu(null);
                  }}
                />
              </label>
              <button
                onClick={() => {
                  setRibbonMenu(null);
                  downloadTextFile(
                    `${draftRule.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`,
                    canvasRef.current?.innerHTML || htmlState,
                    'text/html;charset=utf-8'
                  );
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#EBF3F5] cursor-pointer"
              >
                Save as HTML file
              </button>
            </div>
          </>
        )}

        {ribbonMenu?.kind === 'placeholder' && (
          <>
            <div className="fixed inset-0 z-[65]" onClick={() => setRibbonMenu(null)} />
            <div
              style={{ top: ribbonMenu.top, left: ribbonMenu.left }}
              className="fixed w-72 max-w-[calc(100vw-24px)] max-h-80 overflow-y-auto bg-[#FFFFFF] border border-[#53727D]/70 rounded-lg shadow-xl p-2 z-[70] text-xs text-[#0B0B0D]"
            >
              <div className="font-bold text-[#53727D] uppercase text-[10px] px-2 py-1">
                Message Sender (Directory)
              </div>
              <div className="grid grid-cols-2 gap-0.5 mb-2">
                {senderPlaceholders.map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setRibbonMenu(null);
                      restoreSelectionAndInsertHtml(`{${p}}`);
                    }}
                    className="text-left px-2 py-1 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#192F60] rounded cursor-pointer truncate"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <div className="font-bold text-[#53727D] uppercase text-[10px] px-2 py-1 border-t border-[#C2D5DC]">
                Message Properties &amp; Other
              </div>
              {[
                'Message subject',
                'Recipient address',
                'Message ID',
                'Current date/time',
                'Future date',
                'QR Code',
              ].map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    setRibbonMenu(null);
                    restoreSelectionAndInsertHtml(`{${p}}`);
                  }}
                  className="w-full text-left px-2 py-1 hover:bg-[#EBF3F5] text-[#1E293B] hover:text-[#192F60] rounded cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </>
        )}

        {ribbonMenu?.kind === 'customAttrs' && (
          <>
            <div className="fixed inset-0 z-[65]" onClick={() => setRibbonMenu(null)} />
            <div
              style={{ top: ribbonMenu.top, left: ribbonMenu.left }}
              className="fixed w-80 max-w-[calc(100vw-24px)] bg-[#FFFFFF] border border-[#53727D]/70 rounded-lg shadow-xl p-2 z-[70] text-xs space-y-1 text-[#0B0B0D]"
            >
              <div className="font-bold text-[#192F60] text-[10px] uppercase px-2 py-1">
                ZedTwo Custom Attributes
              </div>
              {customCodeTwoAttrs.map((ca) => (
                <button
                  key={ca.key}
                  onClick={() => {
                    setRibbonMenu(null);
                    restoreSelectionAndInsertHtml(ca.placeholderTag);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#EBF3F5] rounded cursor-pointer flex items-center justify-between gap-3"
                >
                  <span className="truncate">{ca.label}</span>
                  <span className="font-mono text-[11px] text-[#155E8A] shrink-0">{ca.placeholderTag}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Main Editable Signature Canvas Studio */}
        <div className="flex-1 overflow-y-auto bg-[#F8FBF8] p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[#53727D]">
              <span>
                {formatMode === 'html'
                  ? 'Email-safe HTML canvas (rendered on white client paper)'
                  : 'Plain-text fallback buffer'}
              </span>
              <span className="font-mono text-[#53727D]">
                Section: {activeSection}
              </span>
            </div>

            {formatMode === 'html' ? (
              <div className="bg-white text-[#111827] rounded-xl border border-[#53727D]/70 shadow-lg p-6 space-y-4">
                {showSampleThread && (
                  <div className="p-3 rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-600 space-y-1">
                    <div>
                      <b>From:</b> {users[0]?.displayName} &lt;{users[0]?.email}&gt; &middot;{' '}
                      <b>Subject:</b> Re: Quarterly Strategy Update
                    </div>
                    <p className="text-gray-800 pt-1">
                      Hi Alex, sounds great &mdash; see the updated details below!
                    </p>
                  </div>
                )}

                <div
                  ref={canvasRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => {
                    if (!canvasRef.current) return;
                    const val = canvasRef.current.innerHTML;
                    setHtmlState(val);
                    syncHtmlIntoSection(val);
                  }}
                  onBlur={() => {
                    if (!canvasRef.current) return;
                    const val = canvasRef.current.innerHTML;
                    setHtmlState(val);
                    syncHtmlIntoSection(val);
                  }}
                  onKeyUp={captureSelection}
                  onMouseUp={captureSelection}
                  className="editor-canvas min-h-[260px] p-4 border border-gray-200 rounded-lg focus:outline-none focus:border-[#192F60] bg-white text-[#111827]"
                />

                {showSampleThread && (
                  <div className="pl-3 border-l-2 border-gray-300 text-xs text-gray-500">
                    {draftRule.design.signaturePosition === 'under_latest_reply'
                      ? '----- Quoted earlier email thread appears below your signature -----'
                      : '----- Above signature was placed at the very bottom below quoted replies -----'}
                  </div>
                )}
              </div>
            ) : (
              <textarea
                value={plainState}
                onChange={(e) => {
                  const txt = e.target.value;
                  setPlainManuallyEdited(true);
                  setPlainState(txt);
                  setDraftRule((p) => {
                    const n = structuredClone(p);
                    if (target === 'subsequent') n.design.subsequentPlainText = txt;
                    else n.design.primaryPlainText = txt;
                    return n;
                  });
                }}
                rows={14}
                placeholder="Plain text signature version..."
                className="zt-input w-full p-4 font-mono text-xs bg-[#FFFFFF] text-[#0B0B0D]"
              />
            )}
          </div>
        </div>
      </div>

      {/* Sub-modals */}
      {templatesOpen && (
        <TemplateLibraryModal
          templates={templates}
          sampleUser={users[0] ?? null}
          onSelectHtml={(tplHtml, tplPlain) => {
            setCanvasHtmlImperative(tplHtml);
            setPlainState(tplPlain);
            setDraftRule((p) => {
              const n = structuredClone(p);
              if (target === 'subsequent') n.design.subsequentPlainText = tplPlain;
              else n.design.primaryPlainText = tplPlain;
              return n;
            });
            setTemplatesOpen(false);
          }}
          onRefreshTemplates={onRefreshTemplates}
          onClose={() => setTemplatesOpen(false)}
        />
      )}

      {previewOpen && (
        <EmailPreviewModal
          html={canvasRef.current?.innerHTML || htmlState}
          plainText={plainState}
          users={users}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      {sourceOpen && (
        <HtmlSourceModal
          html={canvasRef.current?.innerHTML || htmlState}
          onSave={(newCode) => setCanvasHtmlImperative(newCode)}
          onClose={() => setSourceOpen(false)}
        />
      )}

      {picOpen && (
        <InsertPictureModal
          onInsert={(imgHtml) => restoreSelectionAndInsertHtml(imgHtml)}
          onClose={() => setPicOpen(false)}
        />
      )}

      {linkOpen && (
        <InsertLinkModal
          ruleId={draftRule.id}
          onInsert={(aHtml) => restoreSelectionAndInsertHtml(aHtml)}
          onClose={() => setLinkOpen(false)}
        />
      )}

      {socialOpen && (
        <InsertSocialModal
          onInsert={(sHtml) => restoreSelectionAndInsertHtml(sHtml)}
          onClose={() => setSocialOpen(false)}
        />
      )}

      {meetingOpen && (
        <InsertMeetingModal
          onInsert={(mHtml) => restoreSelectionAndInsertHtml(mHtml)}
          onClose={() => setMeetingOpen(false)}
        />
      )}

      {surveyOpen && (
        <InsertSurveyModal
          surveys={surveys}
          onInsert={(svHtml) => restoreSelectionAndInsertHtml(svHtml)}
          onClose={() => setSurveyOpen(false)}
        />
      )}

      {condOpen && (
        <ConditionalManagerModal
          conditionals={conditionals}
          onRefresh={onRefreshConditionals}
          onInsertToken={(tok) => restoreSelectionAndInsertHtml(tok)}
          onClose={() => setCondOpen(false)}
        />
      )}

      {tableModalOpen && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-80 p-5 space-y-3 text-xs text-[#0B0B0D]">
            <h4 className="font-bold text-sm text-[#0B0B0D]">Insert table</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#1E293B] mb-1">Rows</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={tableRows}
                  onChange={(e) => setTableRows(Number(e.target.value) || 2)}
                  className="zt-input w-full px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#1E293B] mb-1">Columns</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={tableCols}
                  onChange={(e) => setTableCols(Number(e.target.value) || 2)}
                  className="zt-input w-full px-2 py-1.5 tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setTableModalOpen(false)} className="zt-btn-secondary px-3 py-1.5 text-xs">
                CANCEL
              </button>
              <button
                onClick={() => {
                  const rowsHtml = Array.from({ length: tableRows })
                    .map(
                      () =>
                        `<tr>${Array.from({ length: tableCols })
                          .map(() => '<td style="padding:6px;vertical-align:top;">&nbsp;</td>')
                          .join('')}</tr>`
                    )
                    .join('');
                  restoreSelectionAndInsertHtml(
                    `<table cellspacing="0" cellpadding="0" style="width:460px;border-collapse:collapse;"><tbody>${rowsHtml}</tbody></table>`
                  );
                  setTableModalOpen(false);
                }}
                className="zt-btn-primary px-4 py-1.5 text-xs"
              >
                INSERT
              </button>
            </div>
          </div>
        </div>
      )}

      {snippetOpen && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3 text-xs text-[#0B0B0D]">
            <h4 className="font-bold text-sm text-[#0B0B0D]">Insert HTML snippet</h4>
            <textarea
              rows={5}
              value={snippetCode}
              onChange={(e) => setSnippetCode(e.target.value)}
              placeholder='<div style="color:#192F60;">Custom HTML block</div>'
              className="zt-input w-full p-2.5 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSnippetOpen(false)} className="zt-btn-secondary px-3 py-1.5 text-xs">
                CANCEL
              </button>
              <button
                onClick={() => {
                  restoreSelectionAndInsertHtml(snippetCode);
                  setSnippetCode('');
                  setSnippetOpen(false);
                }}
                className="zt-btn-primary px-4 py-1.5 text-xs"
              >
                INSERT
              </button>
            </div>
          </div>
        </div>
      )}

      {saveTplPrompt && (
        <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-96 p-5 space-y-3 text-xs text-[#0B0B0D]">
            <h4 className="font-bold text-sm text-[#0B0B0D]">Save as custom template</h4>
            <input
              value={newTplName}
              onChange={(e) => setNewTplName(e.target.value)}
              placeholder="Template name (e.g. Sales Q4 Card)"
              className="zt-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSaveTplPrompt(false)} className="zt-btn-secondary px-3 py-1.5 text-xs">
                CANCEL
              </button>
              <button
                onClick={async () => {
                  if (!newTplName.trim()) return;
                  await api.createTemplate({
                    name: newTplName.trim(),
                    category: 'Custom',
                    html: canvasRef.current?.innerHTML || htmlState,
                    plainText: plainState,
                  });
                  setNewTplName('');
                  setSaveTplPrompt(false);
                  await onRefreshTemplates();
                }}
                className="zt-btn-primary px-4 py-1.5 text-xs"
              >
                SAVE TEMPLATE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
