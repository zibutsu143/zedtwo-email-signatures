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
    <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#111827]">Test rules</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-sm">
          <p className="text-gray-600 text-[13px]">
            Create a test email to see if it triggers any rules. Pick a date and time if your rules run on the Scheduler. If your rules are triggered by keywords, type them in the email body or subject.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-center">
            <label className="font-semibold text-gray-700 text-xs">Send on:</label>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={sendOnMode}
                onChange={(e) => setSendOnMode(e.target.value as 'now' | 'custom')}
                className="px-3 py-1.5 border border-gray-300 rounded text-sm"
              >
                <option value="now">Now</option>
                <option value="custom">Specific date &amp; time</option>
              </select>
              {sendOnMode === 'custom' && (
                <input
                  type="datetime-local"
                  value={customDateTime}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 rounded text-sm"
                />
              )}
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'cloud' | 'outlook' | 'all')}
                className="px-3 py-1.5 border border-gray-300 rounded text-sm"
              >
                <option value="cloud">Evaluate Cloud (server-side) rules</option>
                <option value="outlook">Evaluate Client (add-in) rules</option>
                <option value="all">Evaluate All signature rules</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isReply}
                  onChange={(e) => setIsReply(e.target.checked)}
                />
                Simulate reply/forward
              </label>
            </div>

            <label className="font-semibold text-gray-700 text-xs">From:</label>
            <div className="flex gap-2">
              <input
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                className="flex-1 px-3 py-1.5 border border-gray-300 rounded text-sm"
              />
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setFromEmail(e.target.value);
                }}
                className="px-3 py-1.5 border border-gray-300 rounded text-xs bg-white"
              >
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.displayName} ({u.department})
                  </option>
                ))}
              </select>
            </div>

            <label className="font-semibold text-gray-700 text-xs">To:</label>
            <div className="flex gap-2">
              <input
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="Type email address here or pick preset"
                className="flex-1 px-3 py-1.5 border border-gray-300 rounded text-sm"
              />
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setToEmail(e.target.value);
                }}
                className="px-3 py-1.5 border border-gray-300 rounded text-xs bg-white"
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

            <label className="font-semibold text-gray-700 text-xs">Subject:</label>
            <div>
              <input
                maxLength={300}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Type email subject here"
                className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
              />
              <div className="text-right text-[11px] text-gray-400 mt-0.5">{subject.length}/300</div>
            </div>

            <label className="font-semibold text-gray-700 text-xs self-start pt-1.5">Email message:</label>
            <div>
              <textarea
                rows={4}
                maxLength={6000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message here if your rules are based on keywords."
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
              />
              <div className="text-right text-[11px] text-gray-400 mt-0.5">{message.length}/6000</div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-gray-500">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400 shrink-0" />
              <span>
                Directory attributes cached &amp; synced (last update:{' '}
                {tenant ? new Date(tenant.lastEntraSyncAt).toLocaleString() : 'just now'}).
              </span>
            </div>
            <button
              onClick={handleTestNow}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> {running ? 'TESTING...' : 'TEST NOW'}
            </button>
          </div>

          {result && (
            <div className="border-t border-gray-200 pt-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-gray-200 rounded-md p-3 bg-gray-50">
                  <div className="text-xs font-bold uppercase text-gray-500 mb-2">
                    Rule Evaluation Trace
                  </div>
                  <div className="space-y-2">
                    {result.matchedRules.map((mr) => (
                      <div
                        key={mr.ruleId}
                        className={`p-2 rounded border text-xs ${
                          mr.matched
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-white border-gray-200 text-gray-600'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="flex items-center gap-1.5">
                            {mr.matched ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-gray-400" />
                            )}
                            {mr.ruleName}
                          </span>
                          <span className="uppercase text-[10px] opacity-75">{mr.kind}</span>
                        </div>
                        <div className="mt-0.5 text-[11px]">{mr.reasons.join(' • ')}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-gray-200 rounded-md overflow-hidden bg-white">
                  <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-2">
                    <div
                      className="text-xs font-bold text-gray-700 min-w-0 truncate"
                      title={`Resulting Email Preview (${result.appliedRuleNames.join(', ') || 'No signature applied'})`}
                    >
                      Resulting Email Preview ({result.appliedRuleNames.join(', ') || 'No signature applied'})
                    </div>
                    <div className="flex gap-1 text-xs shrink-0">
                      <button
                        onClick={() => setPreviewTab('html')}
                        className={`px-2 py-0.5 rounded whitespace-nowrap cursor-pointer ${
                          previewTab === 'html' ? 'bg-[#2563eb] text-white' : 'text-gray-600'
                        }`}
                      >
                        HTML
                      </button>
                      <button
                        onClick={() => setPreviewTab('plain')}
                        className={`px-2 py-0.5 rounded whitespace-nowrap cursor-pointer ${
                          previewTab === 'plain' ? 'bg-[#2563eb] text-white' : 'text-gray-600'
                        }`}
                      >
                        Plain text
                      </button>
                    </div>
                  </div>
                  <div className="p-3 text-xs border-b border-gray-100 text-gray-600">
                    <b>Subject:</b> {result.cleanedSubject}
                  </div>
                  {previewTab === 'html' ? (
                    <div
                      className="p-4 text-sm overflow-x-auto max-h-72 overflow-y-auto [&_img]:max-w-full [&_img]:h-auto [&_table]:max-w-full"
                      dangerouslySetInnerHTML={{ __html: result.finalHtml }}
                    />
                  ) : (
                    <pre className="p-4 text-xs whitespace-pre-wrap font-mono text-gray-700 max-h-72 overflow-y-auto">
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
