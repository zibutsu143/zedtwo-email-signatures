import { Router } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  deleteConditionalPlaceholder,
  deleteTemplate,
  findUserByEmail,
  getDb,
  listConditionalPlaceholders,
  listTemplates,
  listUsers,
  saveConditionalPlaceholder,
  saveTemplate,
} from '../db.ts';
import { htmlToPlainText } from '../engine/htmlToPlainText.ts';
import { resolvePlaceholders } from '../engine/placeholderEngine.ts';
import type { ConditionalPlaceholder, SignatureTemplate } from '../../src/types/models.ts';

export const templatesRouter = Router();

templatesRouter.get('/templates', (_req, res) => {
  const db = getDb();
  res.json({ templates: listTemplates(db) });
});

templatesRouter.post('/templates', (req, res) => {
  const db = getDb();
  const body = req.body as Partial<SignatureTemplate>;
  if (!body.name?.trim() || !body.html) {
    res.status(400).json({ error: 'Template name and html are required' });
    return;
  }
  const tpl: SignatureTemplate = {
    id: body.id || `tpl-custom-${crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    category: body.category || 'Custom',
    tags: body.tags?.length ? body.tags : ['Custom'],
    description: body.description || 'User-saved custom signature template.',
    html: body.html,
    plainText: body.plainText ?? htmlToPlainText(body.html),
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
  };
  saveTemplate(db, tpl);
  res.status(201).json({ template: tpl });
});

templatesRouter.delete('/templates/:id', (req, res) => {
  const db = getDb();
  const tpl = listTemplates(db).find((t) => t.id === req.params.id);
  if (tpl?.isBuiltIn) {
    res.status(400).json({ error: 'Built-in templates cannot be deleted' });
    return;
  }
  deleteTemplate(db, req.params.id);
  res.json({ ok: true });
});

templatesRouter.post('/editor/html-to-text', (req, res) => {
  const { html } = req.body as { html?: string };
  res.json({ plainText: htmlToPlainText(html ?? '') });
});

templatesRouter.post('/editor/preview-html', async (req, res) => {
  const db = getDb();
  const { html, plainText, userEmail, subject, recipientEmail } = req.body as {
    html?: string;
    plainText?: string;
    userEmail?: string;
    subject?: string;
    recipientEmail?: string;
  };
  const users = listUsers(db);
  const user = (userEmail ? findUserByEmail(db, userEmail) : null) ?? users[0] ?? null;
  const conditionals = listConditionalPlaceholders(db);
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const renderedHtml = await resolvePlaceholders(
    html ?? '',
    user,
    conditionals,
    { subject, recipientEmail, baseUrl },
    'html'
  );
  const renderedPlain = plainText
    ? await resolvePlaceholders(plainText, user, conditionals, { subject, recipientEmail }, 'plain')
    : htmlToPlainText(renderedHtml);

  res.json({ html: renderedHtml, plainText: renderedPlain, user });
});

templatesRouter.post('/editor/qr', async (req, res) => {
  const { text } = req.body as { text?: string };
  const dataUri = await QRCode.toDataURL(text || 'https://www.northwind.io', {
    width: 110,
    margin: 1,
  });
  res.json({ dataUri });
});

templatesRouter.get('/conditionals', (_req, res) => {
  const db = getDb();
  res.json({ conditionals: listConditionalPlaceholders(db) });
});

templatesRouter.post('/conditionals', (req, res) => {
  const db = getDb();
  const body = req.body as Partial<ConditionalPlaceholder>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: 'Name is required' });
    return;
  }
  const cp: ConditionalPlaceholder = {
    id: body.id || `cp-${crypto.randomUUID().slice(0, 8)}`,
    name: body.name.trim(),
    branches: body.branches ?? [],
    fallbackHtml: body.fallbackHtml ?? '',
    updatedAt: new Date().toISOString(),
  };
  saveConditionalPlaceholder(db, cp);
  res.status(201).json({ conditional: cp });
});

templatesRouter.put('/conditionals/:id', (req, res) => {
  const db = getDb();
  const existing = listConditionalPlaceholders(db).find((c) => c.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  const updated: ConditionalPlaceholder = {
    ...existing,
    ...(req.body as Partial<ConditionalPlaceholder>),
    id: existing.id,
    updatedAt: new Date().toISOString(),
  };
  saveConditionalPlaceholder(db, updated);
  res.json({ conditional: updated });
});

templatesRouter.delete('/conditionals/:id', (req, res) => {
  const db = getDb();
  deleteConditionalPlaceholder(db, req.params.id);
  res.json({ ok: true });
});
