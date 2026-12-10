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
    <div className="fixed inset-0 bg-black/35 z-40 flex justify-end">
      <div className="bg-white w-full max-w-4xl h-full shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#111827]">{draft.name || 'Signature rule'}</h3>
            <div className="text-[11px] text-gray-500 uppercase tracking-wide">
              {draft.kind === 'cloud'
                ? 'Cloud (server-side) signature'
                : draft.kind === 'outlook'
                ? 'Client (add-in) signature'
                : 'Autoresponder rule'}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Left vertical step tabs + body */}
        <div className="flex flex-1 min-h-0">
          <div className="w-52 bg-[#f8f9fb] border-r border-gray-200 py-2 shrink-0">
            {steps.map((s) => {
              const active = activeStep === s.key;
              return (
                <button
                  key={s.key}
                  onClick={() => setActiveStep(s.key)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#dbeafe] text-[#1d4ed8] font-semibold'
                      : 'text-gray-700 hover:bg-gray-200/50'
                  }`}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 p-6 overflow-y-auto text-sm">
            {activeStep === 'name' && (
              <div className="space-y-4 max-w-xl">
                <p className="text-gray-600">
                  This rule will apply {draft.kind === 'autoresponder' ? 'an automated reply' : 'an email signature'} based on the conditions you configure.
                </p>
                <div>
                  <label className="block font-semibold text-gray-800 mb-1">Rule name:</label>
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-800 mb-1">
                    Rule description (optional):
                  </label>
                  <textarea
                    rows={4}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:border-[#2563eb]"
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
                    <div key={bucket} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-gray-800">{heading}</div>
                        <button
                          onClick={() => openConditionModal(activeStep, bucket)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 rounded text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                      </div>
                      <div className="border border-gray-200 rounded divide-y divide-gray-100 bg-white">
                        {list.length === 0 ? (
                          <div className="p-3 text-xs text-gray-400">No conditions added.</div>
                        ) : (
                          list.map((c) => (
                            <div key={c.id} className="flex items-center justify-between px-3 py-2 text-xs">
                              <span className="font-medium text-gray-800">{c.label}</span>
                              <button
                                onClick={() => removeCondition(activeStep, bucket, c.id)}
                                className="text-gray-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
                  <div key={sec.bucket} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-gray-800 text-[13px]">{sec.title}</div>
                      <button
                        onClick={() => setKwBucket(sec.bucket)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 rounded text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    <table className="w-full text-left text-xs border border-gray-200 rounded overflow-hidden">
                      <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                        <tr>
                          <th className="py-2 px-3">Phrase</th>
                          <th className="py-2 px-3">Search in</th>
                          <th className="py-2 px-3">Remove phrase</th>
                          <th className="py-2 px-3 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {draft.keywords[sec.bucket].length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-3 px-3 text-gray-400">
                              No keyword rules defined.
                            </td>
                          </tr>
                        ) : (
                          draft.keywords[sec.bucket].map((kw) => (
                            <tr key={kw.id}>
                              <td className="py-2 px-3 font-mono font-semibold">{kw.phrase}</td>
                              <td className="py-2 px-3">{kw.searchIn.replaceAll('_', ' ')}</td>
                              <td className="py-2 px-3">{kw.removePhrase ? 'Yes' : 'No'}</td>
                              <td className="py-2 px-3">
                                <button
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
                                  className="text-gray-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

            {activeStep === 'scheduler' && (
              <div className="space-y-4 max-w-lg">
                <label className="flex items-center gap-2.5 font-semibold text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.scheduler.enabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        scheduler: { ...draft.scheduler, enabled: e.target.checked },
                      })
                    }
                  />
                  Scheduler is {draft.scheduler.enabled ? 'on' : 'off'}
                </label>

                <div className={`space-y-3 ${draft.scheduler.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">Start Date</label>
                      <input
                        type="date"
                        value={draft.scheduler.startDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, startDate: e.target.value },
                          })
                        }
                        className="w-full px-3 py-1.5 border border-gray-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">End Date</label>
                      <input
                        type="date"
                        value={draft.scheduler.endDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, endDate: e.target.value },
                          })
                        }
                        className="w-full px-3 py-1.5 border border-gray-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">Active From</label>
                      <input
                        type="time"
                        value={draft.scheduler.timeFrom}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, timeFrom: e.target.value },
                          })
                        }
                        className="w-full px-3 py-1.5 border border-gray-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">Active To</label>
                      <input
                        type="time"
                        value={draft.scheduler.timeTo}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            scheduler: { ...draft.scheduler, timeTo: e.target.value },
                          })
                        }
                        className="w-full px-3 py-1.5 border border-gray-300 rounded"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Active Days</label>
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
                            className={`px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                              checked
                                ? 'bg-[#2563eb] text-white border-[#2563eb]'
                                : 'bg-white text-gray-600 border-gray-300'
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
              <div className="space-y-4 max-w-lg">
                <p className="text-gray-600">
                  Prevent autoresponder mail loops by limiting how often an automatic reply is sent to the same sender.
                </p>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.limiter.enabled}
                    onChange={(e) =>
                      setDraft({ ...draft, limiter: { ...draft.limiter, enabled: e.target.checked } })
                    }
                  />
                  Enable rate limiter (recommended)
                </label>
                <div className="flex items-center gap-2">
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
                    className="w-20 px-2.5 py-1 border border-gray-300 rounded"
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
                    className="px-3 py-1 border border-gray-300 rounded"
                  >
                    <option value="day">day</option>
                    <option value="hour">hour</option>
                  </select>
                </div>
              </div>
            )}

            {activeStep === 'logic' && (
              <div className="space-y-4 max-w-lg">
                {draft.kind === 'outlook' ? (
                  <div className="space-y-3">
                    <p className="text-gray-600">
                      Configure default mail client compose behavior for this client-side signature:
                    </p>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.logic.defaultForNew}
                        onChange={(e) =>
                          setDraft({ ...draft, logic: { ...draft.logic, defaultForNew: e.target.checked } })
                        }
                      />
                      Set this signature as default for new messages
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.logic.defaultForReplies}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            logic: { ...draft.logic, defaultForReplies: e.target.checked },
                          })
                        }
                      />
                      Set this signature as default for replies and forwards
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="font-semibold text-gray-800 mb-1.5">If this rule is applied:</div>
                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifApplied === 'stop'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifApplied: 'stop' } })
                            }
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
                          />
                          Process the next rule on the list
                        </label>
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-gray-800 mb-1.5">If this rule is not applied:</div>
                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={draft.logic.ifNotApplied === 'next'}
                            onChange={() =>
                              setDraft({ ...draft, logic: { ...draft.logic, ifNotApplied: 'next' } })
                            }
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
                <p className="text-gray-600">
                  Design the {draft.kind === 'autoresponder' ? 'auto-reply message' : 'signature'} for this rule. Use built-in templates and live placeholders inside the Ribbon Editor.
                </p>

                {draft.kind === 'cloud' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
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
                        className="w-full max-w-lg px-3 py-2 border border-gray-300 rounded text-sm bg-white"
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
                    <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.design.convertPlainTextToHtml}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            design: { ...draft.design, convertPlainTextToHtml: e.target.checked },
                          })
                        }
                      />
                      Convert plain text emails to HTML (recommended)
                    </label>
                  </div>
                )}

                {draft.kind === 'autoresponder' && draft.design.autoReply && (
                  <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded border border-gray-200 text-xs">
                    <div>
                      <label className="block font-semibold text-gray-600 mb-1">Auto-reply Subject</label>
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
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-600 mb-1">Original Email Behavior</label>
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
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white"
                      >
                        <option value="keep_below">Keep original email below auto-reply</option>
                        <option value="remove">Remove original email from thread</option>
                        <option value="attach">Attach original email</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => onOpenEditor(draft, 'primary')}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                  >
                    <LayoutTemplate className="w-4 h-4" />
                    {draft.kind === 'autoresponder'
                      ? 'Edit auto-reply message'
                      : draft.design.conversationMode === 'different_first_subsequent'
                      ? 'Edit primary (first email) signature'
                      : 'Edit signature'}
                  </button>

                  {draft.kind === 'cloud' &&
                    draft.design.conversationMode === 'different_first_subsequent' && (
                      <button
                        onClick={() => onOpenEditor(draft, 'subsequent')}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 text-xs font-semibold rounded cursor-pointer"
                      >
                        Edit reply / subsequent signature
                      </button>
                    )}

                  {composedPrimaryHtml && (
                    <button
                      onClick={async () => {
                        await copyRichSignature(displayedPreviewHtml || renderedPreview, renderedPlain);
                        setCopiedSig(true);
                        setTimeout(() => setCopiedSig(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded cursor-pointer ml-auto"
                    >
                      {copiedSig ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedSig ? 'Copied!' : 'Copy Rendered HTML'}
                    </button>
                  )}
                </div>

                {/* Live Rendered Preview Box */}
                <div className="border border-gray-200 rounded-md overflow-hidden">
                  <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-700">Live Personalized Preview</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          draft.published
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {draft.published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {draft.kind === 'cloud' &&
                        draft.design.conversationMode === 'different_first_subsequent' && (
                          <div className="inline-flex rounded border border-gray-300 overflow-hidden bg-white">
                            <button
                              type="button"
                              onClick={() => setPreviewVariant('primary')}
                              className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                previewVariant === 'primary'
                                  ? 'bg-[#2563eb] text-white font-semibold'
                                  : 'text-gray-600 hover:bg-gray-100'
                              }`}
                            >
                              First email
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewVariant('subsequent')}
                              className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                previewVariant === 'subsequent'
                                  ? 'bg-[#2563eb] text-white font-semibold'
                                  : 'text-gray-600 hover:bg-gray-100'
                              }`}
                            >
                              Reply / subsequent
                            </button>
                          </div>
                        )}
                      <select
                        value={previewUserEmail}
                        onChange={(e) => setPreviewUserEmail(e.target.value)}
                        className="px-2 py-1 border border-gray-300 rounded bg-white text-xs"
                      >
                        {users.map((u) => (
                          <option key={u.id} value={u.email}>
                            {u.displayName} ({u.department})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="p-4 bg-white overflow-x-auto min-h-[120px]">
                    {displayedPreviewHtml ? (
                      <div dangerouslySetInnerHTML={{ __html: displayedPreviewHtml }} />
                    ) : (
                      <div className="text-xs text-gray-400">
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
        <div className="px-6 py-3.5 border-t border-gray-200 flex items-center justify-between bg-white">
          <div className="flex gap-2">
            <button
              disabled={stepIndex <= 0}
              onClick={() => stepIndex > 0 && setActiveStep(steps[stepIndex - 1].key)}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded text-xs font-semibold text-gray-700 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <button
              disabled={stepIndex >= steps.length - 1}
              onClick={() => stepIndex < steps.length - 1 && setActiveStep(steps[stepIndex + 1].key)}
              className="inline-flex items-center gap-1 px-4 py-1.5 bg-[#2563eb] text-white rounded text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Next <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-2">
            <button
              disabled={saving}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 border border-[#2563eb] text-[#2563eb] hover:bg-blue-50 rounded text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save
            </button>
            <button
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Save &amp; Publish
            </button>
          </div>
        </div>
      </div>

      {/* Add Condition Modal */}
      {condTarget && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-md p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Add {condTarget.scope === 'senders' ? 'Sender' : 'Recipient'} Condition</h4>
              <button onClick={() => setCondTarget(null)} className="text-gray-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Condition type</label>
              <select
                value={condType}
                onChange={(e) => setCondType(e.target.value as ConditionItem['type'])}
                className="w-full px-3 py-1.5 border border-gray-300 rounded"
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
                <label className="block text-xs font-semibold text-gray-600 mb-1">Pick user or enter comma-separated emails</label>
                <select
                  value=""
                  onChange={(e) =>
                    setCondValues((v) => (v ? `${v}, ${e.target.value}` : e.target.value))
                  }
                  className="w-full px-3 py-1.5 border border-gray-300 rounded mb-2"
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
                  placeholder="user1@northwind.io, user2@northwind.io"
                  className="w-full px-3 py-1.5 border border-gray-300 rounded"
                />
              </div>
            )}

            {condType === 'group_members' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Group name</label>
                <select
                  value=""
                  onChange={(e) =>
                    setCondValues((v) => (v ? `${v}, ${e.target.value}` : e.target.value))
                  }
                  className="w-full px-3 py-1.5 border border-gray-300 rounded mb-2"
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
                  className="w-full px-3 py-1.5 border border-gray-300 rounded"
                />
              </div>
            )}

            {condType === 'email_addresses' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Email patterns</label>
                <input
                  value={condValues}
                  onChange={(e) => setCondValues(e.target.value)}
                  placeholder="*@vipclient.com, ceo@partner.org"
                  className="w-full px-3 py-1.5 border border-gray-300 rounded"
                />
              </div>
            )}

            {condType === 'entra_filter' && (
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={condFilterField}
                  onChange={(e) => setCondFilterField(e.target.value)}
                  className="px-2 py-1.5 border border-gray-300 rounded text-xs"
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
                  className="px-2 py-1.5 border border-gray-300 rounded text-xs"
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
                  className="px-2 py-1.5 border border-gray-300 rounded text-xs"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setCondTarget(null)} className="px-3 py-1.5 text-xs text-gray-600 cursor-pointer">
                CANCEL
              </button>
              <button
                onClick={addCondition}
                className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
              >
                ADD CONDITION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Keyword Modal */}
      {kwBucket && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-md p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Add Keyword Phrase</h4>
              <button onClick={() => setKwBucket(null)} className="text-gray-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Phrase (supports * wildcards, case-insensitive)
              </label>
              <input
                value={kwPhrase}
                onChange={(e) => setKwPhrase(e.target.value)}
                placeholder="e.g. #nosig or *invoice*"
                className="w-full px-3 py-1.5 border border-gray-300 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Search in:</label>
              <select
                value={kwSearchIn}
                onChange={(e) => setKwSearchIn(e.target.value as KeywordCondition['searchIn'])}
                className="w-full px-3 py-1.5 border border-gray-300 rounded"
              >
                <option value="subject_and_body">Email subject and body</option>
                <option value="subject">Email subject only</option>
                <option value="body">Email body only</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={kwRemove}
                onChange={(e) => setKwRemove(e.target.checked)}
              />
              Remove this phrase from email subject and body
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setKwBucket(null)} className="px-3 py-1.5 text-xs text-gray-600 cursor-pointer">
                CANCEL
              </button>
              <button
                onClick={addKeyword}
                className="px-4 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded cursor-pointer"
              >
                ADD PHRASE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
