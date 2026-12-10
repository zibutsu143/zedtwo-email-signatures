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
  const [history, setHistory] = useState<string[]>([initialHtml || '']);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Dialog states
  const [templatesOpen, setTemplatesOpen] = useState(!initialHtml);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [placeholderMenuOpen, setPlaceholderMenuOpen] = useState(false);
  const [codeTwoMenuOpen, setCodeTwoMenuOpen] = useState(false);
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
      if (target === 'subsequent') {
        nextRule.design.subsequentHtml = cleanDomHtml;
        nextRule.design.subsequentPlainText = plainState;
      } else {
        nextRule.design.primaryHtml = cleanDomHtml;
        nextRule.design.primaryPlainText = plainState;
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
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-[#12143D] border border-[#80989B]/70 w-full h-full max-w-[1380px] max-h-[94vh] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#FFFFFB]">
        {/* Top Deep Tetsu-kon Ribbon Titlebar */}
        <div className="h-11 bg-[#12143D] border-b border-[#3D4F69] text-[#FFFFFB] px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveAndApply}
              disabled={saving}
              title="Apply & Save Signature"
              className="px-3 py-1.5 rounded-md bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] disabled:opacity-50 cursor-pointer flex items-center gap-1.5 text-xs font-bold shadow-sm transition-colors"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Apply & Save'}
            </button>
            <div className="h-4 w-px bg-[#3D4F69] mx-1" />
            <button
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              className="p-1.5 rounded-md hover:bg-[#232B45] text-[#E6ECEE] disabled:opacity-35 cursor-pointer transition-colors"
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={handleRedo}
              disabled={historyIdx >= history.length - 1}
              className="p-1.5 rounded-md hover:bg-[#232B45] text-[#E6ECEE] disabled:opacity-35 cursor-pointer transition-colors"
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="text-xs font-semibold text-[#E6ECEE] truncate">
            Signature Studio &mdash; {draftRule.name}{' '}
            <span className="ml-1.5 px-2 py-0.5 rounded bg-[#232B45] border border-[#80989B]/60 text-[10px] font-mono text-[#5EC4D4]">
              {activeSection}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[#232B45] text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer transition-colors"
            title="Close without saving"
            aria-label="Close without saving"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Ribbon Tab Strip */}
        {saveError && (
          <div className="bg-[#232B45] border-b border-[#F87171]/60 px-4 py-1.5 text-xs text-[#FCA5A5] flex items-center justify-between shrink-0">
            <span>{saveError}</span>
            <button onClick={() => setSaveError(null)} className="text-[#FCA5A5] hover:text-[#FFFFFB] font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
        <div className="bg-[#12143D] border-b border-[#3D4F69] px-4 flex items-center gap-5 text-[13px] shrink-0">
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
              onClick={() => setActiveTab(t.id)}
              className={`py-2.5 px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === t.id
                  ? 'border-[#33A6B8] font-semibold text-[#FFFFFB]'
                  : 'border-transparent text-[#98AEB1] hover:text-[#FFFFFB]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Ribbon Toolbar Groups */}
        <div className="bg-[#2B374B] border-b border-[#3D4F69] px-3 py-2 flex items-stretch gap-3 overflow-x-auto shrink-0 text-[11px] text-[#E6ECEE]">
          {activeTab === 'main' && (
            <>
              {/* Template Group */}
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69] relative">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setTemplateMenuOpen((v) => !v)}
                    className="flex flex-col items-center px-2.5 py-1 rounded-md hover:bg-[#36455E] hover:text-[#FFFFFB] cursor-pointer transition-colors"
                  >
                    <LayoutGrid className="w-5 h-5 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Templates &#9662;</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Template</div>
              </div>

              {/* Format Group */}
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setFormatMode('html')}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      formatMode === 'html'
                        ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border border-transparent hover:bg-[#36455E]'
                    }`}
                  >
                    <span className="text-sm font-bold leading-5">Aa</span>
                    <span>HTML</span>
                  </button>
                  <button
                    onClick={() => setFormatMode('plain')}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      formatMode === 'plain'
                        ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border border-transparent hover:bg-[#36455E]'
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
                      setFormatMode('plain');
                    }}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                    title="Convert HTML signature to Plain text"
                  >
                    <span className="text-xs font-semibold text-[#5EC4D4] leading-5">&rarr; TXT</span>
                    <span>HTML to plain</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Format</div>
              </div>

              {/* View Group */}
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPreviewOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Eye className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Signature preview</span>
                  </button>
                  <button
                    onClick={() => setSourceOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Code2 className="w-4 h-4 text-[#E6ECEE] mb-0.5" aria-hidden="true" />
                    <span>HTML source</span>
                  </button>
                  <button
                    onClick={() => setShowSampleThread((v) => !v)}
                    className={`flex flex-col items-center px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      showSampleThread
                        ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border border-transparent hover:bg-[#36455E]'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 mb-0.5" aria-hidden="true" />
                    <span>Sample thread</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">View</div>
              </div>

              {/* Font Group */}
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <select
                      value={fontFamily}
                      onChange={(e) => {
                        setFontFamily(e.target.value);
                        execFormat('fontName', e.target.value);
                      }}
                      aria-label="Font family"
                      className="px-1.5 py-0.5 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] text-[11px]"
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
                      className="px-1.5 py-0.5 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] text-[11px]"
                    >
                      <option>8pt</option>
                      <option>10pt</option>
                      <option>12pt</option>
                      <option>14pt</option>
                      <option>18pt</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button onClick={() => execFormat('bold')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Bold" aria-label="Bold">
                      <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('italic')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Italic" aria-label="Italic">
                      <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('underline')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Underline" aria-label="Underline">
                      <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('strikeThrough')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Strikethrough" aria-label="Strikethrough">
                      <Strikethrough className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button onClick={() => execFormat('removeFormat')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Clear formatting" aria-label="Clear formatting">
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
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Font</div>
              </div>

              {/* Alignment Group */}
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
                <div className="grid grid-cols-2 gap-0.5">
                  <button onClick={() => execFormat('justifyLeft')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Align left" aria-label="Align left">
                    <AlignLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyCenter')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Align center" aria-label="Align center">
                    <AlignCenter className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyRight')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Align right" aria-label="Align right">
                    <AlignRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button onClick={() => execFormat('justifyFull')} className="p-1 rounded hover:bg-[#36455E] cursor-pointer" title="Justify" aria-label="Justify">
                    <AlignJustify className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Alignment</div>
              </div>

              {/* Insert Group */}
              <div className="flex flex-col justify-between">
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => setTableModalOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Table className="w-4 h-4 mb-0.5 text-[#E6ECEE]" aria-hidden="true" />
                    <span>Table</span>
                  </button>
                  <button
                    onClick={() => setPicOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Picture</span>
                  </button>
                  <button
                    onClick={() => setLinkOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Link2 className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Link</span>
                  </button>
                  <button
                    onClick={() => setSocialOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Social link</span>
                  </button>
                  <button
                    onClick={() => setMeetingOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Calendar className="w-4 h-4 text-[#E6ECEE] mb-0.5" aria-hidden="true" />
                    <span>Meeting link</span>
                  </button>
                  <button
                    onClick={() => setSurveyOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <SmilePlus className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>One-click survey</span>
                  </button>
                  <button
                    onClick={() => {
                      setPlaceholderMenuOpen((v) => !v);
                      setCodeTwoMenuOpen(false);
                    }}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <UserCircle2 className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>Placeholder &#9662;</span>
                  </button>
                  <button
                    onClick={() => {
                      setCodeTwoMenuOpen((v) => !v);
                      setPlaceholderMenuOpen(false);
                    }}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <span className="font-mono font-bold text-xs text-[#5EC4D4] leading-4">{'{Z2}'}</span>
                    <span>ZedTwo attribs</span>
                  </button>
                  <button
                    onClick={() => setCondOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <span className="font-mono font-bold text-xs text-[#E6ECEE] leading-4">{'{*}'}</span>
                    <span>Conditional</span>
                  </button>
                  <button
                    onClick={wrapSelectionWithRT}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                    title="Wrap selected text with {RT}...{/RT} so empty placeholders remove the whole label"
                  >
                    <span className="font-mono font-bold text-xs text-[#FCA5A5] leading-4">{'{x}'}</span>
                    <span>Remove if blank</span>
                  </button>
                  <button
                    onClick={() => setSnippetOpen(true)}
                    className="flex flex-col items-center px-2 py-1 rounded-md hover:bg-[#36455E] cursor-pointer transition-colors"
                  >
                    <Code2 className="w-4 h-4 text-[#5EC4D4] mb-0.5" aria-hidden="true" />
                    <span>HTML snippet</span>
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Insert</div>
              </div>
            </>
          )}

          {activeTab === 'layout' && (
            <>
              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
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
                        ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border border-transparent hover:bg-[#36455E]'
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
                        ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                        : 'border border-transparent hover:bg-[#36455E]'
                    }`}
                  >
                    At the very bottom
                  </button>
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Signature position</div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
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
                          ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                          : 'border border-transparent hover:bg-[#36455E]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">
                  Edit email section (currently: {activeSection})
                </div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#3D4F69]">
                <div className="flex items-center gap-2 px-1">
                  <span className="text-[#98AEB1]">Repeat rule:</span>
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
                    className="px-2 py-1 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB]"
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
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">Section settings</div>
              </div>

              <div className="flex flex-col justify-between">
                <button
                  onClick={() => setShowSampleThread((v) => !v)}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    showSampleThread
                      ? 'bg-[#2792C3]/22 border border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                      : 'border border-transparent hover:bg-[#36455E]'
                  }`}
                >
                  Show sample email thread
                </button>
                <div className="text-[10px] text-center text-[#98AEB1] pt-0.5">View</div>
              </div>
            </>
          )}

          {activeTab === 'formatting' && (
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 text-[#E6ECEE]">
                Top margin (pt):
                <input
                  type="number"
                  step="0.5"
                  value={marginTopPt}
                  onChange={(e) => setMarginTopPt(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#E6ECEE]">
                Bottom margin (pt):
                <input
                  type="number"
                  step="0.5"
                  value={marginBottomPt}
                  onChange={(e) => setMarginBottomPt(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#E6ECEE]">
                Line spacing:
                <input
                  type="number"
                  step="0.05"
                  value={lineSpacing}
                  onChange={(e) => setLineSpacing(Number(e.target.value))}
                  className="w-16 px-2 py-1 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] tabular-nums"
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
                className="px-3 py-1 bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] font-bold rounded-md cursor-pointer transition-colors"
              >
                Apply to Block
              </button>
            </div>
          )}

          {activeTab === 'table' && (
            <div className="flex items-center gap-3 flex-wrap">
              {!inTable && (
                <span className="text-[#FCD34D] font-medium">
                  Click inside any signature table cell to enable cell editing:
                </span>
              )}
              <div className="flex items-center gap-1 border-r border-[#3D4F69] pr-2">
                <button onClick={() => handleTableAction('delete_row')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  Del row
                </button>
                <button onClick={() => handleTableAction('delete_col')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  Del col
                </button>
                <button onClick={() => handleTableAction('delete_table')} className="px-2 py-1 hover:bg-[#232B45] text-[#FCA5A5] rounded cursor-pointer">
                  Del table
                </button>
              </div>
              <div className="flex items-center gap-1 border-r border-[#3D4F69] pr-2">
                <button onClick={() => handleTableAction('insert_above')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  + Above
                </button>
                <button onClick={() => handleTableAction('insert_below')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  + Below
                </button>
                <button onClick={() => handleTableAction('insert_left')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  + Left
                </button>
                <button onClick={() => handleTableAction('insert_right')} className="px-2 py-1 hover:bg-[#36455E] rounded cursor-pointer">
                  + Right
                </button>
              </div>
              <div className="flex items-center gap-1 border-r border-[#3D4F69] pr-2">
                <input
                  type="number"
                  value={cellWidthPx}
                  onChange={(e) => setCellWidthPx(Number(e.target.value))}
                  aria-label="Cell width pixels"
                  className="w-14 px-1.5 py-0.5 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] tabular-nums"
                />
                <button onClick={() => handleTableAction('set_width')} className="px-2 py-1 bg-[#232B45] hover:bg-[#36455E] border border-[#80989B]/60 rounded cursor-pointer">
                  Width px
                </button>
                <input
                  type="number"
                  value={cellPaddingPx}
                  onChange={(e) => setCellPaddingPx(Number(e.target.value))}
                  aria-label="Cell padding pixels"
                  className="w-12 px-1.5 py-0.5 border border-[#80989B]/60 rounded bg-[#141742] text-[#FFFFFB] tabular-nums"
                />
                <button onClick={() => handleTableAction('set_padding')} className="px-2 py-1 bg-[#232B45] hover:bg-[#36455E] border border-[#80989B]/60 rounded cursor-pointer">
                  Pad px
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => handleTableAction('align_top_left')} className="px-1.5 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Top-L
                </button>
                <button onClick={() => handleTableAction('align_middle_center')} className="px-1.5 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Mid-C
                </button>
                <button onClick={() => handleTableAction('align_bottom_right')} className="px-1.5 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Bot-R
                </button>
                <button onClick={() => handleTableAction('toggle_cell_border')} className="px-2 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Cell border
                </button>
                <button onClick={() => handleTableAction('toggle_table_border')} className="px-2 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Table border
                </button>
                <input
                  type="color"
                  value={cellShade}
                  onChange={(e) => setCellShade(e.target.value)}
                  aria-label="Cell shade color"
                  className="w-5 h-5 cursor-pointer bg-transparent border-0"
                />
                <button onClick={() => handleTableAction('set_shade')} className="px-2 py-0.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] rounded cursor-pointer">
                  Shade
                </button>
              </div>
            </div>
          )}

          {activeTab === 'placeholder' && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCondOpen(true)}
                className="px-3 py-1.5 bg-[#2792C3] hover:bg-[#33A6B8] text-[#17184B] rounded-md font-bold cursor-pointer transition-colors"
              >
                Manage Conditional Placeholders
              </button>
              <button
                onClick={() => restoreSelectionAndInsertHtml('{Photo}')}
                className="px-3 py-1.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] text-[#FFFFFB] rounded-md cursor-pointer transition-colors"
              >
                Insert {'{Photo}'}
              </button>
              <button
                onClick={() => restoreSelectionAndInsertHtml('{QR Code}')}
                className="px-3 py-1.5 border border-[#80989B]/60 bg-[#232B45] hover:bg-[#36455E] text-[#FFFFFB] rounded-md cursor-pointer transition-colors"
              >
                Insert {'{QR Code}'} vCard
              </button>
            </div>
          )}
        </div>

        {/* Dropdown Menus anchored cleanly */}
        {templateMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setTemplateMenuOpen(false)} />
            <div className="absolute left-6 top-36 w-56 bg-[#2B374B] border border-[#80989B]/70 rounded-lg shadow-2xl py-1.5 z-40 text-xs text-[#FFFFFB]">
              <button
                onClick={() => {
                  setTemplateMenuOpen(false);
                  setTemplatesOpen(true);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#36455E] cursor-pointer"
              >
                Open template library...
              </button>
              <button
                onClick={() => {
                  setTemplateMenuOpen(false);
                  setSaveTplPrompt(true);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#36455E] cursor-pointer"
              >
                Save as custom template...
              </button>
              <label className="block px-3 py-2 hover:bg-[#36455E] cursor-pointer">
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
                    setTemplateMenuOpen(false);
                  }}
                />
              </label>
              <button
                onClick={() => {
                  setTemplateMenuOpen(false);
                  downloadTextFile(
                    `${draftRule.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`,
                    canvasRef.current?.innerHTML || htmlState,
                    'text/html;charset=utf-8'
                  );
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#36455E] cursor-pointer"
              >
                Save as HTML file
              </button>
            </div>
          </>
        )}

        {placeholderMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setPlaceholderMenuOpen(false)} />
            <div className="absolute right-44 top-36 w-72 max-h-80 overflow-y-auto bg-[#2B374B] border border-[#80989B]/70 rounded-lg shadow-2xl p-2 z-40 text-xs text-[#FFFFFB]">
              <div className="font-bold text-[#98AEB1] uppercase text-[10px] px-2 py-1">
                Message Sender (Directory)
              </div>
              <div className="grid grid-cols-2 gap-0.5 mb-2">
                {senderPlaceholders.map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setPlaceholderMenuOpen(false);
                      restoreSelectionAndInsertHtml(`{${p}}`);
                    }}
                    className="text-left px-2 py-1 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] rounded cursor-pointer truncate"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <div className="font-bold text-[#98AEB1] uppercase text-[10px] px-2 py-1 border-t border-[#3D4F69]">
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
                    setPlaceholderMenuOpen(false);
                    restoreSelectionAndInsertHtml(`{${p}}`);
                  }}
                  className="w-full text-left px-2 py-1 hover:bg-[#36455E] text-[#E6ECEE] hover:text-[#FFFFFB] rounded cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </>
        )}

        {codeTwoMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setCodeTwoMenuOpen(false)} />
            <div className="absolute right-24 top-36 w-64 bg-[#2B374B] border border-[#80989B]/70 rounded-lg shadow-2xl p-2 z-40 text-xs space-y-1 text-[#FFFFFB]">
              <div className="font-bold text-[#5EC4D4] text-[10px] uppercase px-2 py-1">
                ZedTwo Custom Attributes
              </div>
              {customCodeTwoAttrs.map((ca) => (
                <button
                  key={ca.key}
                  onClick={() => {
                    setCodeTwoMenuOpen(false);
                    restoreSelectionAndInsertHtml(ca.placeholderTag);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#36455E] rounded cursor-pointer flex justify-between"
                >
                  <span>{ca.label}</span>
                  <span className="font-mono text-[#5EC4D4]">{ca.placeholderTag}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Main Editable Signature Canvas Studio */}
        <div className="flex-1 overflow-y-auto bg-[#17184B] p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[#98AEB1]">
              <span>
                {formatMode === 'html'
                  ? 'Email-safe HTML canvas (rendered on white client paper)'
                  : 'Plain-text fallback buffer'}
              </span>
              <span className="font-mono text-[#98AEB1]">
                Section: {activeSection}
              </span>
            </div>

            {formatMode === 'html' ? (
              <div className="bg-white text-[#111827] rounded-xl border border-[#80989B]/70 shadow-2xl p-6 space-y-4">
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
                  className="editor-canvas min-h-[260px] p-4 border border-gray-200 rounded-lg focus:outline-none focus:border-[#2792C3] bg-white text-[#111827]"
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
                className="zt-input w-full p-4 font-mono text-xs bg-[#141742] text-[#E6ECEE]"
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
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-80 p-5 space-y-3 text-xs text-[#FFFFFB]">
            <h4 className="font-bold text-sm text-[#FFFFFB]">Insert table</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Rows</label>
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
                <label className="block font-semibold text-[#E6ECEE] mb-1">Columns</label>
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
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3 text-xs text-[#FFFFFB]">
            <h4 className="font-bold text-sm text-[#FFFFFB]">Insert HTML snippet</h4>
            <textarea
              rows={5}
              value={snippetCode}
              onChange={(e) => setSnippetCode(e.target.value)}
              placeholder='<div style="color:#2792C3;">Custom HTML block</div>'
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
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-96 p-5 space-y-3 text-xs text-[#FFFFFB]">
            <h4 className="font-bold text-sm text-[#FFFFFB]">Save as custom template</h4>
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
