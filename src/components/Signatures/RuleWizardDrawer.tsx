import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  FileCode2,
  GitBranch,
  KeyRound,
  LayoutTemplate,
  Paintbrush,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type {
  ConditionItem,
  DirectoryUser,
  KeywordCondition,
  SignatureRule,
} from '../../types/models.ts';
import { copyRichSignature } from '../../utils/clipboard.ts';
import { composeDesignPreviewHtml } from '../../utils/signatureDesign.ts';

interface RuleWizardDrawerProps {
  rule: SignatureRule;
  users: DirectoryUser[];
  groups: string[];
  onClose: () => void;
  onSave: (rule: SignatureRule, publish?: boolean) => Promise<void>;
  onOpenEditor: (rule: SignatureRule, target: 'primary' | 'subsequent') => void;
}

type StepKey =
  | 'name'
  | 'senders'
  | 'recipients'
  | 'keywords'
  | 'scheduler'
  | 'limiter'
  | 'logic'
  | 'design';

export const RuleWizardDrawer: React.FC<RuleWizardDrawerProps> = ({
  rule,
  users,
  groups,
  onClose,
  onSave,
  onOpenEditor,
}) => {
  const [draft, setDraft] = useState<SignatureRule>(() => structuredClone(rule));
  const [activeStep, setActiveStep] = useState<StepKey>('name');
  const [saving, setSaving] = useState(false);
  const [previewUserEmail, setPreviewUserEmail] = useState(users[0]?.email || '');
  const [renderedPreview, setRenderedPreview] = useState('');
  const [renderedPlain, setRenderedPlain] = useState('');
  const [copiedSig, setCopiedSig] = useState(false);

  // Condition modal states
  const [condTarget, setCondTarget] = useState<{
    scope: 'senders' | 'recipients';
    bucket: 'include' | 'exceptions';
  } | null>(null);
  const [condType, setCondType] = useState<ConditionItem['type']>('all_senders');
  const [condValues, setCondValues] = useState('');
  const [condFilterField, setCondFilterField] = useState('department');
  const [condFilterOp, setCondFilterOp] = useState<ConditionItem['filterOperator']>('equals');
  const [condFilterVal, setCondFilterVal] = useState('');

  // Keyword modal states
  const [kwBucket, setKwBucket] = useState<'triggers' | 'suppressions' | null>(null);
  const [kwPhrase, setKwPhrase] = useState('');
  const [kwSearchIn, setKwSearchIn] = useState<KeywordCondition['searchIn']>('subject_and_body');
  const [kwRemove, setKwRemove] = useState(false);

  useEffect(() => {
    setDraft(structuredClone(rule));
  }, [rule]);

  useEffect(() => {
    if (!draft.design.primaryHtml) {
      setRenderedPreview('');
      return;
    }
    api
      .previewHtml({
        html: draft.design.primaryHtml,
        plainText: draft.design.primaryPlainText,
        userEmail: previewUserEmail,
      })
      .then((res) => {
        setRenderedPreview(res.html);
        setRenderedPlain(res.plainText);
      })
      .catch(() => {});
  }, [draft.design.primaryHtml, previewUserEmail]);

  const steps: { key: StepKey; label: string; icon: React.ReactNode }[] =
    draft.kind === 'outlook'
      ? [
          { key: 'name', label: 'Name', icon: <FileCode2 className="w-4 h-4" /> },
          { key: 'senders', label: 'Senders', icon: <UserCheck className="w-4 h-4" /> },
          { key: 'recipients', label: 'Recipients', icon: <Users className="w-4 h-4" /> },
          { key: 'scheduler', label: 'Scheduler', icon: <CalendarClock className="w-4 h-4" /> },
          { key: 'logic', label: 'Logic', icon: <GitBranch className="w-4 h-4" /> },
          { key: 'design', label: 'Design', icon: <Paintbrush className="w-4 h-4" /> },
        ]
      : draft.kind === 'autoresponder'
      ? [
          { key: 'name', label: 'Name', icon: <FileCode2 className="w-4 h-4" /> },
          { key: 'senders', label: 'Reply from', icon: <Send className="w-4 h-4" /> },
          { key: 'recipients', label: 'Reply to', icon: <Users className="w-4 h-4" /> },
          { key: 'keywords', label: 'Keywords', icon: <KeyRound className="w-4 h-4" /> },
          { key: 'scheduler', label: 'Scheduler', icon: <CalendarClock className="w-4 h-4" /> },
          { key: 'limiter', label: 'Limiter', icon: <ShieldAlert className="w-4 h-4" /> },
          { key: 'logic', label: 'Logic', icon: <GitBranch className="w-4 h-4" /> },
          { key: 'design', label: 'Design', icon: <Paintbrush className="w-4 h-4" /> },
        ]
      : [
          { key: 'name', label: 'Name', icon: <FileCode2 className="w-4 h-4" /> },
          { key: 'senders', label: 'Senders', icon: <UserCheck className="w-4 h-4" /> },
          { key: 'recipients', label: 'Recipients', icon: <Users className="w-4 h-4" /> },
          { key: 'keywords', label: 'Keywords', icon: <KeyRound className="w-4 h-4" /> },
          { key: 'scheduler', label: 'Scheduler', icon: <CalendarClock className="w-4 h-4" /> },
          { key: 'logic', label: 'Logic', icon: <GitBranch className="w-4 h-4" /> },
          { key: 'design', label: 'Design', icon: <Paintbrush className="w-4 h-4" /> },
        ];

  const stepIndex = steps.findIndex((s) => s.key === activeStep);

  const openConditionModal = (scope: 'senders' | 'recipients', bucket: 'include' | 'exceptions') => {
    setCondTarget({ scope, bucket });
    setCondType(scope === 'senders' ? 'selected_senders' : 'external_recipients');
    setCondValues('');
    setCondFilterField('department');
    setCondFilterOp('equals');
    setCondFilterVal('');
  };

  const addCondition = () => {
    if (!condTarget) return;
    const vals = condValues
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const labelMap: Record<ConditionItem['type'], string> = {
      all_senders: 'All senders',
      selected_senders: `Users: ${vals.join(', ') || 'Selected'}`,
      group_members: `Group: ${vals.join(', ') || 'Group'}`,
      entra_filter: `Directory ${condFilterField} ${condFilterOp} "${condFilterVal}"`,
      email_addresses: `Addresses: ${vals.join(', ')}`,
      all_recipients: 'All recipients',
      internal_recipients: 'Internal recipients',
      external_recipients: 'External recipients',
    };
    const item: ConditionItem = {
      id: `cond-${Date.now()}`,
      type: condType,
      label: labelMap[condType],
      values: vals,
      ...(condType === 'entra_filter'
        ? { filterField: condFilterField, filterOperator: condFilterOp, filterValue: condFilterVal }
        : {}),
    };
    setDraft((prev) => ({
      ...prev,
      [condTarget.scope]: {
        ...prev[condTarget.scope],
        [condTarget.bucket]: [...prev[condTarget.scope][condTarget.bucket], item],
      },
    }));
    setCondTarget(null);
  };

  const removeCondition = (scope: 'senders' | 'recipients', bucket: 'include' | 'exceptions', id: string) => {
    setDraft((prev) => ({
      ...prev,
      [scope]: {
        ...prev[scope],
        [bucket]: prev[scope][bucket].filter((c) => c.id !== id),
      },
    }));
  };

  const addKeyword = () => {
    if (!kwBucket || !kwPhrase.trim()) return;
    const kw: KeywordCondition = {
      id: `kw-${Date.now()}`,
      phrase: kwPhrase.trim(),
      searchIn: kwSearchIn,
      removePhrase: kwRemove,
    };
    setDraft((prev) => ({
      ...prev,
      keywords: {
        ...prev.keywords,
        [kwBucket]: [...prev.keywords[kwBucket], kw],
      },
    }));
    setKwBucket(null);
    setKwPhrase('');
    setKwRemove(false);
  };

  const [previewVariant, setPreviewVariant] = useState<'primary' | 'subsequent'>('primary');
  const [variantPreviewHtml, setVariantPreviewHtml] = useState('');

  useEffect(() => {
    setPreviewVariant('primary');
  }, [rule.id]);

  const composedPrimaryHtml = composeDesignPreviewHtml(draft.design, 'primary');
  const composedActiveHtml = composeDesignPreviewHtml(draft.design, previewVariant);
  const needsExtraVariantPreview =
    previewVariant === 'subsequent' ||
    Boolean(draft.design.headerHtml || draft.design.leftBannerHtml || draft.design.rightBannerHtml);

  useEffect(() => {
    if (!needsExtraVariantPreview || !composedActiveHtml) {
      setVariantPreviewHtml('');
      return;
    }
    let cancelled = false;
    api
      .previewHtml({
        html: composedActiveHtml,
        plainText:
          previewVariant === 'subsequent' && draft.design.conversationMode === 'different_first_subsequent'
            ? draft.design.subsequentPlainText || draft.design.primaryPlainText
            : draft.design.primaryPlainText,
        userEmail: previewUserEmail,
      })
      .then((res) => {
        if (!cancelled) setVariantPreviewHtml(res.html);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    needsExtraVariantPreview,
    composedActiveHtml,
    previewVariant,
    draft.design.conversationMode,
    draft.design.primaryPlainText,
    draft.design.subsequentPlainText,
    previewUserEmail,
  ]);

  const displayedPreviewHtml =
    (needsExtraVariantPreview ? variantPreviewHtml : '') || renderedPreview;

  const handleSave = async (publish?: boolean) => {
    setSaving(true);
    try {
      await onSave(draft, publish);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-40 flex justify-end">
      <div className="bg-[#2B374B] border-l border-[#80989B]/60 w-full max-w-4xl h-full shadow-2xl flex flex-col text-[#FFFFFB]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#12143D] border-b border-[#3D4F69] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#FFFFFB]">{draft.name || 'Signature rule'}</h3>
            <div className="text-[11px] text-[#5EC4D4] uppercase tracking-wider font-semibold mt-0.5">
              {draft.kind === 'cloud'
                ? 'Cloud (server-side) signature'
                : draft.kind === 'outlook'
                ? 'Client (add-in) signature'
                : 'Autoresponder rule'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rule drawer"
            className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1 rounded"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Left vertical step tabs + body */}
        <div className="flex flex-1 min-h-0">
          <div className="w-52 bg-[#12143D] border-r border-[#3D4F69] p-2.5 shrink-0 space-y-1">
            {steps.map((s) => {
              const active = activeStep === s.key;
              return (
                <button
                  type="button"
                  key={s.key}
                  onClick={() => setActiveStep(s.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#2792C3]/22 border-[#33A6B8]/65 text-[#5EC4D4] font-semibold'
                      : 'border-transparent text-[#E6ECEE] hover:bg-[#232B45] hover:text-[#FFFFFB]'
                  }`}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 p-6 overflow-y-auto text-xs bg-[#17184B]/85">
            {activeStep === 'name' && (
              <div className="space-y-4 max-w-xl">
                <p className="text-[#98AEB1] leading-relaxed">
                  This rule will apply {draft.kind === 'autoresponder' ? 'an automated reply' : 'an email signature'} based on the conditions you configure.
                </p>
                <div>
                  <label className="block font-semibold text-[#E6ECEE] mb-1.5">Rule name:</label>
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="zt-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#E6ECEE] mb-1.5">
                    Rule description (optional):
                  </label>
                  <textarea
                    rows={4}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="zt-input text-sm"
                  />
                </div>
              </div>
            )}

            {(activeStep === 'senders' || activeStep === 'recipients') && (
              <div className="space-y-6">
                {(['include', 'exceptions'] as const).map((bucket) => {
                  const list = draft[activeStep][bucket];
                  const heading =
                    activeStep === 'senders'
                      ? bucket === 'include'
                        ? draft.kind === 'autoresponder'
                          ? 'Send automatic replies for emails received by these mailboxes:'
                          : 'Add the signature to emails sent by these users:'
                        : 'Do not apply to emails from these users (Exceptions):'
                      : bucket === 'include'
                      ? draft.kind === 'autoresponder'
                        ? 'Send automatic replies to these original senders:'
                        : 'Add the signature to emails sent to these recipients:'
                      : 'Exceptions — exclude these recipients:';
                  return (
                    <div key={bucket} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[#E6ECEE]">{heading}</div>
                        <button
                          type="button"
                          onClick={() => openConditionModal(activeStep, bucket)}
                          className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4] py-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add
                        </button>
                      </div>
                      <div className="border border-[#3D4F69] rounded-xl divide-y divide-[#3D4F69] bg-[#2B374B] overflow-hidden">
                        {list.length === 0 ? (
                          <div className="p-3.5 text-xs text-[#98AEB1]">No conditions added.</div>
                        ) : (
                          list.map((c) => (
                            <div key={c.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-[#36455E]/60">
                              <span className="font-medium text-[#FFFFFB]">{c.label}</span>
                              <button
                                type="button"
                                onClick={() => removeCondition(activeStep, bucket, c.id)}
                                aria-label={`Remove ${c.label}`}
                                className="text-[#98AEB1] hover:text-[#FCA5A5] cursor-pointer p-1 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeStep === 'keywords' && (
              <div className="space-y-6">
                {(
                  [
                    {
                      bucket: 'triggers' as const,
                      title: 'Add the signature / auto-reply only if the email contains any of these phrases:',
                    },
                    {
                      bucket: 'suppressions' as const,
                      title: 'Do NOT apply if the email contains any of these suppression phrases (e.g. #nosig):',
                    },
                  ] as const
                ).map((sec) => (
                  <div key={sec.bucket} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-[#E6ECEE]">{sec.title}</div>
                      <button
                        type="button"
                        onClick={() => setKwBucket(sec.bucket)}
                        className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4] py-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add
                      </button>
                    </div>
                    <div className="zt-table-wrap">
                      <table className="w-full text-left text-xs">
                        <thead className="zt-table-head">
                          <tr>
                            <th className="py-2.5 px-3">Phrase</th>
                            <th className="py-2.5 px-3">Search in</th>
                            <th className="py-2.5 px-3">Remove phrase</th>
                            <th className="py-2.5 px-3 w-10" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#3D4F69]/75">
                          {draft.keywords[sec.bucket].length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-3.5 px-3 text-[#98AEB1]">
                                No keyword rules defined.
                              </td>
                            </tr>
                          ) : (
                            draft.keywords[sec.bucket].map((kw) => (
                              <tr key={kw.id} className="hover:bg-[#36455E]/60">
                                <td className="py-2.5 px-3 font-mono font-semibold text-[#5EC4D4]">{kw.phrase}</td>
                                <td className="py-2.5 px-3 text-[#E6ECEE]">{kw.searchIn.replaceAll('_', ' ')}</td>
                                <td className="py-2.5 px-3 text-[#E6ECEE]">{kw.removePhrase ? 'Yes' : 'No'}</td>
                                <td className="py-2.5 px-3">
                                  <button
                                    type="button"
                                    aria-label={`Remove keyword ${kw.phrase}`}
                                    onClick={() =>
                                      setDraft((prev) => ({
                                        ...prev,
                                        keywords: {
                                          ...prev.keywords,
                                          [sec.bucket]: prev.keywords[sec.bucket].filter(
                                            (x) => x.id !== kw.id
                                          ),
                                        },
                                      }))
                                    }
                                    className="text-[#98AEB1] hover:text-[#FCA5A5] cursor-pointer p-1 rounded"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeStep === 'scheduler' && (
              <div className="space-y-4 max-w-lg zt-card p-5">
                <label className="flex items-center gap-2.5 font-semibold text-[#FFFFFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.scheduler.enabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        scheduler: { ...draft.scheduler, enabled: e.target.checked },
                      })
                    }
                    className="accent-[#2792C3]"
                  />
                  Scheduler is {draft.scheduler.enabled ? 'on' : 'off'}
                </label>

                <div className={`space-y-3 ${draft.scheduler.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">Start Date</label>
                      <input
                        type="date"
                        value={draft.scheduler.startDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, startDate: e.target.value },
                          })
                        }
                        className="zt-input py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">End Date</label>
                      <input
                        type="date"
                        value={draft.scheduler.endDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, endDate: e.target.value },
                          })
                        }
                        className="zt-input py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">Active From</label>
                      <input
                        type="time"
                        value={draft.scheduler.timeFrom}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, timeFrom: e.target.value },
                          })
                        }
                        className="zt-input py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">Active To</label>
                      <input
                        type="time"
                        value={draft.scheduler.timeTo}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, timeTo: e.target.value },
                          })
                        }
                        className="zt-input py-1.5"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E6ECEE] mb-1.5">Active Days</label>
                    <div className="flex flex-wrap gap-2">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => {
                        const checked = draft.scheduler.daysOfWeek.includes(idx);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              const next = checked
                                ? draft.scheduler.daysOfWeek.filter((d) => d !== idx)
                                : [...draft.scheduler.daysOfWeek, idx];
                              setDraft({
                                ...draft,
                                scheduler: { ...draft.scheduler, daysOfWeek: next },
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-xs border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#2792C3] text-[#17184B] font-bold border-[#33A6B8]'
                                : 'bg-[#232B45] text-[#E6ECEE] font-semibold border-[#80989B]/60 hover:border-[#33A6B8]'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeStep === 'limiter' && (
              <div className="space-y-4 max-w-lg zt-card p-5">
                <p className="text-[#98AEB1]">
                  Prevent autoresponder mail loops by limiting how often an automatic reply is sent to the same sender.
                </p>
                <label className="flex items-center gap-2 font-semibold text-[#FFFFFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.limiter.enabled}
                    onChange={(e) =>
                      setDraft({ ...draft, limiter: { ...draft.limiter, enabled: e.target.checked } })
                    }
                    className="accent-[#2792C3]"
                  />
                  Enable rate limiter (recommended)
                </label>
                <div className="flex items-center gap-2 text-[#E6ECEE]">
                  <span>Send at most</span>
                  <input
                    type="number"
                    min={1}
                    value={draft.limiter.maxCount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limiter: { ...draft.limiter, maxCount: Number(e.target.value) || 1 },
                      })
                    }
                    className="zt-input py-1 w-20 tabular-nums"
                  />
                  <span>message(s) per</span>
                  <select
                    value={draft.limiter.perUnit}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limiter: { ...draft.limiter, perUnit: e.target.value as 'day' | 'hour' },
                      })
                    }
                    className="zt-input py-1 w-auto"
                  >
                    <option value="day">day</option>
                    <option value="hour">hour</option>
                  </select>
                </div>
              </div>
            )}

            {activeStep === 'logic' && (
              <div className="space-y-4 max-w-lg zt-card p-5">
                {draft.kind === 'outlook' ? (
                  <div className="space-y-3">
                    <p className="text-[#98AEB1]">
                      Configure default mail client compose behavior for this client-side signature:
                    </p>
                    <label className="flex items-center gap-2.5 cursor-pointer text-[#E6ECEE]">
                      <input
                        type="checkbox"
                        checked={draft.logic.defaultForNew}
                        onChange={(e) =>
                          setDraft({ ...draft, logic: { ...draft.logic, defaultForNew: e.target.checked } })
                        }
                        className="accent-[#2792C3]"
                      />
                      Set this signature as default for new messages
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer text-[#E6ECEE]">
                      <input
                        type="checkbox"
                        checked={draft.logic.defaultForReplies}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            logic: { ...draft.logic, defaultForReplies: e.target.checked },
                          })
                        }
                        className="accent-[#2792C3]"
                      />
                      Set this signature as default for replies and forwards
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="font-semibold text-[#FFFFFB] mb-2">If this rule is applied:</div>
                      <div className="space-y-2 text-[#E6ECEE]">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifApplied === 'stop'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifApplied: 'stop' } })
                            }
                            className="accent-[#2792C3]"
                          />
                          Do not process any more rules
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifApplied === 'next'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifApplied: 'next' } })
                            }
                            className="accent-[#2792C3]"
                          />
                          Process the next rule on the list
                        </label>
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-[#FFFFFB] mb-2">If this rule is not applied:</div>
                      <div className="space-y-2 text-[#E6ECEE]">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifNotApplied === 'next'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifNotApplied: 'next' } })
                            }
                            className="accent-[#2792C3]"
                          />
                          Process the next rule on the list
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifNotApplied === 'stop'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifNotApplied: 'stop' } })
                            }
                            className="accent-[#2792C3]"
                          />
                          Do not process any more rules
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeStep === 'design' && (
              <div className="space-y-4">
                <p className="text-[#98AEB1]">
                  Design the {draft.kind === 'autoresponder' ? 'auto-reply message' : 'signature'} for this rule. Use built-in templates and live placeholders inside the Ribbon Editor.
                </p>

                {draft.kind === 'cloud' && (
                  <div className="space-y-3 zt-card p-4">
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1.5">
                        Choose how you want the signature to appear in email conversations:
                      </label>
                      <select
                        value={draft.design.conversationMode}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            design: {
                              ...draft.design,
                              conversationMode: e.target.value as SignatureRule['design']['conversationMode'],
                            },
                          })
                        }
                        className="zt-input max-w-lg"
                      >
                        <option value="same_every">
                          The same signature in every email (most common scenario)
                        </option>
                        <option value="different_first_subsequent">
                          Different signature in the first email and different in subsequent emails
                        </option>
                        <option value="first_only">Signature in the first email only</option>
                        <option value="custom">Custom setup</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-[#E6ECEE] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.design.convertPlainTextToHtml}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            design: { ...draft.design, convertPlainTextToHtml: e.target.checked },
                          })
                        }
                        className="accent-[#2792C3]"
                      />
                      Convert plain text emails to HTML (recommended)
                    </label>
                  </div>
                )}

                {draft.kind === 'autoresponder' && draft.design.autoReply && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 zt-card p-4 text-xs">
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">Auto-reply Subject</label>
                      <input
                        value={draft.design.autoReply.subject}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            design: {
                              ...draft.design,
                              autoReply: { ...draft.design.autoReply!, subject: e.target.value },
                            },
                          })
                        }
                        className="zt-input py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E6ECEE] mb-1">Original Email Behavior</label>
                      <select
                        value={draft.design.autoReply.originalEmailBehavior}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            design: {
                              ...draft.design,
                              autoReply: {
                                ...draft.design.autoReply!,
                                originalEmailBehavior: e.target.value as 'keep_below' | 'remove' | 'attach',
                              },
                            },
                          })
                        }
                        className="zt-input py-1.5"
                      >
                        <option value="keep_below">Keep original email below auto-reply</option>
                        <option value="remove">Remove original email from thread</option>
                        <option value="attach">Attach original email</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenEditor(draft, 'primary')}
                    className="zt-btn-primary py-2"
                  >
                    <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
                    {draft.kind === 'autoresponder'
                      ? 'Edit auto-reply message'
                      : draft.design.conversationMode === 'different_first_subsequent'
                      ? 'Edit primary (first email) signature'
                      : 'Edit signature'}
                  </button>

                  {draft.kind === 'cloud' &&
                    draft.design.conversationMode === 'different_first_subsequent' && (
                      <button
                        type="button"
                        onClick={() => onOpenEditor(draft, 'subsequent')}
                        className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4] py-2"
                      >
                        Edit reply / subsequent signature
                      </button>
                    )}

                  {composedPrimaryHtml && (
                    <button
                      type="button"
                      onClick={async () => {
                        await copyRichSignature(displayedPreviewHtml || renderedPreview, renderedPlain);
                        setCopiedSig(true);
                        setTimeout(() => setCopiedSig(false), 2000);
                      }}
                      className="zt-btn-secondary py-2 ml-auto"
                    >
                      {copiedSig ? <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      {copiedSig ? 'Copied!' : 'Copy Rendered HTML'}
                    </button>
                  )}
                </div>

                {/* Live Rendered Preview Box (bright white email viewport framed in dark chrome) */}
                <div className="border border-[#80989B]/70 rounded-xl overflow-hidden bg-[#2B374B]">
                  <div className="bg-[#12143D] px-3.5 py-2.5 border-b border-[#3D4F69] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#FFFFFB]">Live Personalized Preview</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          draft.published
                            ? 'bg-[#232B45] border-[#34D399]/55 text-[#6EE7B7]'
                            : 'bg-[#232B45] border-[#FBBF24]/55 text-[#FCD34D]'
                        }`}
                      >
                        {draft.published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {draft.kind === 'cloud' &&
                        draft.design.conversationMode === 'different_first_subsequent' && (
                          <div className="inline-flex rounded-lg border border-[#80989B]/60 overflow-hidden bg-[#141742]">
                            <button
                              type="button"
                              onClick={() => setPreviewVariant('primary')}
                              className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                                previewVariant === 'primary'
                                  ? 'bg-[#2792C3] text-[#17184B] font-bold'
                                  : 'text-[#98AEB1] hover:text-[#FFFFFB]'
                              }`}
                            >
                              First email
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewVariant('subsequent')}
                              className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                                previewVariant === 'subsequent'
                                  ? 'bg-[#2792C3] text-[#17184B] font-bold'
                                  : 'text-[#98AEB1] hover:text-[#FFFFFB]'
                              }`}
                            >
                              Reply / subsequent
                            </button>
                          </div>
                        )}
                      <select
                        value={previewUserEmail}
                        onChange={(e) => setPreviewUserEmail(e.target.value)}
                        aria-label="Preview signature as user"
                        className="zt-input py-1 px-2 text-xs w-auto"
                      >
                        {users.map((u) => (
                          <option key={u.id} value={u.email}>
                            {u.displayName} ({u.department})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="p-4 bg-white text-gray-900 overflow-x-auto min-h-[120px]">
                    {displayedPreviewHtml ? (
                      <div dangerouslySetInnerHTML={{ __html: displayedPreviewHtml }} />
                    ) : (
                      <div className="text-xs text-gray-500">
                        You haven&apos;t designed any signature yet. Click <b>Edit signature</b> above to start.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#3D4F69] flex items-center justify-between bg-[#12143D]">
          <div className="flex gap-2">
            <button
              type="button"
              disabled={stepIndex <= 0}
              onClick={() => stepIndex > 0 && setActiveStep(steps[stepIndex - 1].key)}
              className="zt-btn-secondary py-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back
            </button>
            <button
              type="button"
              disabled={stepIndex >= steps.length - 1}
              onClick={() => stepIndex < steps.length - 1 && setActiveStep(steps[stepIndex + 1].key)}
              className="zt-btn-primary py-1.5"
            >
              Next <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="zt-btn-secondary border-[#33A6B8]/60 text-[#5EC4D4] py-1.5"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#34D399] hover:bg-[#6EE7B7] text-[#17184B] rounded-lg text-xs font-bold cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Save &amp; Publish
            </button>
          </div>
        </div>
      </div>

      {/* Add Condition Modal */}
      {condTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3.5 text-xs text-[#FFFFFB]">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-[#FFFFFB]">Add {condTarget.scope === 'senders' ? 'Sender' : 'Recipient'} Condition</h4>
              <button type="button" onClick={() => setCondTarget(null)} aria-label="Close" className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">Condition type</label>
              <select
                value={condType}
                onChange={(e) => setCondType(e.target.value as ConditionItem['type'])}
                className="zt-input py-1.5"
              >
                {condTarget.scope === 'senders' ? (
                  <>
                    <option value="all_senders">All senders</option>
                    <option value="selected_senders">Selected senders</option>
                    <option value="group_members">Group members (inside organization)</option>
                    <option value="entra_filter">Directory (user property) filter</option>
                    <option value="email_addresses">Email addresses (supports *@domain)</option>
                  </>
                ) : (
                  <>
                    <option value="all_recipients">All recipients</option>
                    <option value="internal_recipients">Internal recipients</option>
                    <option value="external_recipients">External recipients</option>
                    <option value="group_members">Group members (inside organization)</option>
                    <option value="email_addresses">Email addresses (supports *@domain)</option>
                  </>
                )}
              </select>
            </div>

            {condType === 'selected_senders' && (
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Pick user or enter comma-separated emails</label>
                <select
                  value=""
                  onChange={(e) =>
                    setCondValues((v) => (v ? `${v}, ${e.target.value}` : e.target.value))
                  }
                  className="zt-input py-1.5 mb-2"
                >
                  <option value="">Add user...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.email}>
                      {u.displayName} ({u.email})
                    </option>
                  ))}
                </select>
                <input
                  value={condValues}
                  onChange={(e) => setCondValues(e.target.value)}
                  placeholder="user1@company.com, user2@company.com"
                  className="zt-input py-1.5"
                />
              </div>
            )}

            {condType === 'group_members' && (
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Group name</label>
                <select
                  value=""
                  onChange={(e) =>
                    setCondValues((v) => (v ? `${v}, ${e.target.value}` : e.target.value))
                  }
                  className="zt-input py-1.5 mb-2"
                >
                  <option value="">Pick group...</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <input
                  value={condValues}
                  onChange={(e) => setCondValues(e.target.value)}
                  placeholder="Sales, Customer Support"
                  className="zt-input py-1.5"
                />
              </div>
            )}

            {condType === 'email_addresses' && (
              <div>
                <label className="block font-semibold text-[#E6ECEE] mb-1">Email patterns</label>
                <input
                  value={condValues}
                  onChange={(e) => setCondValues(e.target.value)}
                  placeholder="*@vipclient.com, ceo@partner.org"
                  className="zt-input py-1.5"
                />
              </div>
            )}

            {condType === 'entra_filter' && (
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={condFilterField}
                  onChange={(e) => setCondFilterField(e.target.value)}
                  className="zt-input py-1.5 px-2 text-xs"
                >
                  <option value="department">Department</option>
                  <option value="country">Country</option>
                  <option value="city">City</option>
                  <option value="title">Title</option>
                  <option value="company">Company</option>
                  <option value="CustomAttribute1">CustomAttribute1</option>
                </select>
                <select
                  value={condFilterOp}
                  onChange={(e) => setCondFilterOp(e.target.value as ConditionItem['filterOperator'])}
                  className="zt-input py-1.5 px-2 text-xs"
                >
                  <option value="equals">equals</option>
                  <option value="not_equals">not equals</option>
                  <option value="contains">contains</option>
                  <option value="starts_with">starts with</option>
                </select>
                <input
                  value={condFilterVal}
                  onChange={(e) => setCondFilterVal(e.target.value)}
                  placeholder="Value..."
                  className="zt-input py-1.5 px-2 text-xs"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCondTarget(null)} className="zt-btn-secondary py-1.5">
                CANCEL
              </button>
              <button type="button" onClick={addCondition} className="zt-btn-primary py-1.5">
                ADD CONDITION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Keyword Modal */}
      {kwBucket && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="zt-card-elevated shadow-2xl w-full max-w-md p-5 space-y-3.5 text-xs text-[#FFFFFB]">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-[#FFFFFB]">Add Keyword Phrase</h4>
              <button type="button" onClick={() => setKwBucket(null)} aria-label="Close" className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">
                Phrase (supports * wildcards, case-insensitive)
              </label>
              <input
                value={kwPhrase}
                onChange={(e) => setKwPhrase(e.target.value)}
                placeholder="e.g. #nosig or *invoice*"
                className="zt-input py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#E6ECEE] mb-1">Search in:</label>
              <select
                value={kwSearchIn}
                onChange={(e) => setKwSearchIn(e.target.value as KeywordCondition['searchIn'])}
                className="zt-input py-1.5"
              >
                <option value="subject_and_body">Email subject and body</option>
                <option value="subject">Email subject only</option>
                <option value="body">Email body only</option>
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-[#E6ECEE]">
              <input
                type="checkbox"
                checked={kwRemove}
                onChange={(e) => setKwRemove(e.target.checked)}
                className="accent-[#2792C3]"
              />
              Remove this phrase from email subject and body
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setKwBucket(null)} className="zt-btn-secondary py-1.5">
                CANCEL
              </button>
              <button type="button" onClick={addKeyword} className="zt-btn-primary py-1.5">
                ADD PHRASE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
