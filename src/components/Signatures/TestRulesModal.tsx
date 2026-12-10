import React, { useState } from 'react';
import { CheckCircle2, Info, Play, X, XCircle } from 'lucide-react';
import { api } from '../../api/client.ts';
import type { DirectoryUser, SimulationResult, Tenant } from '../../types/models.ts';

interface TestRulesModalProps {
  tenant: Tenant | null;
  users: DirectoryUser[];
  onClose: () => void;
}

export const TestRulesModal: React.FC<TestRulesModalProps> = ({ tenant, users, onClose }) => {
  const [sendOnMode, setSendOnMode] = useState<'now' | 'custom'>('now');
  const [customDateTime, setCustomDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [fromEmail, setFromEmail] = useState(users[0]?.email || 'david.johnson@northwind.io');
  const [toEmail, setToEmail] = useState('client@acme-corp.example');
  const [subject, setSubject] = useState('Proposal follow-up');
  const [message, setMessage] = useState('Hi there,\n\nPlease find our updated proposal attached.\n\nBest regards,');
  const [isReply, setIsReply] = useState(false);
  const [modeFilter, setModeFilter] = useState<'cloud' | 'outlook' | 'all'>('cloud');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [previewTab, setPreviewTab] = useState<'html' | 'plain'>('html');

  const handleTestNow = async () => {
    setRunning(true);
    try {
      const bodyHtml = message
        .split('\n')
        .map((line) => `<p style="margin:0 0 8px 0;">${line || '&nbsp;'}</p>`)
        .join('');
      const res = await api.simulateRules({
        fromEmail,
        toEmails: toEmail
          .split(',')
          .map((e) => e.trim())
          .filter(Boolean),
        subject,
        bodyHtml,
        isReply,
        sendAt: sendOnMode === 'custom' ? new Date(customDateTime).toISOString() : undefined,
        modeFilter,
      });
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-[#2B374B] border border-[#80989B]/70 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col text-[#FFFFFB]">
        <div className="px-6 py-4 bg-[#12143D] border-b border-[#3D4F69] rounded-t-xl flex items-center justify-between">
          <h3 className="text-base font-bold text-[#FFFFFB]">Test rules</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Test rules modal"
            className="text-[#98AEB1] hover:text-[#FFFFFB] cursor-pointer p-1 rounded"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          <p className="text-[#98AEB1] leading-relaxed">
            Create a test email to see if it triggers any rules. Pick a date and time if your rules run on the Scheduler. If your rules are triggered by keywords, type them in the email body or subject.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-center">
            <label className="font-semibold text-[#E6ECEE]">Send on:</label>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={sendOnMode}
                onChange={(e) => setSendOnMode(e.target.value as 'now' | 'custom')}
                className="zt-input py-1.5 w-auto"
              >
                <option value="now">Now</option>
                <option value="custom">Specific date &amp; time</option>
              </select>
              {sendOnMode === 'custom' && (
                <input
                  type="datetime-local"
                  value={customDateTime}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="zt-input py-1.5 w-auto"
                />
              )}
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'cloud' | 'outlook' | 'all')}
                className="zt-input py-1.5 w-auto"
              >
                <option value="cloud">Evaluate Cloud (server-side) rules</option>
                <option value="outlook">Evaluate Client (add-in) rules</option>
                <option value="all">Evaluate All signature rules</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-[#E6ECEE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isReply}
                  onChange={(e) => setIsReply(e.target.checked)}
                  className="accent-[#2792C3]"
                />
                Simulate reply/forward
              </label>
            </div>

            <label className="font-semibold text-[#E6ECEE]">From:</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                className="zt-input py-1.5 flex-1"
              />
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setFromEmail(e.target.value);
                }}
                aria-label="Pick sender from directory"
                className="zt-input py-1.5 sm:w-56"
              >
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.displayName} ({u.department})
                  </option>
                ))}
              </select>
            </div>

            <label className="font-semibold text-[#E6ECEE]">To:</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="Type email address here or pick preset"
                className="zt-input py-1.5 flex-1"
              />
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setToEmail(e.target.value);
                }}
                aria-label="Quick pick recipient"
                className="zt-input py-1.5 sm:w-56"
              >
                <option value="">Quick pick...</option>
                <option value="partner@acme-corp.example">External (partner@acme-corp.example)</option>
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    Internal: {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <label className="font-semibold text-[#E6ECEE]">Subject:</label>
            <div>
              <input
                maxLength={300}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Type email subject here"
                className="zt-input py-1.5"
              />
              <div className="text-right text-[11px] text-[#98AEB1] mt-0.5 tabular-nums">{subject.length}/300</div>
            </div>

            <label className="font-semibold text-[#E6ECEE] self-start pt-1.5">Email message:</label>
            <div>
              <textarea
                rows={4}
                maxLength={6000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message here if your rules are based on keywords."
                className="zt-input py-2"
              />
              <div className="text-right text-[11px] text-[#98AEB1] mt-0.5 tabular-nums">{message.length}/6000</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[#98AEB1]">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[#5EC4D4] shrink-0" aria-hidden="true" />
              <span>
                Directory attributes cached &amp; synced (last update:{' '}
                {tenant ? new Date(tenant.lastEntraSyncAt).toLocaleString() : 'just now'}).
              </span>
            </div>
            <button
              type="button"
              onClick={handleTestNow}
              disabled={running}
              className="zt-btn-primary py-2"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" /> {running ? 'TESTING...' : 'TEST NOW'}
            </button>
          </div>

          {result && (
            <div className="border-t border-[#3D4F69] pt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#3D4F69] rounded-xl p-3.5 bg-[#12143D]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#98AEB1] mb-2.5">
                    Rule Evaluation Trace
                  </div>
                  <div className="space-y-2">
                    {result.matchedRules.map((mr) => (
                      <div
                        key={mr.ruleId}
                        className={`p-2.5 rounded-lg border text-xs ${
                          mr.matched
                            ? 'bg-[#232B45] border-[#34D399]/55 text-[#6EE7B7]'
                            : 'bg-[#2B374B] border-[#3D4F69] text-[#98AEB1]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="flex items-center gap-1.5">
                            {mr.matched ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-[#98AEB1] shrink-0" aria-hidden="true" />
                            )}
                            <span className={mr.matched ? 'text-[#FFFFFB]' : 'text-[#E6ECEE]'}>
                              {mr.ruleName}
                            </span>
                          </span>
                          <span className="uppercase text-[10px] opacity-85 font-mono">{mr.kind}</span>
                        </div>
                        <div className="mt-1 text-[11px] opacity-90">{mr.reasons.join(' • ')}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Email paper viewport inside dark studio frame */}
                <div className="border border-[#80989B]/70 rounded-xl overflow-hidden bg-[#12143D]">
                  <div className="px-3.5 py-2.5 bg-[#12143D] border-b border-[#3D4F69] flex items-center justify-between gap-2">
                    <div
                      className="text-xs font-bold text-[#FFFFFB] min-w-0 truncate"
                      title={`Resulting Email Preview (${result.appliedRuleNames.join(', ') || 'No signature applied'})`}
                    >
                      Resulting Email Preview ({result.appliedRuleNames.join(', ') || 'No signature applied'})
                    </div>
                    <div className="flex gap-1 text-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('html')}
                        className={`px-2.5 py-0.5 rounded-md whitespace-nowrap cursor-pointer ${
                          previewTab === 'html' ? 'bg-[#2792C3] text-[#17184B] font-bold' : 'text-[#98AEB1] hover:text-[#FFFFFB]'
                        }`}
                      >
                        HTML
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('plain')}
                        className={`px-2.5 py-0.5 rounded-md whitespace-nowrap cursor-pointer ${
                          previewTab === 'plain' ? 'bg-[#2792C3] text-[#17184B] font-bold' : 'text-[#98AEB1] hover:text-[#FFFFFB]'
                        }`}
                      >
                        Plain text
                      </button>
                    </div>
                  </div>
                  <div className="px-3.5 py-2 text-xs border-b border-[#3D4F69] text-[#E6ECEE] bg-[#2B374B]">
                    <b>Subject:</b> {result.cleanedSubject}
                  </div>
                  {previewTab === 'html' ? (
                    <div
                      className="p-4 text-sm bg-white text-gray-900 overflow-x-auto max-h-72 overflow-y-auto [&_img]:max-w-full [&_img]:h-auto [&_table]:max-w-full"
                      dangerouslySetInnerHTML={{ __html: result.finalHtml }}
                    />
                  ) : (
                    <pre className="p-4 text-xs whitespace-pre-wrap font-mono text-[#E6ECEE] bg-[#141742] max-h-72 overflow-y-auto">
                      {result.finalPlain}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
