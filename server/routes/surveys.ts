import { Router } from 'express';
import crypto from 'node:crypto';
import {
  deleteSurvey,
  findUserByEmail,
  getDb,
  getRule,
  getSurvey,
  listSurveyResponses,
  listSurveys,
  listTenants,
  saveSurvey,
  saveSurveyResponse,
} from '../db.ts';
import { entityBelongsToTenant, resolveTenantContext } from '../services/tenantIsolation.ts';
import type { Survey, SurveyResponse } from '../../src/types/models.ts';

export const surveysRouter = Router();

function computeSentiment(score: number, scale: 3 | 4 | 5): 'positive' | 'neutral' | 'negative' {
  if (scale === 3) {
    if (score >= 3) return 'positive';
    if (score === 2) return 'neutral';
    return 'negative';
  }
  if (scale === 4) {
    if (score >= 3) return 'positive';
    return 'negative';
  }
  if (score >= 4) return 'positive';
  if (score === 3) return 'neutral';
  return 'negative';
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

surveysRouter.get('/api/surveys', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  res.json({
    surveys: listSurveys(db).filter((s) => entityBelongsToTenant(s, tenant.id, primaryTenantId)),
  });
});

surveysRouter.post('/api/surveys', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant } = resolveTenantContext(listTenants(db), session?.tenantId);
  const body = req.body as Partial<Survey>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: 'Survey name is required' });
    return;
  }
  const scale = (body.scale === 3 || body.scale === 4 || body.scale === 5 ? body.scale : 5) as 3 | 4 | 5;
  const survey: Survey = {
    id: body.id || `survey-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: body.name.trim(),
    scale,
    iconStyle: body.iconStyle || 'smileys',
    iconSize: Number(body.iconSize) || 28,
    questionText: body.questionText || 'How would you rate our service today?',
    labels:
      body.labels?.length === scale
        ? body.labels
        : scale === 3
        ? ['Unhappy', 'Neutral', 'Happy']
        : scale === 4
        ? ['Very unhappy', 'Unhappy', 'Happy', 'Very happy']
        : ['Very unhappy', 'Unhappy', 'Neutral', 'Happy', 'Very happy'],
    thankYou: {
      logoUrl: body.thankYou?.logoUrl ?? '',
      title: body.thankYou?.title || 'Thank you for your feedback!',
      message: body.thankYou?.message || 'Your rating has been recorded.',
      allowComments: body.thankYou?.allowComments ?? true,
      commentPrompt: body.thankYou?.commentPrompt || 'Optional: tell us more about your experience:',
    },
    notifications: {
      enabled: body.notifications?.enabled ?? false,
      frequency: body.notifications?.frequency || 'daily',
      recipients: body.notifications?.recipients ?? [],
      onlyNegativeOrNeutral: body.notifications?.onlyNegativeOrNeutral ?? true,
      onlyWithComments: body.notifications?.onlyWithComments ?? false,
    },
    createdAt: new Date().toISOString(),
  };
  saveSurvey(db, survey);
  res.status(201).json({ survey });
});

surveysRouter.put('/api/surveys/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getSurvey(db, req.params.id);
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    res.status(404).json({ error: 'Survey not found' });
    return;
  }
  const patch = req.body as Partial<Survey>;
  // Scale is immutable after creation
  const updated: Survey = {
    ...existing,
    ...patch,
    id: existing.id,
    tenantId: tenant.id,
    scale: existing.scale,
    thankYou: patch.thankYou ? { ...existing.thankYou, ...patch.thankYou } : existing.thankYou,
    notifications: patch.notifications
      ? { ...existing.notifications, ...patch.notifications }
      : existing.notifications,
  };
  saveSurvey(db, updated);
  res.json({ survey: updated });
});

surveysRouter.post('/api/surveys/:id/clone', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getSurvey(db, req.params.id);
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    res.status(404).json({ error: 'Survey not found' });
    return;
  }
  const cloned: Survey = {
    ...structuredClone(existing),
    id: `survey-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: `${existing.name} (Copy)`,
    createdAt: new Date().toISOString(),
  };
  saveSurvey(db, cloned);
  res.status(201).json({ survey: cloned });
});

surveysRouter.delete('/api/surveys/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getSurvey(db, req.params.id);
  if (!existing || !entityBelongsToTenant(existing, tenant.id, primaryTenantId)) {
    res.status(404).json({ error: 'Survey not found' });
    return;
  }
  deleteSurvey(db, req.params.id);
  res.json({ ok: true });
});

surveysRouter.get('/api/insights/:surveyId', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const survey = getSurvey(db, req.params.surveyId);
  if (!survey || !entityBelongsToTenant(survey, tenant.id, primaryTenantId)) {
    res.status(404).json({ error: 'Survey not found' });
    return;
  }
  const days = Number(req.query.days ?? 30);
  const cutoff = days > 0 ? Date.now() - days * 86400_000 : 0;

  const allResponses = listSurveyResponses(db, survey.id);
  const filtered = allResponses.filter((r) => new Date(r.createdAt).getTime() >= cutoff);
  const valid = filtered.filter((r) => !r.markedFalse);

  const positiveCount = valid.filter((r) => r.sentiment === 'positive').length;
  const neutralCount = valid.filter((r) => r.sentiment === 'neutral').length;
  const negativeCount = valid.filter((r) => r.sentiment === 'negative').length;
  const csatPercent = valid.length ? Math.round((positiveCount / valid.length) * 100) : 0;

  const groupAggregate = (keyFn: (r: SurveyResponse) => string) => {
    const map = new Map<string, { label: string; positive: number; neutral: number; negative: number; total: number }>();
    for (const r of valid) {
      const k = keyFn(r) || 'Unspecified';
      const entry = map.get(k) ?? { label: k, positive: 0, neutral: 0, negative: 0, total: 0 };
      entry[r.sentiment] += 1;
      entry.total += 1;
      map.set(k, entry);
    }
    return Array.from(map.values())
      .map((e) => ({
        ...e,
        csatPercent: e.total ? Math.round((e.positive / e.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  };

  res.json({
    survey,
    summary: {
      totalValid: valid.length,
      totalAll: filtered.length,
      positiveCount,
      neutralCount,
      negativeCount,
      csatPercent,
    },
    feed: filtered,
    byPerson: groupAggregate((r) => `${r.senderName} (${r.senderEmail})`),
    byDepartment: groupAggregate((r) => r.senderDepartment),
    byTitle: groupAggregate((r) => r.senderTitle),
    byCity: groupAggregate((r) => r.senderCity),
  });
});

surveysRouter.patch('/api/insights/responses/:id/false', (req, res) => {
  const db = getDb();
  const { markedFalse, reason } = req.body as { markedFalse: boolean; reason?: string };
  const all = listSurveyResponses(db);
  const target = all.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Response not found' });
    return;
  }
  const updated: SurveyResponse = {
    ...target,
    markedFalse: Boolean(markedFalse),
    falseReason: reason ?? '',
  };
  saveSurveyResponse(db, updated);
  res.json({ response: updated });
});

surveysRouter.get('/api/insights/:surveyId/export.csv', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const survey = getSurvey(db, req.params.surveyId);
  if (!survey || !entityBelongsToTenant(survey, tenant.id, primaryTenantId)) {
    res.status(404).json({ error: 'Survey not found' });
    return;
  }
  const responses = listSurveyResponses(db, req.params.surveyId);
  const lines = [
    'id,createdAt,score,sentiment,senderName,senderEmail,department,title,city,recipientEmail,ruleName,comment,markedFalse',
  ];
  for (const r of responses) {
    const safe = (v: string) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    lines.push(
      [
        safe(r.id),
        safe(r.createdAt),
        r.score,
        safe(r.sentiment),
        safe(r.senderName),
        safe(r.senderEmail),
        safe(r.senderDepartment),
        safe(r.senderTitle),
        safe(r.senderCity),
        safe(r.recipientEmail),
        safe(r.ruleName),
        safe(r.comment),
        r.markedFalse,
      ].join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="insights-${req.params.surveyId}.csv"`);
  res.send(lines.join('\n'));
});

// LIVE Public One-Click CSAT Rating Page
surveysRouter.get('/survey/:surveyId/rate', (req, res) => {
  const db = getDb();
  const survey = getSurvey(db, req.params.surveyId);
  if (!survey) {
    res.status(404).send('<h1>Survey not found</h1>');
    return;
  }
  const rawScore = Number(req.query.score ?? survey.scale);
  const score = Math.max(1, Math.min(survey.scale, Number.isFinite(rawScore) ? rawScore : survey.scale));
  const senderEmail = String(req.query.sender ?? 'david.johnson@northwind.io');
  const recipientEmail = String(req.query.recipient ?? 'customer@example.com');
  const ruleId = String(req.query.ruleId ?? '');
  const user = findUserByEmail(db, senderEmail);
  const rule = ruleId ? getRule(db, ruleId) : null;

  const response: SurveyResponse = {
    id: `sr-${crypto.randomUUID().slice(0, 8)}`,
    surveyId: survey.id,
    score,
    sentiment: computeSentiment(score, survey.scale),
    senderEmail,
    senderName: user?.displayName || senderEmail.split('@')[0],
    senderDepartment: user?.department || 'General',
    senderTitle: user?.title || 'Team Member',
    senderCity: user?.city || 'Remote',
    recipientEmail,
    ruleId: rule?.id || ruleId,
    ruleName: rule?.name || 'Direct / Signature Survey',
    comment: '',
    markedFalse: false,
    falseReason: '',
    createdAt: new Date().toISOString(),
  };
  saveSurveyResponse(db, response);

  const badgeBg =
    response.sentiment === 'positive'
      ? '#DCFCE7'
      : response.sentiment === 'neutral'
      ? '#FEF3C7'
      : '#FEE2E2';
  const badgeColor =
    response.sentiment === 'positive'
      ? '#166534'
      : response.sentiment === 'neutral'
      ? '#92400E'
      : '#991B1B';
  const badgeBorder =
    response.sentiment === 'positive'
      ? 'rgba(21,128,61,0.4)'
      : response.sentiment === 'neutral'
      ? 'rgba(180,83,9,0.4)'
      : 'rgba(185,28,28,0.4)';

  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(survey.thankYou.title)}</title>
  <style>
    body { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; background: #F8FBF8; margin: 0; padding: 32px 16px; color: #0B0B0D; }
    .card { max-width: 520px; margin: 24px auto; background: #EBF3F5; border: 1px solid #C2D5DC; border-radius: 12px; padding: 32px; box-shadow: 0 12px 28px rgba(25,47,96,0.12); text-align: center; }
    .pill { display: inline-block; padding: 6px 14px; border-radius: 999px; background: ${badgeBg}; border: 1px solid ${badgeBorder}; color: ${badgeColor}; font-weight: 600; font-size: 13px; margin-bottom: 16px; }
    h1 { font-size: 22px; margin: 0 0 10px; color: #0B0B0D; }
    p { font-size: 14px; color: #1E293B; line-height: 1.55; margin: 0 0 20px; }
    textarea { width: 100%; min-height: 92px; padding: 10px 12px; background: #FFFFFF; color: #0B0B0D; border: 1px solid #53727D; border-radius: 8px; font-family: inherit; font-size: 14px; box-sizing: border-box; margin-bottom: 12px; }
    textarea:focus { outline: 2px solid #192F60; outline-offset: 1px; }
    button { background: #192F60; color: #F8FBF8; border: 1px solid #192F60; border-radius: 8px; padding: 10px 18px; font-size: 14px; font-weight: 700; cursor: pointer; }
    button:hover { background: #234182; }
  </style>
</head>
<body>
  <div class="card">
    ${
      survey.thankYou.logoUrl
        ? `<img src="${escapeHtml(survey.thankYou.logoUrl)}" alt="Logo" style="max-height:54px;margin-bottom:16px;background:#ffffff;padding:6px 10px;border-radius:8px;" />`
        : ''
    }
    <div class="pill">Recorded rating: ${score} / ${survey.scale} (${response.sentiment})</div>
    <h1>${escapeHtml(survey.thankYou.title)}</h1>
    <p>${escapeHtml(survey.thankYou.message)}</p>
    ${
      survey.thankYou.allowComments
        ? `<form method="POST" action="/survey/${encodeURIComponent(survey.id)}/comment/${encodeURIComponent(
            response.id
          )}">
            <p style="text-align:left;font-weight:600;color:#1E293B;margin-bottom:8px;">${escapeHtml(
              survey.thankYou.commentPrompt
            )}</p>
            <textarea name="comment" placeholder="Write your feedback here..."></textarea>
            <button type="submit">Submit Comment</button>
          </form>`
        : ''
    }
  </div>
</body>
</html>`);
});

surveysRouter.post('/survey/:surveyId/comment/:responseId', (req, res) => {
  const db = getDb();
  const responses = listSurveyResponses(db, req.params.surveyId);
  const existing = responses.find((r) => r.id === req.params.responseId);
  if (existing) {
    const comment = String((req.body as { comment?: string })?.comment ?? '').trim();
    saveSurveyResponse(db, { ...existing, comment });
  }
  res.send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Comment Saved</title>
<style>body{font-family:"Inter",-apple-system,Arial,sans-serif;background:#F8FBF8;color:#0B0B0D;padding:48px 16px;text-align:center;}.card{max-width:460px;margin:0 auto;background:#EBF3F5;border-radius:12px;padding:32px;border:1px solid #C2D5DC;box-shadow:0 12px 28px rgba(25,47,96,0.12);}</style>
</head>
<body>
  <div class="card">
    <h2 style="color:#166534;margin-top:0;">Feedback Received!</h2>
    <p style="color:#1E293B;">Thank you for adding your comment. It is now visible in ZedTwo Insights.</p>
  </div>
</body>
</html>`);
});
