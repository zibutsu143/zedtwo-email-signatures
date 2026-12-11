import { Router } from 'express';
import crypto from 'node:crypto';
import {
  getDb,
  getOAuthConnection,
  getPrimaryTenant,
  getTrackedLink,
  listAddinTelemetry,
  listConditionalPlaceholders,
  listMailMessages,
  listRules,
  listTenants,
  listTrackedLinks,
  listUsers,
  recordAddinTelemetry,
  saveMailMessage,
  saveOAuthConnection,
  saveTenant,
  saveTrackedLink,
} from '../db.ts';
import { evaluateRules } from '../engine/ruleEngine.ts';
import { buildEmlDocument, sendViaSmtp } from '../services/mailer.ts';
import { sendMailViaMicrosoftGraph } from '../services/microsoftGraph.ts';
import {
  generateOutlookManifestXml,
  generateOutlookWellKnownJson,
  getAddinIconPngBytes,
  recordAddinComposeHeartbeat,
  renderOutlookAutorunJs,
  renderOutlookCommandsHtml,
  renderOutlookTaskpaneHtml,
  resolveClientComposeSignature,
} from '../services/outlookAddin.ts';
import { getNodeMicrosoftConfig } from './auth.ts';
import {
  checkTenantBlocked,
  entityBelongsToTenant,
  filterRulesForTenant,
  resolveTenantContext,
  userBelongsToTenant,
} from '../services/tenantIsolation.ts';
import { getDb as getDbRef, getPlatformSettings } from '../db.ts';
import type { MailMessage, TrackedLink } from '../../src/types/models.ts';

export const deliveryRouter = Router();

function buildTrackedDestinationUrl(link: TrackedLink): string {
  try {
    const u = new URL(
      /^https?:\/\//i.test(link.destinationUrl)
        ? link.destinationUrl
        : `https://${link.destinationUrl}`
    );
    if (link.trackingProvider !== 'none') {
      if (link.utmCampaign) u.searchParams.set('utm_campaign', link.utmCampaign);
      if (link.utmSource) u.searchParams.set('utm_source', link.utmSource);
      if (link.utmMedium) u.searchParams.set('utm_medium', link.utmMedium);
      if (link.utmContent) u.searchParams.set('utm_content', link.utmContent);
      if (link.utmTerm) u.searchParams.set('utm_term', link.utmTerm);
    }
    return u.toString();
  } catch {
    return link.destinationUrl;
  }
}

deliveryRouter.get('/api/links', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const blockStatus = checkTenantBlocked(tenant, getPlatformSettings(db));
  if (blockStatus.blocked) {
    res.status(403).json({ error: blockStatus.reason, code: 'TENANT_BLOCKED' });
    return;
  }
  res.json({
    links: listTrackedLinks(db).filter((l) => entityBelongsToTenant(l, tenant.id, primaryTenantId)),
  });
});

deliveryRouter.post('/api/links', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant } = resolveTenantContext(listTenants(db), session?.tenantId);
  const body = req.body as Partial<TrackedLink>;
  if (!body.destinationUrl?.trim()) {
    res.status(400).json({ error: 'destinationUrl is required' });
    return;
  }
  const link: TrackedLink = {
    id: `lnk-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    ruleId: body.ruleId || '',
    label: body.label?.trim() || body.destinationUrl.trim(),
    destinationUrl: body.destinationUrl.trim(),
    trackingProvider: body.trackingProvider || 'google_analytics',
    utmCampaign: body.utmCampaign || '',
    utmSource: body.utmSource || 'email_signature',
    utmMedium: body.utmMedium || 'email',
    utmContent: body.utmContent || '',
    utmTerm: body.utmTerm || '',
    clicks: 0,
    lastClickedAt: null,
  };
  saveTrackedLink(db, link);
  res.status(201).json({ link, finalUrl: buildTrackedDestinationUrl(link) });
});

deliveryRouter.get('/t/:id', (req, res) => {
  const db = getDb();
  const link = getTrackedLink(db, req.params.id);
  if (!link) {
    res.status(404).send('Tracked link not found');
    return;
  }
  saveTrackedLink(db, {
    ...link,
    clicks: link.clicks + 1,
    lastClickedAt: new Date().toISOString(),
  });
  res.redirect(302, buildTrackedDestinationUrl(link));
});

deliveryRouter.get('/api/mail/messages', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const blockStatus = checkTenantBlocked(tenant, getPlatformSettings(db));
  if (blockStatus.blocked) {
    res.status(403).json({ error: blockStatus.reason, code: 'TENANT_BLOCKED' });
    return;
  }
  res.json({
    messages: listMailMessages(db).filter((m) => entityBelongsToTenant(m, tenant.id, primaryTenantId)),
  });
});

deliveryRouter.post('/api/mail/send', async (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const blockStatus = checkTenantBlocked(tenant, getPlatformSettings(db));
  if (blockStatus.blocked) {
    res.status(403).json({ error: blockStatus.reason, code: 'TENANT_BLOCKED' });
    return;
  }
  const {
    fromEmail,
    toEmails,
    ccEmails,
    subject,
    bodyHtml,
    isReply,
    modeFilter,
    deliverVia,
  } = req.body as {
    fromEmail: string;
    toEmails: string[];
    ccEmails?: string[];
    subject: string;
    bodyHtml: string;
    isReply?: boolean;
    modeFilter?: 'cloud' | 'outlook' | 'all';
    deliverVia?: 'simulator' | 'smtp' | 'microsoft_graph';
  };

  if (!fromEmail?.trim() || !Array.isArray(toEmails) || toEmails.length === 0) {
    res.status(400).json({ error: 'fromEmail and at least one recipient are required' });
    return;
  }

  const recentLogs = (
    db.prepare('SELECT rule_id, sender_email, sent_at FROM autoresponder_log').all() as {
      rule_id: string;
      sender_email: string;
      sent_at: string;
    }[]
  ).map((r) => ({
    ruleId: r.rule_id,
    senderEmail: r.sender_email,
    sentAt: r.sent_at,
  }));

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const evaluation = await evaluateRules(
    {
      fromEmail: fromEmail.trim(),
      toEmails: toEmails.map((e) => e.trim()).filter(Boolean),
      subject: subject || '(No subject)',
      bodyHtml: bodyHtml || '<p></p>',
      isReply,
      modeFilter: modeFilter || 'cloud',
      baseUrl,
    },
    {
      tenant,
      rules: filterRulesForTenant(listRules(db), tenant, primaryTenantId),
      users: listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId)),
      conditionals: listConditionalPlaceholders(db).filter((c) =>
        entityBelongsToTenant(c, tenant.id, primaryTenantId)
      ),
      recentAutoReplies: recentLogs,
    }
  );

  // Record non-rate-limited autoresponses
  const sentAutoReplies = evaluation.autoReplies.filter((a) => !a.rateLimited);
  const insAuto = db.prepare(
    'INSERT INTO autoresponder_log (id, rule_id, sender_email, sent_at) VALUES (?, ?, ?, ?)'
  );
  for (const ar of sentAutoReplies) {
    insAuto.run(
      `al-${crypto.randomUUID().slice(0, 8)}`,
      ar.ruleId,
      fromEmail.trim().toLowerCase(),
      new Date().toISOString()
    );
  }

  let smtpError: string | null = null;
  let actualVia: 'simulator' | 'smtp' | 'microsoft_graph' = 'simulator';
  if (deliverVia === 'smtp') {
    if (!tenant.smtp.enabled || !tenant.smtp.host) {
      res.status(400).json({ error: 'SMTP delivery is not configured/enabled in Admin Panel.' });
      return;
    }
    try {
      await sendViaSmtp(tenant.smtp, {
        fromName: evaluation.senderUsed?.displayName || fromEmail,
        fromEmail: fromEmail.trim(),
        to: toEmails,
        cc: ccEmails,
        subject: evaluation.cleanedSubject,
        html: evaluation.finalHtml,
        text: evaluation.finalPlain,
      });
      actualVia = 'smtp';
    } catch (err) {
      smtpError = err instanceof Error ? err.message : 'SMTP delivery failed';
    }
  } else if (deliverVia === 'microsoft_graph') {
    try {
      await sendMailViaMicrosoftGraph({
        config: getNodeMicrosoftConfig(),
        connection: getOAuthConnection(db, tenant.id),
        saveConnection: (c) => saveOAuthConnection(db, c),
        to: toEmails,
        cc: ccEmails,
        subject: evaluation.cleanedSubject,
        html: evaluation.finalHtml,
      });
      actualVia = 'microsoft_graph';
    } catch (err) {
      smtpError = err instanceof Error ? err.message : 'Microsoft Graph Mail.Send failed';
    }
  }

  if (smtpError) {
    res.status(502).json({ error: smtpError });
    return;
  }

  const msg: MailMessage = {
    id: `mail-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    fromEmail: fromEmail.trim(),
    fromName: evaluation.senderUsed?.displayName || fromEmail.trim(),
    toEmails,
    ccEmails: ccEmails ?? [],
    subject: evaluation.cleanedSubject,
    bodyHtml,
    bodyPlain: evaluation.cleanedBodyHtml,
    finalHtml: evaluation.finalHtml,
    finalPlain: evaluation.finalPlain,
    isReply: Boolean(isReply),
    appliedRuleIds: evaluation.appliedRuleIds,
    appliedRuleNames: evaluation.appliedRuleNames,
    autoReplies: sentAutoReplies.map((a) => ({
      ruleName: a.ruleName,
      to: a.to,
      subject: a.subject,
      html: a.html,
    })),
    deliveredVia: actualVia,
    sentAt: new Date().toISOString(),
  };

  saveMailMessage(db, msg);
  res.status(201).json({ message: msg, evaluation });
});

deliveryRouter.post('/api/mail/eml', (req, res) => {
  const { fromName, fromEmail, toEmails, subject, html, text } = req.body as {
    fromName: string;
    fromEmail: string;
    toEmails: string[];
    subject: string;
    html: string;
    text: string;
  };
  const eml = buildEmlDocument({
    fromName: fromName || fromEmail || 'Sender',
    fromEmail: fromEmail || 'sender@northwind.io',
    to: toEmails?.length ? toEmails : ['recipient@example.com'],
    subject: subject || 'Signature Preview Email',
    html: html || '',
    text: text || '',
  });
  res.setHeader('Content-Type', 'message/rfc822');
  res.setHeader('Content-Disposition', 'attachment; filename="zedtwo-signature-email.eml"');
  res.send(eml);
});

deliveryRouter.get('/outlook-addin/manifest.xml', (req, res) => {
  const db = getDb();
  const tenant = getPrimaryTenant(db);
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const sideloadTest = req.query.sideload === '1';
  const xml = generateOutlookManifestXml(baseUrl, tenant, { sideloadTest });
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="zedtwo-mail-addin-manifest.xml"');
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.send(xml);
});

deliveryRouter.get('/outlook-addin/taskpane', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const isPreview = req.query.preview === '1';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.send(renderOutlookTaskpaneHtml(baseUrl, isPreview));
});

deliveryRouter.get('/outlook-addin/commands.html', (req, res) => {
  const db = getDb();
  const ua = req.get('user-agent') || '';
  const platform = /iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : /macintosh|darwin/i.test(ua) ? 'Mac-UA' : '';
  recordAddinTelemetry(db, {
    stage: 'commands_html_get',
    platform,
    userAgent: ua,
    detail: 'HTTP GET /outlook-addin/commands.html',
  });
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.send(renderOutlookCommandsHtml(baseUrl));
});

deliveryRouter.get('/outlook-addin/autorun.js', (req, res) => {
  const db = getDb();
  const ua = req.get('user-agent') || '';
  const platform = /iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : /macintosh|darwin/i.test(ua) ? 'Mac-UA' : '';
  recordAddinTelemetry(db, {
    stage: 'autorun_js_get',
    platform,
    userAgent: ua,
    detail: 'HTTP GET /outlook-addin/autorun.js',
  });
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.send(renderOutlookAutorunJs(baseUrl));
});

deliveryRouter.get('/outlook-addin/icon-:size.png', (req, res) => {
  const rawSize = req.params.size;
  const size =
    rawSize === '16' || rawSize === '25' || rawSize === '32' || rawSize === '48' || rawSize === '80'
      ? rawSize
      : '80';
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(Buffer.from(getAddinIconPngBytes(size)));
});

deliveryRouter.get('/.well-known/microsoft-officeaddins-allowed.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.json(generateOutlookWellKnownJson(baseUrl));
});

deliveryRouter.post('/api/outlook-addin/compose-signature', async (req, res) => {
  const db = getDb();
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const body = (req.body ?? {}) as {
    fromEmail?: string;
    toEmails?: string[];
    subject?: string;
    isReply?: boolean;
    ruleIdOverride?: string;
    clientPlatform?: string;
    clientVersion?: string;
    manifestVersion?: string;
  };
  const tenants = listTenants(db);
  const primaryTenantId = tenants[0]?.id || 'tenant-northwind';
  const fromEmail = (body.fromEmail || '').trim().toLowerCase();
  const domain = fromEmail.split('@')[1] || '';
  const allUsers = listUsers(db);
  const matchedUser = fromEmail ? allUsers.find((u) => u.email.trim().toLowerCase() === fromEmail) : undefined;
  const tenant =
    (domain ? tenants.find((t) => t.primaryDomain.toLowerCase() === domain) : null) ??
    (matchedUser?.tenantId ? tenants.find((t) => t.id === matchedUser.tenantId) : null) ??
    (!fromEmail || tenants.length === 1 ? getPrimaryTenant(db) : null);
  if (!tenant) {
    res.json({
      insert: false,
      disableNative: false,
      ruleId: null,
      ruleName: null,
      html: '',
      plainText: '',
      matchedBy: 'none',
      reason: `No subscribed ZedTwo tenant found for domain ${domain || fromEmail}.`,
    });
    return;
  }
  const blockCheck = checkTenantBlocked(tenant, getDbRef() ? getPlatformSettings(db) : null);
  const effectiveTenant = blockCheck.blocked
    ? { ...tenant, isBlocked: true, blockedReason: blockCheck.reason }
    : tenant;
  const result = await resolveClientComposeSignature(
    {
      fromEmail: body.fromEmail || '',
      toEmails: body.toEmails ?? [],
      subject: body.subject,
      isReply: body.isReply,
      ruleIdOverride: body.ruleIdOverride,
      clientPlatform: body.clientPlatform,
      clientVersion: body.clientVersion,
      manifestVersion: body.manifestVersion,
      baseUrl,
    },
    {
      tenant: effectiveTenant,
      rules: filterRulesForTenant(listRules(db), effectiveTenant, primaryTenantId),
      users: allUsers.filter((u) => userBelongsToTenant(u, effectiveTenant, primaryTenantId)),
      conditionals: listConditionalPlaceholders(db).filter((c) =>
        entityBelongsToTenant(c, effectiveTenant.id, primaryTenantId)
      ),
    }
  );
  if (fromEmail) {
    await recordAddinComposeHeartbeat({
      fromEmail,
      clientPlatform: body.clientPlatform,
      clientVersion: body.clientVersion,
      manifestVersion: body.manifestVersion,
      tenants,
      saveTenant: (t) => saveTenant(db, t),
    });
  }
  const ua = req.get('user-agent') || '';
  recordAddinTelemetry(db, {
    stage: 'compose_signature',
    platform: body.clientPlatform || (/iphone|ipad|ios/i.test(ua) ? 'iOS-UA' : ''),
    userAgent: ua,
    detail: `insert=${result.insert} rule=${result.ruleName || 'none'} matchedBy=${result.matchedBy} ver=${body.manifestVersion || ''} rev=${result.ruleEditedAt || ''} len=${result.html.length}`,
  });
  res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.json(result);
});

deliveryRouter.post('/api/outlook-addin/telemetry', (req, res) => {
  const db = getDb();
  const body = (req.body ?? {}) as { stage?: string; platform?: string; detail?: string };
  recordAddinTelemetry(db, {
    stage: body.stage || 'client_event',
    platform: body.platform || '',
    userAgent: req.get('user-agent') || '',
    detail: body.detail || '',
  });
  res.json({ ok: true });
});

deliveryRouter.get('/api/outlook-addin/telemetry', (_req, res) => {
  const db = getDb();
  res.json({ events: listAddinTelemetry(db) });
});
