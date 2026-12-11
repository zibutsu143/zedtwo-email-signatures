import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api/client.ts';
import type { Survey, SurveyResponse, TrackedLink } from '../../types/models.ts';

interface InsightsAppProps {
  activeNav: string;
  surveys: Survey[];
  trackedLinks: TrackedLink[];
  onRefresh: () => Promise<void>;
}

type InsightsSubTab =
  | 'dashboard'
  | 'feed'
  | 'people'
  | 'departments'
  | 'titles'
  | 'cities'
  | 'notifications';

export const InsightsApp: React.FC<InsightsAppProps> = ({
  activeNav,
  surveys,
  trackedLinks,
  onRefresh,
}) => {
  const [selectedSurveyId, setSelectedSurveyId] = useState(surveys[0]?.id || '');
  const [days, setDays] = useState(30);
  const [subTab, setSubTab] = useState<InsightsSubTab>('dashboard');
  const [sentimentFilter, setSentimentFilter] = useState<'all' | 'positive' | 'neutral' | 'negative'>('all');
  const [insights, setInsights] = useState<Awaited<ReturnType<typeof api.getInsights>> | null>(null);
  const [wizardSurvey, setWizardSurvey] = useState<Partial<Survey> | null>(null);
  const [notifSaved, setNotifSaved] = useState(false);
  const [notifRecipientsText, setNotifRecipientsText] = useState('');

  useEffect(() => {
    if (!selectedSurveyId && surveys[0]) {
      setSelectedSurveyId(surveys[0].id);
    }
  }, [surveys]);

  const loadInsights = async () => {
    if (!selectedSurveyId) return;
    const data = await api.getInsights(selectedSurveyId, days);
    setInsights(data);
  };

  useEffect(() => {
    loadInsights().catch(() => {});
  }, [selectedSurveyId, days, surveys]);

  const activeSurvey = surveys.find((s) => s.id === selectedSurveyId) ?? surveys[0];

  useEffect(() => {
    setNotifRecipientsText(activeSurvey?.notifications.recipients.join(', ') || '');
  }, [activeSurvey?.id, activeSurvey?.notifications.recipients]);

  if (activeNav === 'link-clicks') {
    return (
      <div className="p-6 max-w-5xl space-y-4 text-[#0B0B0D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">Link &amp; Banner Click Tracking</h2>
            <p className="text-xs text-[#53727D] mt-0.5">
              Links inserted with local tracking (/t/...) record real click counts and preserve UTM tags for Google Analytics, Woopra, or Matomo.
            </p>
          </div>
          <button
            onClick={onRefresh}
            className="zt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
        </div>
        <div className="zt-table-wrap overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="zt-table-head">
              <tr>
                <th className="py-2.5 px-4">Label</th>
                <th className="py-2.5 px-4">Destination &amp; UTM</th>
                <th className="py-2.5 px-4">Provider</th>
                <th className="py-2.5 px-4 text-right">Clicks</th>
                <th className="py-2.5 px-4 text-right">Test Redirect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C2D5DC]">
              {trackedLinks.map((l) => (
                <tr key={l.id} className="hover:bg-[#EBF3F5]/65 transition-colors">
                  <td className="py-3 px-4 font-semibold text-[#0B0B0D]">{l.label}</td>
                  <td className="py-3 px-4 text-xs text-[#1E293B]">
                    <div className="break-all">{l.destinationUrl}</div>
                    {l.utmCampaign && (
                      <div className="text-[#53727D] font-mono text-[11px] mt-0.5">
                        utm_campaign={l.utmCampaign} &middot; utm_source={l.utmSource}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#1E293B] whitespace-nowrap">{l.trackingProvider.replace('_', ' ')}</td>
                  <td className="py-3 px-4 text-right font-bold text-[#192F60] tabular-nums">{l.clicks}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <a
                      href={`/t/${l.id}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setTimeout(onRefresh, 600)}
                      className="inline-flex items-center gap-1 text-xs text-[#155E8A] hover:text-[#192F60] hover:underline"
                    >
                      Test click <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeNav === 'surveys') {
    return (
      <div className="p-6 max-w-5xl space-y-4 text-[#0B0B0D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">One-click CSAT surveys</h2>
            <p className="text-xs text-[#53727D] mt-0.5">
              Create interactive rating surveys, customize the live Thank You page, and embed them in email signatures.
            </p>
          </div>
          <button
            onClick={() =>
              setWizardSurvey({
                name: 'New CSAT Survey',
                scale: 5,
                iconStyle: 'smileys',
                iconSize: 28,
                questionText: 'How satisfied are you with our response?',
                labels: ['Very unhappy', 'Unhappy', 'Neutral', 'Happy', 'Very happy'],
                thankYou: {
                  logoUrl: '',
                  title: 'Thank you for rating us!',
                  message: 'Your response helps us continually improve our service.',
                  allowComments: true,
                  commentPrompt: 'Optional: share additional details:',
                },
              })
            }
            className="zt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> CREATE SURVEY
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {surveys.map((s) => (
            <div key={s.id} className="zt-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-[#0B0B0D] truncate">{s.name}</h3>
                  <div className="text-xs text-[#53727D] tabular-nums">
                    {s.scale}-point scale &middot; {s.iconStyle}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setWizardSurvey(structuredClone(s))}
                    className="zt-btn-secondary px-2.5 py-1 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={async () => {
                      await api.cloneSurvey(s.id);
                      await onRefresh();
                    }}
                    className="zt-btn-secondary p-1.5"
                    title="Clone"
                    aria-label={`Clone ${s.name}`}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteSurvey(s.id);
                      await onRefresh();
                    }}
                    className="p-1.5 border border-[#B91C1C]/40 bg-[#FEE2E2] rounded-md text-[#991B1B] hover:bg-[#B91C1C] hover:text-[#F8FBF8] cursor-pointer transition-colors"
                    title="Delete survey"
                    aria-label={`Delete ${s.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 bg-[#FFFFFF] rounded-lg border border-[#C2D5DC] text-xs space-y-2.5">
                <div className="font-semibold text-[#0B0B0D]">{s.questionText}</div>
                <div className="flex flex-wrap items-center gap-2">
                  {Array.from({ length: s.scale }, (_, i) => i + 1).map((score) => (
                    <a
                      key={score}
                      href={`/survey/${s.id}/rate?score=${score}&sender=marcus.chen@northwind.io`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setTimeout(loadInsights, 700)}
                      className="px-2.5 py-1 bg-[#EBF3F5] border border-[#53727D]/60 rounded-md hover:border-[#192F60] text-[#192F60] hover:bg-[#DCE8EC] font-semibold tabular-nums transition-colors"
                    >
                      Rate {score}/{s.scale}
                    </a>
                  ))}
                </div>
                <div className="text-[11px] text-[#53727D]">
                  Click any rating button above to test the live public Thank You page and record a rating in Insights!
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Survey Builder Modal */}
        {wizardSurvey && (
          <div className="fixed inset-0 bg-[#0B0B0D]/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="zt-card-elevated shadow-2xl w-full max-w-xl p-5 space-y-4 text-sm text-[#0B0B0D] max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
                <h4 className="font-bold text-base text-[#0B0B0D]">
                  {wizardSurvey.id ? 'Edit One-Click Survey' : 'Create One-Click Survey'}
                </h4>
                <button
                  onClick={() => setWizardSurvey(null)}
                  className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                  aria-label="Close survey builder"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Survey Name</label>
                  <input
                    value={wizardSurvey.name || ''}
                    onChange={(e) => setWizardSurvey({ ...wizardSurvey, name: e.target.value })}
                    className="zt-input w-full"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1E293B] mb-1">
                      Rating Scale {wizardSurvey.id && '(locked after creation)'}
                    </label>
                    <select
                      disabled={Boolean(wizardSurvey.id)}
                      value={wizardSurvey.scale || 5}
                      onChange={(e) =>
                        setWizardSurvey({ ...wizardSurvey, scale: Number(e.target.value) as 3 | 4 | 5 })
                      }
                      className="zt-input w-full disabled:opacity-50"
                    >
                      <option value={3}>3-point</option>
                      <option value={4}>4-point</option>
                      <option value={5}>5-point</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1E293B] mb-1">Icon Style</label>
                    <select
                      value={wizardSurvey.iconStyle || 'smileys'}
                      onChange={(e) =>
                        setWizardSurvey({
                          ...wizardSurvey,
                          iconStyle: e.target.value as Survey['iconStyle'],
                        })
                      }
                      className="zt-input w-full"
                    >
                      <option value="smileys">Smileys</option>
                      <option value="stars">Stars</option>
                      <option value="thumbs">Thumbs</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1">Survey Prompt Question</label>
                  <input
                    value={wizardSurvey.questionText || ''}
                    onChange={(e) => setWizardSurvey({ ...wizardSurvey, questionText: e.target.value })}
                    className="zt-input w-full"
                  />
                </div>
                <div className="border-t border-[#C2D5DC] pt-3 space-y-2">
                  <div className="font-semibold text-[#0B0B0D]">Thank You Page Design</div>
                  <input
                    value={wizardSurvey.thankYou?.title || ''}
                    onChange={(e) =>
                      setWizardSurvey({
                        ...wizardSurvey,
                        thankYou: { ...wizardSurvey.thankYou!, title: e.target.value },
                      })
                    }
                    placeholder="Thank you title"
                    className="zt-input w-full"
                  />
                  <textarea
                    rows={2}
                    value={wizardSurvey.thankYou?.message || ''}
                    onChange={(e) =>
                      setWizardSurvey({
                        ...wizardSurvey,
                        thankYou: { ...wizardSurvey.thankYou!, message: e.target.value },
                      })
                    }
                    placeholder="Thank you message"
                    className="zt-input w-full"
                  />
                  <label className="flex items-center gap-2 cursor-pointer text-[#1E293B]">
                    <input
                      type="checkbox"
                      checked={wizardSurvey.thankYou?.allowComments ?? true}
                      onChange={(e) =>
                        setWizardSurvey({
                          ...wizardSurvey,
                          thankYou: { ...wizardSurvey.thankYou!, allowComments: e.target.checked },
                        })
                      }
                      className="accent-[#192F60]"
                    />
                    Allow respondents to submit follow-up comments
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setWizardSurvey(null)} className="zt-btn-secondary px-4 py-1.5 text-xs">
                  CANCEL
                </button>
                <button
                  onClick={async () => {
                    if (wizardSurvey.id) {
                      await api.updateSurvey(wizardSurvey.id, wizardSurvey);
                    } else {
                      await api.createSurvey(wizardSurvey);
                    }
                    setWizardSurvey(null);
                    await onRefresh();
                  }}
                  className="zt-btn-primary px-4 py-1.5 text-xs"
                >
                  SAVE SURVEY
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main Insights Dashboard
  const summary = insights?.summary;
  const feed = (insights?.feed ?? []).filter((r) =>
    sentimentFilter === 'all' ? true : r.sentiment === sentimentFilter
  );

  const renderGroupTable = (
    rows: { label: string; positive: number; neutral: number; negative: number; total: number; csatPercent: number }[]
  ) => (
    <div className="zt-table-wrap overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="zt-table-head">
          <tr>
            <th className="py-2.5 px-4">Group / Name</th>
            <th className="py-2.5 px-4 text-right">Total</th>
            <th className="py-2.5 px-4 text-right text-[#166534]">Positive</th>
            <th className="py-2.5 px-4 text-right text-[#92400E]">Neutral</th>
            <th className="py-2.5 px-4 text-right text-[#991B1B]">Negative</th>
            <th className="py-2.5 px-4 w-48">CSAT Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#C2D5DC]">
          {rows.map((r) => (
            <tr key={r.label} className="hover:bg-[#EBF3F5]/65 transition-colors">
              <td className="py-2.5 px-4 font-semibold text-[#0B0B0D]">{r.label}</td>
              <td className="py-2.5 px-4 text-right text-[#1E293B] tabular-nums">{r.total}</td>
              <td className="py-2.5 px-4 text-right text-[#166534] font-medium tabular-nums">{r.positive}</td>
              <td className="py-2.5 px-4 text-right text-[#92400E] font-medium tabular-nums">{r.neutral}</td>
              <td className="py-2.5 px-4 text-right text-[#991B1B] font-medium tabular-nums">{r.negative}</td>
              <td className="py-2.5 px-4">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-[#DCE8EC] border border-[#C2D5DC] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#166534] rounded-full"
                      style={{ width: `${r.csatPercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold w-10 text-right text-[#0B0B0D] tabular-nums">{r.csatPercent}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="p-6 max-w-6xl space-y-5 text-[#0B0B0D]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold text-[#0B0B0D] tracking-tight">ZedTwo Insights</h2>
          <select
            value={selectedSurveyId}
            onChange={(e) => setSelectedSurveyId(e.target.value)}
            aria-label="Select CSAT survey"
            className="zt-input font-medium"
          >
            {surveys.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Insights date window"
            className="zt-input text-xs"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last 12 months</option>
          </select>
          <a
            href={`/api/insights/${selectedSurveyId}/export.csv`}
            className="zt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Download className="w-3.5 h-3.5 text-[#155E8A]" aria-hidden="true" /> Export CSV
          </a>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="border-b border-[#C2D5DC] flex flex-wrap gap-5 text-sm">
        {(
          [
            ['dashboard', 'Dashboard'],
            ['feed', 'Feed'],
            ['people', 'People'],
            ['departments', 'Departments'],
            ['titles', 'Job titles'],
            ['cities', 'Cities'],
            ['notifications', 'Notifications'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`pb-2.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              subTab === id
                ? 'border-[#192F60] text-[#192F60] font-semibold'
                : 'border-transparent text-[#53727D] hover:text-[#0B0B0D]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'dashboard' && summary && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="zt-card p-4">
              <div className="text-xs text-[#53727D] font-semibold">Overall CSAT Score</div>
              <div className="text-3xl font-bold text-[#166534] mt-1 tabular-nums">{summary.csatPercent}%</div>
              <div className="text-[11px] text-[#53727D] mt-1 tabular-nums">
                {summary.positiveCount} positive of {summary.totalValid} valid
              </div>
            </div>
            <div className="zt-card p-4">
              <div className="text-xs text-[#53727D] font-semibold">Positive Ratings</div>
              <div className="text-3xl font-bold text-[#0B0B0D] mt-1 tabular-nums">{summary.positiveCount}</div>
            </div>
            <div className="zt-card p-4">
              <div className="text-xs text-[#53727D] font-semibold">Neutral Ratings</div>
              <div className="text-3xl font-bold text-[#92400E] mt-1 tabular-nums">{summary.neutralCount}</div>
            </div>
            <div className="zt-card p-4">
              <div className="text-xs text-[#53727D] font-semibold">Negative Ratings</div>
              <div className="text-3xl font-bold text-[#991B1B] mt-1 tabular-nums">{summary.negativeCount}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="zt-card p-4">
              <h4 className="font-semibold text-sm text-[#0B0B0D] mb-3">Department Performance</h4>
              {renderGroupTable(insights?.byDepartment ?? [])}
            </div>
            <div className="zt-card p-4">
              <h4 className="font-semibold text-sm text-[#0B0B0D] mb-3">Recent Comments &amp; Ratings</h4>
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {(insights?.feed ?? []).slice(0, 6).map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-[#C2D5DC] bg-[#FFFFFF] text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B0B0D]">{r.senderName}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold tabular-nums whitespace-nowrap ${
                          r.sentiment === 'positive'
                            ? 'bg-[#DCFCE7] text-[#166534] border border-[#15803D]/40'
                            : r.sentiment === 'neutral'
                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/40'
                            : 'bg-[#FEE2E2] text-[#991B1B] border border-[#B91C1C]/40'
                        }`}
                      >
                        {r.score}/{activeSurvey?.scale || 5} &middot; {r.sentiment}
                      </span>
                    </div>
                    {r.comment && <p className="text-[#1E293B] mt-1.5">&ldquo;{r.comment}&rdquo;</p>}
                    <div className="text-[11px] text-[#53727D] mt-1 tabular-nums">
                      From {r.recipientEmail} &middot; {new Date(r.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'feed' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#1E293B]">Filter sentiment:</span>
            {(['all', 'positive', 'neutral', 'negative'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSentimentFilter(s)}
                className={`px-3 py-1 rounded-md border cursor-pointer capitalize transition-colors ${
                  sentimentFilter === s
                    ? 'bg-[#192F60] text-[#F8FBF8] border-[#192F60] font-bold'
                    : 'bg-[#FFFFFF] text-[#1E293B] border-[#53727D]/60 hover:bg-[#EBF3F5]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {feed.map((r: SurveyResponse) => (
              <div
                key={r.id}
                className={`zt-card p-3.5 text-sm flex flex-wrap items-center justify-between gap-3 ${
                  r.markedFalse ? 'opacity-55' : ''
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold tabular-nums whitespace-nowrap ${
                        r.sentiment === 'positive'
                          ? 'bg-[#DCFCE7] text-[#166534] border border-[#15803D]/40'
                          : r.sentiment === 'neutral'
                          ? 'bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/40'
                          : 'bg-[#FEE2E2] text-[#991B1B] border border-[#B91C1C]/40'
                      }`}
                    >
                      Score {r.score}
                    </span>
                    <span className="font-semibold text-[#0B0B0D]">{r.senderName}</span>
                    <span className="text-xs text-[#53727D]">
                      ({r.senderDepartment} &bull; {r.senderCity})
                    </span>
                    {r.markedFalse && (
                      <span className="text-xs text-[#991B1B] font-semibold">[Marked false]</span>
                    )}
                  </div>
                  {r.comment && <p className="text-[#1E293B] text-xs mt-1.5">&ldquo;{r.comment}&rdquo;</p>}
                  <div className="text-[11px] text-[#53727D] mt-1 tabular-nums">
                    Rated by {r.recipientEmail} &middot; Rule: {r.ruleName} &middot;{' '}
                    {new Date(r.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await api.markSurveyResponseFalse(
                      r.id,
                      !r.markedFalse,
                      !r.markedFalse ? 'Admin flagged' : ''
                    );
                    await loadInsights();
                  }}
                  className="zt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs shrink-0"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                  {r.markedFalse ? 'Restore rating' : 'Mark as false rating'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'people' && renderGroupTable(insights?.byPerson ?? [])}
      {subTab === 'departments' && renderGroupTable(insights?.byDepartment ?? [])}
      {subTab === 'titles' && renderGroupTable(insights?.byTitle ?? [])}
      {subTab === 'cities' && renderGroupTable(insights?.byCity ?? [])}

      {subTab === 'notifications' && activeSurvey && (
        <div className="max-w-lg zt-card p-5 space-y-3 text-sm">
          <h4 className="font-semibold text-[#0B0B0D]">Survey Alert &amp; Digest Notifications</h4>
          <label className="flex items-center gap-2 cursor-pointer text-[#1E293B]">
            <input
              type="checkbox"
              checked={activeSurvey.notifications.enabled}
              onChange={async (e) => {
                await api.updateSurvey(activeSurvey.id, {
                  notifications: { ...activeSurvey.notifications, enabled: e.target.checked },
                });
                await onRefresh();
              }}
              className="accent-[#192F60]"
            />
            Enable email digest / threshold notifications
          </label>
          <div className="text-xs space-y-3">
            <div>
              <label className="block font-semibold text-[#1E293B] mb-1">Frequency</label>
              <select
                value={activeSurvey.notifications.frequency}
                onChange={async (e) => {
                  await api.updateSurvey(activeSurvey.id, {
                    notifications: {
                      ...activeSurvey.notifications,
                      frequency: e.target.value as Survey['notifications']['frequency'],
                    },
                  });
                  await onRefresh();
                }}
                className="zt-input w-full"
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label htmlFor="insights-notif-recipients" className="block font-semibold text-[#1E293B] mb-1">
                Recipient emails (up to 5, comma-separated)
              </label>
              <div className="flex gap-2">
                <input
                  id="insights-notif-recipients"
                  name="notifRecipients"
                  value={notifRecipientsText}
                  onChange={(e) => {
                    setNotifRecipientsText(e.target.value);
                    setNotifSaved(false);
                  }}
                  placeholder="alerts@company.com, lead@company.com"
                  className="zt-input flex-1"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const list = notifRecipientsText
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean)
                      .slice(0, 5);
                    await api.updateSurvey(activeSurvey.id, {
                      notifications: { ...activeSurvey.notifications, recipients: list },
                    });
                    setNotifSaved(true);
                    await onRefresh();
                  }}
                  className="zt-btn-secondary shrink-0 px-3"
                >
                  Save Recipients
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-[#1E293B]">
              <input
                type="checkbox"
                checked={activeSurvey.notifications.onlyNegativeOrNeutral}
                onChange={async (e) => {
                  await api.updateSurvey(activeSurvey.id, {
                    notifications: {
                      ...activeSurvey.notifications,
                      onlyNegativeOrNeutral: e.target.checked,
                    },
                  });
                  await onRefresh();
                }}
                className="accent-[#192F60]"
              />
              Notify only on negative or neutral ratings
            </label>
          </div>
          {notifSaved && (
            <div className="text-xs text-[#166534] font-medium flex items-center gap-1">
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> Notification rules updated.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
