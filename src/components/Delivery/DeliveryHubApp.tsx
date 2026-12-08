import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode,
  Mail,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type {
  DirectoryUser,
  MailMessage,
  MicrosoftAuthStatus,
  SignatureRule,
  SimulationResult,
  Tenant,
} from '../../types/models.ts';
import { copyRichSignature, downloadTextFile } from '../../utils/clipboard.ts';

interface DeliveryHubAppProps {
  activeNav: string;
  tenant: Tenant | null;
  users: DirectoryUser[];
  rules: SignatureRule[];
  messages: MailMessage[];
  activeUserEmail: string;
  onRefreshMessages: () => Promise<void>;
  onGoToAdminSmtp: () => void;
}

export const DeliveryHubApp: React.FC<DeliveryHubAppProps> = ({
  activeNav,
  tenant,
  users,
  rules,
  messages,
  activeUserEmail,
  onRefreshMessages,
  onGoToAdminSmtp,
}) => {
  // Quick Use tab states
  const [selectedUserEmail, setSelectedUserEmail] = useState(
    activeUserEmail || users[0]?.email || ''
  );
  const sigRules = rules.filter((r) => r.kind === 'cloud' || r.kind === 'outlook');
  const [selectedRuleId, setSelectedRuleId] = useState(sigRules[0]?.id || '');
  const [renderedHtml, setRenderedHtml] = useState('');
  const [renderedPlain, setRenderedPlain] = useState('');
  const [copiedRich, setCopiedRich] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [guideClient, setGuideClient] = useState<'gmail' | 'outlook' | 'apple'>('gmail');

  // Mail Composer states
  const [fromEmail, setFromEmail] = useState(activeUserEmail || users[0]?.email || '');
  const [toEmailsText, setToEmailsText] = useState('client@acme-corp.example');
  const [subject, setSubject] = useState('Following up on our meeting');
  const [bodyText, setBodyText] = useState(
    'Hi Alex,\n\nThank you for taking time to connect today. Please reach out anytime if you have questions.\n\nBest regards,'
  );
  const [isReply, setIsReply] = useState(false);
  const [modeFilter, setModeFilter] = useState<'cloud' | 'outlook'>('cloud');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    message: MailMessage;
    evaluation: SimulationResult;
  } | null>(null);
  const [selectedLogMsg, setSelectedLogMsg] = useState<MailMessage | null>(messages[0] ?? null);
  const [msStatus, setMsStatus] = useState<MicrosoftAuthStatus | null>(null);

  useEffect(() => {
    api.getMicrosoftAuthStatus(tenant?.id).then((r) => setMsStatus(r.status)).catch(() => {});
  }, [tenant?.id]);

  useEffect(() => {
    if (activeUserEmail) {
      setSelectedUserEmail(activeUserEmail);
      setFromEmail(activeUserEmail);
    }
  }, [activeUserEmail]);

  useEffect(() => {
    if (!selectedRuleId && sigRules[0]) setSelectedRuleId(sigRules[0].id);
  }, [rules]);

  useEffect(() => {
    if (!selectedRuleId || !selectedUserEmail) return;
    api
      .renderRuleForUser(selectedRuleId, { userEmail: selectedUserEmail })
      .then((res) => {
        setRenderedHtml(res.html);
        setRenderedPlain(res.plainText);
      })
      .catch(() => {});
  }, [selectedRuleId, selectedUserEmail, users]);

  useEffect(() => {
    if (!selectedLogMsg && messages[0]) setSelectedLogMsg(messages[0]);
  }, [messages]);

  const handleSend = async (via: 'simulator' | 'smtp' | 'microsoft_graph') => {
    setSending(true);
    setSendError(null);
    try {
      const bodyParagraphs = bodyText
        .split('\n')
        .map((l) => `<p style="margin:0 0 8px 0;font-family:Arial,sans-serif;font-size:10pt;">${l || '&nbsp;'}</p>`)
        .join('');
      const quoted = isReply
        ? `<blockquote style="border-left:2px solid #ccc;padding-left:10px;color:#666;margin-top:16px;"><p>On Mon, Dec 5, 2026 Alex wrote:</p><p>Can you share the latest deck and pricing?</p></blockquote>`
        : '';
      const res = await api.sendMail({
        fromEmail,
        toEmails: toEmailsText
          .split(',')
          .map((e) => e.trim())
          .filter(Boolean),
        subject,
        bodyHtml: `${bodyParagraphs}${quoted}`,
        isReply,
        modeFilter,
        deliverVia: via,
      });
      setLastResult(res);
      setSelectedLogMsg(res.message);
      await onRefreshMessages();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const handleDownloadEml = async () => {
    const user = users.find((u) => u.email.toLowerCase() === selectedUserEmail.toLowerCase());
    const res = await fetch('/api/mail/eml', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromName: user?.displayName || selectedUserEmail,
        fromEmail: selectedUserEmail,
        toEmails: ['recipient@example.com'],
        subject: 'Sample Email with ZedTwo Signature',
        html: `<p>Hi,</p><p>Sample message body.</p>${renderedHtml}`,
        text: `Hi,\n\nSample message body.\n\n${renderedPlain}`,
      }),
    });
    const text = await res.text();
    downloadTextFile('signature-preview.eml', text, 'message/rfc822');
  };

  return (
    <div className="p-6 max-w-6xl space-y-6">
      {activeNav === 'quick-use' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">
              Get &amp; Use Your Email Signature Immediately
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Render any active signature for your user profile with all placeholders resolved, then copy directly into Gmail, Apple Mail, or any desktop/web email client.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#f8fafc] border border-gray-200 rounded-lg p-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">1. Select User Profile</label>
              <select
                value={selectedUserEmail}
                onChange={(e) => setSelectedUserEmail(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm bg-white"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.displayName} &mdash; {u.title} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">2. Select Signature Design / Rule</label>
              <select
                value={selectedRuleId}
                onChange={(e) => setSelectedRuleId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm bg-white"
              >
                {sigRules.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.kind === 'outlook' ? 'client' : r.kind})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={async () => {
                await copyRichSignature(renderedHtml, renderedPlain);
                setCopiedRich(true);
                setTimeout(() => setCopiedRich(false), 2500);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold rounded shadow-xs cursor-pointer"
            >
              {copiedRich ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedRich ? 'Copied Formatted Signature!' : 'COPY RICH SIGNATURE (ALL MAIL CLIENTS)'}
            </button>

            <button
              onClick={async () => {
                await navigator.clipboard.writeText(renderedHtml);
                setCopiedSource(true);
                setTimeout(() => setCopiedSource(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded cursor-pointer"
            >
              <FileCode className="w-4 h-4" />
              {copiedSource ? 'HTML Copied!' : 'Copy Raw HTML'}
            </button>

            <button
              onClick={() =>
                downloadTextFile(
                  'email-signature.html',
                  `<!doctype html><html><head><meta charset="utf-8"/></head><body>${renderedHtml}</body></html>`,
                  'text/html;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download .HTML
            </button>

            <button
              onClick={handleDownloadEml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded cursor-pointer"
            >
              <Mail className="w-4 h-4" /> Download .EML (with CID images)
            </button>
          </div>

          {/* Live Output Preview */}
          <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
            <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-700">
              Rendered Signature Preview (Email-Safe Table Markup)
            </div>
            <div className="p-6 overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderedHtml }} />
          </div>

          {/* Client Install Instructions */}
          <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-[#111827]">
              How to paste into your email app:
              {(['gmail', 'outlook', 'apple'] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setGuideClient(c)}
                  className={`px-3 py-1 rounded text-xs cursor-pointer capitalize ${
                    guideClient === c ? 'bg-[#dbeafe] text-[#1d4ed8]' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {c === 'apple' ? 'Apple Mail' : c === 'outlook' ? 'Desktop / Webmail' : 'Gmail'}
                </button>
              ))}
            </div>
            {guideClient === 'gmail' && (
              <ol className="list-decimal pl-5 space-y-1 text-gray-600">
                <li>Click <b>COPY RICH SIGNATURE</b> above.</li>
                <li>Open Gmail &rarr; Settings (gear icon) &rarr; <b>See all settings</b> &rarr; <b>General</b> &rarr; <b>Signature</b>.</li>
                <li>Click <b>Create new</b>, click inside the signature editor box, press <b>Cmd+V / Ctrl+V</b>, and click <b>Save Changes</b> at the bottom.</li>
              </ol>
            )}
            {guideClient === 'outlook' && (
              <ol className="list-decimal pl-5 space-y-1 text-gray-600">
                <li>Click <b>COPY RICH SIGNATURE</b> above (or download the Mail Client Add-in manifest from the Mail Client Add-in app).</li>
                <li>In your desktop or web email client: go to <b>Settings &rarr; Mail &rarr; Compose and reply</b> (or <b>Signatures</b>).</li>
                <li>Paste with <b>Cmd+V / Ctrl+V</b>, choose it for New messages / Replies, and click <b>Save</b>.</li>
              </ol>
            )}
            {guideClient === 'apple' && (
              <ol className="list-decimal pl-5 space-y-1 text-gray-600">
                <li>Click <b>COPY RICH SIGNATURE</b> above.</li>
                <li>Open Apple Mail &rarr; <b>Settings &rarr; Signatures</b> &rarr; create a new signature.</li>
                <li>Uncheck &quot;Always match my default message font&quot;, paste with <b>Cmd+V</b>, and close settings.</li>
              </ol>
            )}
          </div>
        </div>
      )}

      {activeNav === 'composer' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111827]">Mail Composer &amp; Live Rule Delivery</h2>
              <p className="text-xs text-gray-500">
                Send through the local rule simulator or live SMTP relay. Matching signatures, banners, CSAT surveys, keyword removals, and autoresponders execute automatically.
              </p>
            </div>
            {!tenant?.smtp.enabled && (
              <button
                onClick={onGoToAdminSmtp}
                className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer"
              >
                Configure SMTP credentials in Admin Panel &rarr;
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">From (Sender)</label>
                <select
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded bg-white"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.email}>
                      {u.displayName} ({u.email}) &mdash; {u.department}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  To (comma-separated)
                </label>
                <input
                  value={toEmailsText}
                  onChange={(e) => setToEmailsText(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Subject</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isReply} onChange={(e) => setIsReply(e.target.checked)} />
                  Send as Reply (tests conversation &amp; &quot;Under latest reply&quot; placement)
                </label>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as 'cloud' | 'outlook')}
                  className="px-2 py-1 border border-gray-300 rounded bg-white"
                >
                  <option value="cloud">Apply Cloud (server-side) rules</option>
                  <option value="outlook">Apply Client (add-in) rules</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Message Body (try typing <code>#nosig</code> to test keyword suppression)
                </label>
                <textarea
                  rows={6}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded text-sm"
                />
              </div>

              {sendError && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">
                  {sendError}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  disabled={sending}
                  onClick={() => handleSend('simulator')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {sending ? 'Processing...' : 'SEND TO SIMULATED INBOX'}
                </button>
                <button
                  disabled={sending || !tenant?.smtp.enabled}
                  onClick={() => handleSend('smtp')}
                  title={!tenant?.smtp.enabled ? 'Enable SMTP in Admin Panel first' : ''}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded disabled:opacity-45 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> SEND REAL EMAIL VIA SMTP
                </button>
                <button
                  disabled={sending || !msStatus?.connected || !msStatus?.canSendMail}
                  onClick={() => handleSend('microsoft_graph')}
                  title={
                    msStatus?.connected && msStatus?.canSendMail
                      ? `Send via Microsoft Graph as ${msStatus.accountEmail}`
                      : 'Connect Microsoft 365 in Admin Panel with Mail.Send permission'
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b0e14] hover:bg-[#181c24] text-white text-xs font-semibold rounded border border-[#2563eb] disabled:opacity-45 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[#3b82f6]" /> SEND VIA MICROSOFT 365
                </button>
              </div>
            </div>

            <div className="border border-gray-200 rounded-lg bg-white overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-700">
                Delivered Email Output (Click CSAT icons inside preview to test live Insights!)
              </div>
              {lastResult ? (
                <div className="p-4 space-y-3 overflow-y-auto flex-1">
                  <div className="text-xs space-y-1 border-b border-gray-100 pb-2">
                    <div>
                      <b>Applied Rules:</b>{' '}
                      {lastResult.message.appliedRuleNames.join(', ') || 'None (suppressed or no match)'}
                    </div>
                    <div>
                      <b>Subject:</b> {lastResult.message.subject}
                    </div>
                  </div>
                  <div
                    className="text-sm overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: lastResult.message.finalHtml }}
                  />
                  {lastResult.message.autoReplies.length > 0 && (
                    <div className="mt-4 p-3 rounded bg-amber-50 border border-amber-200 text-xs space-y-1">
                      <div className="font-bold text-amber-900">
                        Autoresponder Triggered ({lastResult.message.autoReplies[0].ruleName})
                      </div>
                      <div>To: {lastResult.message.autoReplies[0].to}</div>
                      <div
                        className="mt-2 bg-white p-2 rounded border border-amber-100"
                        dangerouslySetInnerHTML={{ __html: lastResult.message.autoReplies[0].html }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-gray-400">
                  Compose and send a message on the left to inspect the live rule-stamped email here.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeNav === 'sent-box' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#111827]">Sent Items &amp; Simulated Inbox Log</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 bg-white max-h-[540px] overflow-y-auto">
              {messages.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedLogMsg(m)}
                  className={`w-full text-left p-3 text-xs cursor-pointer ${
                    selectedLogMsg?.id === m.id ? 'bg-[#dbeafe]' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-[#111827]">
                    <span className="truncate">{m.subject}</span>
                    <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 ml-2">
                      {m.deliveredVia}
                    </span>
                  </div>
                  <div className="text-gray-600 mt-0.5 truncate">
                    {m.fromName} &rarr; {m.toEmails.join(', ')}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-1">
                    {new Date(m.sentAt).toLocaleString()}
                  </div>
                </button>
              ))}
            </div>
            <div className="lg:col-span-2 border border-gray-200 rounded-lg bg-white p-5 overflow-x-auto">
              {selectedLogMsg ? (
                <div className="space-y-3">
                  <div className="border-b border-gray-100 pb-3 text-xs space-y-1">
                    <div className="text-base font-bold text-[#111827]">{selectedLogMsg.subject}</div>
                    <div>
                      <b>From:</b> {selectedLogMsg.fromName} &lt;{selectedLogMsg.fromEmail}&gt;
                    </div>
                    <div>
                      <b>To:</b> {selectedLogMsg.toEmails.join(', ')}
                    </div>
                    <div>
                      <b>Applied Rules:</b> {selectedLogMsg.appliedRuleNames.join(', ') || 'None'}
                    </div>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: selectedLogMsg.finalHtml }} />
                </div>
              ) : (
                <div className="text-xs text-gray-400">Select a message to inspect.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
