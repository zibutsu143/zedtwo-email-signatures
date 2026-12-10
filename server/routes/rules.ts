import { Router } from 'express';
import crypto from 'node:crypto';
import {
  deleteRule,
  findUserByEmail,
  getDb,
  getRule,
  listConditionalPlaceholders,
  listRules,
  listTenants,
  listUsers,
  saveRule,
} from '../db.ts';
import { resolvePlaceholders } from '../engine/placeholderEngine.ts';
import { htmlToPlainText } from '../engine/htmlToPlainText.ts';
import { evaluateRules } from '../engine/ruleEngine.ts';
import {
  entityBelongsToTenant,
  filterRulesForTenant,
  resolveTenantContext,
  userBelongsToTenant,
} from '../services/tenantIsolation.ts';
import type { RuleKind, SignatureRule } from '../../src/types/models.ts';

export const rulesRouter = Router();

function buildBlankRule(kind: RuleKind, priority: number, name?: string): SignatureRule {
  return {
    id: `rule-${crypto.randomUUID().slice(0, 8)}`,
    kind,
    name:
      name?.trim() ||
      (kind === 'autoresponder'
        ? 'New autoresponder'
        : kind === 'outlook'
        ? 'New Outlook signature'
        : 'New signature'),
    description: '',
    published: false,
    priority,
    lastEditedAt: new Date().toISOString(),
    lastEditedBy: 'Elena Rostova',
    senders: {
      include: [{ id: `c-${Date.now()}`, type: 'all_senders', label: 'All senders', values: [] }],
      exceptions: [],
    },
    recipients: {
      include: [{ id: `r-${Date.now()}`, type: 'all_recipients', label: 'All recipients', values: [] }],
      exceptions: [],
    },
    keywords: { triggers: [], suppressions: [] },
    scheduler: {
      enabled: false,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '2027-12-31',
      daysOfWeek: [1, 2, 3, 4, 5],
      timeFrom: '00:00',
      timeTo: '23:59',
      timezone: 'UTC',
    },
    limiter: { enabled: kind === 'autoresponder', maxCount: 1, perUnit: 'day' },
    logic: {
      ifApplied: 'stop',
      ifNotApplied: 'next',
      defaultForNew: false,
      defaultForReplies: false,
    },
    design: {
      conversationMode: 'same_every',
      convertPlainTextToHtml: true,
      signaturePosition: 'under_latest_reply',
      primaryHtml: '',
      primaryPlainText: '',
      subsequentHtml: '',
      subsequentPlainText: '',
      headerHtml: '',
      leftBannerHtml: '',
      rightBannerHtml: '',
      sectionBehaviors: {
        signature: { enabled: true, repeatMode: 'every_email', position: 'under_latest_reply' },
        header: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        leftBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
        rightBanner: { enabled: false, repeatMode: 'first_only', position: 'under_latest_reply' },
      },
      ...(kind === 'autoresponder'
        ? {
            autoReply: {
              fromMode: 'original_recipient',
              fromAddress: '',
              toMode: 'original_sender',
              cc: '',
              bcc: '',
              subject: 'Re: {Message subject}',
              originalEmailBehavior: 'keep_below',
            },
          }
        : {}),
    },
  };
}

rulesRouter.get('/rules', (_req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  res.json({ rules: filterRulesForTenant(listRules(db), tenant, primaryTenantId) });
});

rulesRouter.post('/rules', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const incoming = req.body as Partial<SignatureRule>;
  const kind: RuleKind = incoming.kind || 'cloud';
  const sameKind = filterRulesForTenant(listRules(db), tenant, primaryTenantId).filter(
    (r) => r.kind === kind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const base = buildBlankRule(kind, maxPriority + 1, incoming.name);
  const rule: SignatureRule = {
    ...base,
    ...incoming,
    id: incoming.id || base.id,
    tenantId: tenant.id,
    lastEditedAt: new Date().toISOString(),
  };
  saveRule(db, rule);
  res.status(201).json({ rule });
});

rulesRouter.put('/rules/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getRule(db, req.params.id);
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  const incoming = req.body as Partial<SignatureRule>;
  const updated: SignatureRule = {
    ...existing,
    ...incoming,
    design: incoming.design ? { ...existing.design, ...incoming.design } : existing.design,
    id: existing.id,
    tenantId: tenant.id,
    lastEditedAt: new Date().toISOString(),
  };
  saveRule(db, updated);
  res.json({ rule: updated });
});

rulesRouter.delete('/rules/:id', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getRule(db, req.params.id);
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  deleteRule(db, req.params.id);
  res.json({ ok: true });
});

rulesRouter.post('/rules/:id/clone', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getRule(db, req.params.id);
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  const sameKind = filterRulesForTenant(listRules(db), tenant, primaryTenantId).filter(
    (r) => r.kind === existing.kind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const cloned: SignatureRule = {
    ...structuredClone(existing),
    id: `rule-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: tenant.id,
    name: `${existing.name} - copy`,
    published: false,
    priority: maxPriority + 1,
    lastEditedAt: new Date().toISOString(),
  };
  saveRule(db, cloned);
  res.status(201).json({ rule: cloned });
});

rulesRouter.post('/rules/:id/convert', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const existing = getRule(db, req.params.id);
  if (!existing || !filterRulesForTenant([existing], tenant, primaryTenantId).length) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  if (existing.kind === 'autoresponder') {
    res.status(400).json({ error: 'Autoresponders cannot be converted' });
    return;
  }
  const targetKind: RuleKind = existing.kind === 'cloud' ? 'outlook' : 'cloud';
  const sameKind = filterRulesForTenant(listRules(db), tenant, primaryTenantId).filter(
    (r) => r.kind === targetKind
  );
  const maxPriority = sameKind.reduce((m, r) => Math.max(m, r.priority), 0);
  const converted: SignatureRule = {
    ...existing,
    tenantId: tenant.id,
    kind: targetKind,
    priority: maxPriority + 1,
    published: false,
    lastEditedAt: new Date().toISOString(),
  };
  saveRule(db, converted);
  res.json({ rule: converted });
});

rulesRouter.post('/rules/reorder', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const { orderedIds } = req.body as { orderedIds: string[] };
  if (!Array.isArray(orderedIds)) {
    res.status(400).json({ error: 'orderedIds array required' });
    return;
  }
  orderedIds.forEach((id, idx) => {
    const r = getRule(db, id);
    if (r && filterRulesForTenant([r], tenant, primaryTenantId).length) {
      saveRule(db, { ...r, priority: idx + 1 });
    }
  });
  res.json({ rules: filterRulesForTenant(listRules(db), tenant, primaryTenantId) });
});

rulesRouter.post('/rules/import', (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const payload = req.body as { rules?: SignatureRule[] };
  if (!Array.isArray(payload.rules)) {
    res.status(400).json({ error: 'Expected { rules: [...] }' });
    return;
  }
  const imported: SignatureRule[] = [];
  for (const r of payload.rules) {
    const newRule: SignatureRule = {
      ...r,
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: tenant.id,
      published: false,
      lastEditedAt: new Date().toISOString(),
    };
    saveRule(db, newRule);
    imported.push(newRule);
  }
  res.status(201).json({ imported, rules: filterRulesForTenant(listRules(db), tenant, primaryTenantId) });
});

rulesRouter.post('/rules/:id/render', async (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const rule = getRule(db, req.params.id);
  if (!rule || !filterRulesForTenant([rule], tenant, primaryTenantId).length) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  const { userEmail, htmlOverride, plainOverride, subject, recipientEmail } = req.body as {
    userEmail?: string;
    htmlOverride?: string;
    plainOverride?: string;
    subject?: string;
    recipientEmail?: string;
  };
  const users = listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId));
  const user =
    (userEmail ? users.find((u) => u.email.toLowerCase() === userEmail.trim().toLowerCase()) : null) ??
    users[0] ??
    null;
  const conditionals = listConditionalPlaceholders(db).filter((c) =>
    entityBelongsToTenant(c, tenant.id, primaryTenantId)
  );
  const baseUrl = `${req.protocol}://${req.get('host')}`;

  const sourceHtml = htmlOverride ?? rule.design.primaryHtml;
  const sourcePlain = plainOverride ?? rule.design.primaryPlainText;
  const ctx = { subject, recipientEmail, baseUrl, ruleId: rule.id };

  const html = await resolvePlaceholders(sourceHtml, user, conditionals, ctx, 'html');
  const plainText = sourcePlain
    ? await resolvePlaceholders(sourcePlain, user, conditionals, ctx, 'plain')
    : htmlToPlainText(html);

  res.json({ html, plainText, user });
});

rulesRouter.post('/rules/simulate', async (req, res) => {
  const db = getDb();
  const session = res.locals.session as { tenantId?: string } | undefined;
  const { tenant, primaryTenantId } = resolveTenantContext(listTenants(db), session?.tenantId);
  const { fromEmail, toEmails, subject, bodyHtml, isReply, sendAt, modeFilter } = req.body as {
    fromEmail: string;
    toEmails: string[];
    subject: string;
    bodyHtml: string;
    isReply?: boolean;
    sendAt?: string;
    modeFilter?: 'cloud' | 'outlook' | 'autoresponder' | 'all';
  };
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const result = await evaluateRules(
    {
      fromEmail: fromEmail || '',
      toEmails: Array.isArray(toEmails) ? toEmails : [],
      subject: subject || '',
      bodyHtml: bodyHtml || '<p>Hello,</p><p>Sample test email message.</p>',
      isReply,
      sendAt: sendAt ? new Date(sendAt) : new Date(),
      modeFilter: modeFilter || 'all',
      baseUrl,
    },
    {
      tenant,
      rules: filterRulesForTenant(listRules(db), tenant, primaryTenantId),
      users: listUsers(db).filter((u) => userBelongsToTenant(u, tenant, primaryTenantId)),
      conditionals: listConditionalPlaceholders(db).filter((c) =>
        entityBelongsToTenant(c, tenant.id, primaryTenantId)
      ),
    }
  );
  res.json(result);
});
