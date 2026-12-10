import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AdminMember,
  AttributeConfig,
  ConditionalPlaceholder,
  DirectoryUser,
  MailMessage,
  OAuthConnectionRecord,
  OAuthStateRecord,
  AddinTelemetryEvent,
  AuthSessionRecord,
  PlatformAdminRecord,
  PlatformSessionRecord,
  PlatformSettings,
  SignatureRule,
  SignatureTemplate,
  SignupIntentRecord,
  SsoTicketRecord,
  SubscriptionOrder,
  SubscriptionPlan,
  Survey,
  SurveyResponse,
  Tenant,
  TrackedLink,
} from '../src/types/models.ts';
import { buildInitialSeed } from './seedData.ts';
import { normalizeOrderCurrency, PLATFORM_CURRENCY } from '../src/utils/currency.ts';
import { buildDefaultSubscriptionPlans } from './services/billingService.ts';
import {
  buildDefaultPlatformSettings,
  buildDefaultSuperAdminRecord,
} from './services/superadminService.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance) return dbInstance;
  const targetPath =
    customPath ??
    process.env.ZEDTWO_DB_PATH ??
    process.env.CODETWO_DB_PATH ??
    path.resolve(process.cwd(), 'data', 'zedtwo.db');

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  seedIfEmpty(db);
  dbInstance = db;
  return db;
}

export function resetDbForTesting(db: DatabaseSync): void {
  dbInstance = db;
  initSchema(db);
  seedIfEmpty(db);
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS admins (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS directory_users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS attribute_configs (key TEXT PRIMARY KEY, sort_order INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, kind TEXT NOT NULL, priority INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS templates (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS conditional_placeholders (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS surveys (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS survey_responses (id TEXT PRIMARY KEY, survey_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tracked_links (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_messages (id TEXT PRIMARY KEY, sent_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS autoresponder_log (id TEXT PRIMARY KEY, rule_id TEXT NOT NULL, sender_email TEXT NOT NULL, sent_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_connections (tenant_id TEXT PRIMARY KEY, provider TEXT NOT NULL DEFAULT 'microsoft', data TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS addin_telemetry (id TEXT PRIMARY KEY, stage TEXT NOT NULL, platform TEXT NOT NULL, user_agent TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sso_tickets (ticket TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS signup_intents (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS subscription_plans (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS subscription_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS platform_admins (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS platform_sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS platform_settings (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  `);
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM tenants').get() as { cnt: number };
  if (row.cnt > 0) return;

  const seed = buildInitialSeed();

  const insTenant = db.prepare('INSERT INTO tenants (id, data) VALUES (?, ?)');
  for (const t of seed.tenants) insTenant.run(t.id, JSON.stringify(t));

  const insAdmin = db.prepare('INSERT INTO admins (id, data) VALUES (?, ?)');
  for (const adm of seed.admins) insAdmin.run(adm.id, JSON.stringify(adm));

  const insUser = db.prepare('INSERT INTO directory_users (id, email, data) VALUES (?, ?, ?)');
  for (const u of seed.users) insUser.run(u.id, u.email.toLowerCase(), JSON.stringify(u));

  const insAttr = db.prepare('INSERT INTO attribute_configs (key, sort_order, data) VALUES (?, ?, ?)');
  seed.attributes.forEach((a, idx) => insAttr.run(a.key, idx, JSON.stringify(a)));

  const insTpl = db.prepare('INSERT INTO templates (id, data) VALUES (?, ?)');
  for (const tpl of seed.templates) insTpl.run(tpl.id, JSON.stringify(tpl));

  const insRule = db.prepare('INSERT INTO rules (id, kind, priority, data) VALUES (?, ?, ?, ?)');
  for (const r of seed.rules) insRule.run(r.id, r.kind, r.priority, JSON.stringify(r));

  const insCp = db.prepare('INSERT INTO conditional_placeholders (id, name, data) VALUES (?, ?, ?)');
  for (const cp of seed.conditionals) insCp.run(cp.id, cp.name, JSON.stringify(cp));

  const insSurvey = db.prepare('INSERT INTO surveys (id, data) VALUES (?, ?)');
  for (const s of seed.surveys) insSurvey.run(s.id, JSON.stringify(s));

  const insResp = db.prepare('INSERT INTO survey_responses (id, survey_id, created_at, data) VALUES (?, ?, ?, ?)');
  for (const r of seed.surveyResponses) insResp.run(r.id, r.surveyId, r.createdAt, JSON.stringify(r));

  const insLink = db.prepare('INSERT INTO tracked_links (id, data) VALUES (?, ?)');
  for (const l of seed.trackedLinks) insLink.run(l.id, JSON.stringify(l));

  const insMail = db.prepare('INSERT INTO mail_messages (id, sent_at, data) VALUES (?, ?, ?)');
  for (const m of seed.mailMessages) insMail.run(m.id, m.sentAt, JSON.stringify(m));
}

export function getPrimaryTenant(db: DatabaseSync): Tenant {
  const row = db.prepare('SELECT data FROM tenants LIMIT 1').get() as { data: string } | undefined;
  if (!row) throw new Error('No tenant configured');
  return JSON.parse(row.data) as Tenant;
}

export function listTenants(db: DatabaseSync): Tenant[] {
  const rows = db.prepare('SELECT data FROM tenants').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as Tenant);
}

export function saveTenant(db: DatabaseSync, tenant: Tenant): Tenant {
  db.prepare(
    'INSERT INTO tenants (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(tenant.id, JSON.stringify(tenant));
  return tenant;
}

export function listUsers(db: DatabaseSync): DirectoryUser[] {
  const rows = db.prepare('SELECT data FROM directory_users ORDER BY email ASC').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as DirectoryUser);
}

export function findUserByEmail(db: DatabaseSync, email: string): DirectoryUser | null {
  const row = db
    .prepare('SELECT data FROM directory_users WHERE email = ?')
    .get(email.trim().toLowerCase()) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as DirectoryUser) : null;
}

export function saveUser(db: DatabaseSync, user: DirectoryUser): DirectoryUser {
  db.prepare(
    'INSERT INTO directory_users (id, email, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, data = excluded.data'
  ).run(user.id, user.email.trim().toLowerCase(), JSON.stringify(user));
  return user;
}

export function deleteUser(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM directory_users WHERE id = ?').run(id);
}

export function listAttributes(db: DatabaseSync): AttributeConfig[] {
  const rows = db.prepare('SELECT data FROM attribute_configs ORDER BY sort_order ASC').all() as {
    data: string;
  }[];
  return rows.map((r) => JSON.parse(r.data) as AttributeConfig);
}

export function saveAttribute(db: DatabaseSync, attr: AttributeConfig, sortOrder?: number): AttributeConfig {
  const existing = db.prepare('SELECT sort_order FROM attribute_configs WHERE key = ?').get(attr.key) as
    | { sort_order: number }
    | undefined;
  let order = sortOrder ?? existing?.sort_order;
  if (order === undefined) {
    const maxRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM attribute_configs').get() as {
      m: number;
    };
    order = maxRow.m + 1;
  }
  db.prepare(
    'INSERT INTO attribute_configs (key, sort_order, data) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET sort_order = excluded.sort_order, data = excluded.data'
  ).run(attr.key, order, JSON.stringify(attr));
  return attr;
}

export function listRules(db: DatabaseSync): SignatureRule[] {
  const rows = db.prepare('SELECT data FROM rules ORDER BY kind ASC, priority ASC').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as SignatureRule);
}

export function getRule(db: DatabaseSync, id: string): SignatureRule | null {
  const row = db.prepare('SELECT data FROM rules WHERE id = ?').get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as SignatureRule) : null;
}

export function saveRule(db: DatabaseSync, rule: SignatureRule): SignatureRule {
  db.prepare(
    'INSERT INTO rules (id, kind, priority, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, priority = excluded.priority, data = excluded.data'
  ).run(rule.id, rule.kind, rule.priority, JSON.stringify(rule));
  return rule;
}

export function deleteRule(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM rules WHERE id = ?').run(id);
}

export function listTemplates(db: DatabaseSync): SignatureTemplate[] {
  const rows = db.prepare('SELECT data FROM templates').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as SignatureTemplate);
}

export function saveTemplate(db: DatabaseSync, tpl: SignatureTemplate): SignatureTemplate {
  db.prepare(
    'INSERT INTO templates (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(tpl.id, JSON.stringify(tpl));
  return tpl;
}

export function deleteTemplate(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM templates WHERE id = ?').run(id);
}

export function listConditionalPlaceholders(db: DatabaseSync): ConditionalPlaceholder[] {
  const rows = db.prepare('SELECT data FROM conditional_placeholders').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as ConditionalPlaceholder);
}

export function saveConditionalPlaceholder(
  db: DatabaseSync,
  cp: ConditionalPlaceholder
): ConditionalPlaceholder {
  db.prepare(
    'INSERT INTO conditional_placeholders (id, name, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data'
  ).run(cp.id, cp.name, JSON.stringify(cp));
  return cp;
}

export function deleteConditionalPlaceholder(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM conditional_placeholders WHERE id = ?').run(id);
}

export function listSurveys(db: DatabaseSync): Survey[] {
  const rows = db.prepare('SELECT data FROM surveys').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as Survey);
}

export function getSurvey(db: DatabaseSync, id: string): Survey | null {
  const row = db.prepare('SELECT data FROM surveys WHERE id = ?').get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as Survey) : null;
}

export function saveSurvey(db: DatabaseSync, survey: Survey): Survey {
  db.prepare(
    'INSERT INTO surveys (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(survey.id, JSON.stringify(survey));
  return survey;
}

export function deleteSurvey(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM surveys WHERE id = ?').run(id);
  db.prepare('DELETE FROM survey_responses WHERE survey_id = ?').run(id);
}

export function listSurveyResponses(db: DatabaseSync, surveyId?: string): SurveyResponse[] {
  const rows = surveyId
    ? (db
        .prepare('SELECT data FROM survey_responses WHERE survey_id = ? ORDER BY created_at DESC')
        .all(surveyId) as { data: string }[])
    : (db.prepare('SELECT data FROM survey_responses ORDER BY created_at DESC').all() as {
        data: string;
      }[]);
  return rows.map((r) => JSON.parse(r.data) as SurveyResponse);
}

export function saveSurveyResponse(db: DatabaseSync, resp: SurveyResponse): SurveyResponse {
  db.prepare(
    'INSERT INTO survey_responses (id, survey_id, created_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(resp.id, resp.surveyId, resp.createdAt, JSON.stringify(resp));
  return resp;
}

export function listAdmins(db: DatabaseSync): AdminMember[] {
  const rows = db.prepare('SELECT data FROM admins').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as AdminMember);
}

export function saveAdmin(db: DatabaseSync, admin: AdminMember): AdminMember {
  db.prepare(
    'INSERT INTO admins (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(admin.id, JSON.stringify(admin));
  return admin;
}

export function deleteAdmin(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM admins WHERE id = ?').run(id);
}

export function listTrackedLinks(db: DatabaseSync): TrackedLink[] {
  const rows = db.prepare('SELECT data FROM tracked_links').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as TrackedLink);
}

export function getTrackedLink(db: DatabaseSync, id: string): TrackedLink | null {
  const row = db.prepare('SELECT data FROM tracked_links WHERE id = ?').get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as TrackedLink) : null;
}

export function saveTrackedLink(db: DatabaseSync, link: TrackedLink): TrackedLink {
  db.prepare(
    'INSERT INTO tracked_links (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(link.id, JSON.stringify(link));
  return link;
}

export function listMailMessages(db: DatabaseSync): MailMessage[] {
  const rows = db.prepare('SELECT data FROM mail_messages ORDER BY sent_at DESC LIMIT 100').all() as {
    data: string;
  }[];
  return rows.map((r) => JSON.parse(r.data) as MailMessage);
}

export function saveMailMessage(db: DatabaseSync, msg: MailMessage): MailMessage {
  db.prepare('INSERT INTO mail_messages (id, sent_at, data) VALUES (?, ?, ?)').run(
    msg.id,
    msg.sentAt,
    JSON.stringify(msg)
  );
  return msg;
}

export function saveOAuthState(db: DatabaseSync, record: OAuthStateRecord): void {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM oauth_states WHERE created_at < ?').run(cutoff);
  db.prepare(
    'INSERT INTO oauth_states (state, data, created_at) VALUES (?, ?, ?) ON CONFLICT(state) DO UPDATE SET data = excluded.data, created_at = excluded.created_at'
  ).run(record.state, JSON.stringify(record), record.createdAt);
}

export function consumeOAuthState(db: DatabaseSync, state: string): OAuthStateRecord | null {
  const row = db.prepare('SELECT data FROM oauth_states WHERE state = ?').get(state) as
    | { data: string }
    | undefined;
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  if (!row) return null;
  const parsed = JSON.parse(row.data) as OAuthStateRecord;
  if (Date.now() - new Date(parsed.createdAt).getTime() > 15 * 60 * 1000) {
    return null;
  }
  return parsed;
}

export function getOAuthConnection(db: DatabaseSync, tenantId: string): OAuthConnectionRecord | null {
  const row = db
    .prepare('SELECT data FROM oauth_connections WHERE tenant_id = ?')
    .get(tenantId) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as OAuthConnectionRecord) : null;
}

export function saveOAuthConnection(db: DatabaseSync, conn: OAuthConnectionRecord): OAuthConnectionRecord {
  db.prepare(
    'INSERT INTO oauth_connections (tenant_id, provider, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(tenant_id) DO UPDATE SET provider = excluded.provider, data = excluded.data, updated_at = excluded.updated_at'
  ).run(conn.tenantId, conn.provider, JSON.stringify(conn), new Date().toISOString());
  return conn;
}

export function deleteOAuthConnection(db: DatabaseSync, tenantId: string): void {
  db.prepare('DELETE FROM oauth_connections WHERE tenant_id = ?').run(tenantId);
}

export function recordAddinTelemetry(
  db: DatabaseSync,
  evt: Omit<AddinTelemetryEvent, 'id' | 'createdAt'>
): void {
  const id = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO addin_telemetry (id, stage, platform, user_agent, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    evt.stage.slice(0, 64),
    evt.platform.slice(0, 48),
    evt.userAgent.slice(0, 260),
    evt.detail.slice(0, 500),
    createdAt
  );
  db.prepare(
    'DELETE FROM addin_telemetry WHERE id NOT IN (SELECT id FROM addin_telemetry ORDER BY created_at DESC LIMIT 50)'
  ).run();
}

export function listAddinTelemetry(db: DatabaseSync): AddinTelemetryEvent[] {
  const rows = db
    .prepare(
      'SELECT id, stage, platform, user_agent, detail, created_at FROM addin_telemetry ORDER BY created_at DESC LIMIT 50'
    )
    .all() as {
    id: string;
    stage: string;
    platform: string;
    user_agent: string;
    detail: string;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    stage: r.stage,
    platform: r.platform,
    userAgent: r.user_agent,
    detail: r.detail,
    createdAt: r.created_at,
  }));
}

export function saveAuthSession(db: DatabaseSync, session: AuthSessionRecord): AuthSessionRecord {
  const nowIso = new Date().toISOString();
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(nowIso);
  db.prepare(
    'INSERT INTO auth_sessions (id, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
  ).run(session.id, JSON.stringify(session), session.expiresAt);
  return session;
}

export function getAuthSession(db: DatabaseSync, id: string): AuthSessionRecord | null {
  if (!id) return null;
  const row = db
    .prepare('SELECT data, expires_at FROM auth_sessions WHERE id = ?')
    .get(id) as { data: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM auth_sessions WHERE id = ?').run(id);
    return null;
  }
  return JSON.parse(row.data) as AuthSessionRecord;
}

export function deleteAuthSession(db: DatabaseSync, id: string): void {
  if (!id) return;
  db.prepare('DELETE FROM auth_sessions WHERE id = ?').run(id);
}

export function saveSsoTicket(db: DatabaseSync, ticket: SsoTicketRecord): SsoTicketRecord {
  const nowIso = new Date().toISOString();
  db.prepare('DELETE FROM sso_tickets WHERE expires_at < ?').run(nowIso);
  db.prepare(
    'INSERT INTO sso_tickets (ticket, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(ticket) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
  ).run(ticket.ticket, JSON.stringify(ticket), ticket.expiresAt);
  return ticket;
}

export function consumeSsoTicket(db: DatabaseSync, ticket: string): SsoTicketRecord | null {
  if (!ticket) return null;
  const row = db
    .prepare('SELECT data, expires_at FROM sso_tickets WHERE ticket = ?')
    .get(ticket) as { data: string; expires_at: string } | undefined;
  db.prepare('DELETE FROM sso_tickets WHERE ticket = ?').run(ticket);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return JSON.parse(row.data) as SsoTicketRecord;
}

export function saveSignupIntent(db: DatabaseSync, intent: SignupIntentRecord): SignupIntentRecord {
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM signup_intents WHERE created_at < ?').run(cutoff);
  db.prepare(
    'INSERT INTO signup_intents (id, data, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, created_at = excluded.created_at'
  ).run(intent.id, JSON.stringify(intent), intent.createdAt);
  return intent;
}

export function consumeSignupIntent(db: DatabaseSync, id: string): SignupIntentRecord | null {
  if (!id) return null;
  const row = db.prepare('SELECT data FROM signup_intents WHERE id = ?').get(id) as
    | { data: string }
    | undefined;
  db.prepare('DELETE FROM signup_intents WHERE id = ?').run(id);
  if (!row) return null;
  const parsed = JSON.parse(row.data) as SignupIntentRecord;
  if (Date.now() - new Date(parsed.createdAt).getTime() > 60 * 60 * 1000) return null;
  return parsed;
}

export function listSubscriptionPlans(db: DatabaseSync): SubscriptionPlan[] {
  const rows = db.prepare('SELECT data FROM subscription_plans').all() as { data: string }[];
  if (rows.length === 0) {
    const defaults = buildDefaultSubscriptionPlans();
    const stmt = db.prepare('INSERT INTO subscription_plans (id, data) VALUES (?, ?)');
    for (const p of defaults) stmt.run(p.id, JSON.stringify(p));
    return defaults;
  }
  return rows
    .map((r) => JSON.parse(r.data) as SubscriptionPlan)
    .sort((a, b) => a.pricePerSeatMonthly - b.pricePerSeatMonthly);
}

export function saveSubscriptionPlan(db: DatabaseSync, plan: SubscriptionPlan): SubscriptionPlan {
  db.prepare(
    'INSERT INTO subscription_plans (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(plan.id, JSON.stringify(plan));
  return plan;
}

export function deleteSubscriptionPlan(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM subscription_plans WHERE id = ?').run(id);
}

export function listSubscriptionOrders(db: DatabaseSync, tenantId?: string): SubscriptionOrder[] {
  const rows = (
    tenantId
      ? db
          .prepare('SELECT data FROM subscription_orders WHERE tenant_id = ? ORDER BY created_at DESC')
          .all(tenantId)
      : db.prepare('SELECT data FROM subscription_orders ORDER BY created_at DESC LIMIT 100').all()
  ) as { data: string }[];
  return rows.map((r) => normalizeOrderCurrency(JSON.parse(r.data) as SubscriptionOrder));
}

export function saveSubscriptionOrder(
  db: DatabaseSync,
  order: SubscriptionOrder
): SubscriptionOrder {
  db.prepare(
    'INSERT INTO subscription_orders (id, tenant_id, created_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(order.id, order.tenantId, order.createdAt, JSON.stringify(order));
  return order;
}

export async function ensureDefaultPlatformAdmin(db: DatabaseSync): Promise<void> {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM platform_admins').get() as { cnt: number };
  if (row.cnt > 0) return;
  const rootAdmin = await buildDefaultSuperAdminRecord();
  db.prepare('INSERT OR IGNORE INTO platform_admins (id, username, data) VALUES (?, ?, ?)').run(
    rootAdmin.id,
    rootAdmin.username.toLowerCase(),
    JSON.stringify(rootAdmin)
  );
}

export async function listPlatformAdmins(db: DatabaseSync): Promise<PlatformAdminRecord[]> {
  await ensureDefaultPlatformAdmin(db);
  const rows = db.prepare('SELECT data FROM platform_admins').all() as {
    data: string;
  }[];
  return rows
    .map((r) => JSON.parse(r.data) as PlatformAdminRecord)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getPlatformAdminByUsername(
  db: DatabaseSync,
  username: string
): Promise<PlatformAdminRecord | null> {
  await ensureDefaultPlatformAdmin(db);
  const row = db
    .prepare('SELECT data FROM platform_admins WHERE username = ?')
    .get(username.trim().toLowerCase()) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as PlatformAdminRecord) : null;
}

export function savePlatformAdmin(
  db: DatabaseSync,
  admin: PlatformAdminRecord
): PlatformAdminRecord {
  db.prepare(
    'INSERT INTO platform_admins (id, username, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET username = excluded.username, data = excluded.data'
  ).run(admin.id, admin.username.trim().toLowerCase(), JSON.stringify(admin));
  return admin;
}

export function deletePlatformAdmin(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM platform_admins WHERE id = ?').run(id);
}

export function savePlatformSession(
  db: DatabaseSync,
  session: PlatformSessionRecord
): PlatformSessionRecord {
  const nowIso = new Date().toISOString();
  db.prepare('DELETE FROM platform_sessions WHERE expires_at < ?').run(nowIso);
  db.prepare(
    'INSERT INTO platform_sessions (id, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
  ).run(session.id, JSON.stringify(session), session.expiresAt);
  return session;
}

export function getPlatformSession(db: DatabaseSync, id: string): PlatformSessionRecord | null {
  if (!id) return null;
  const row = db
    .prepare('SELECT data, expires_at FROM platform_sessions WHERE id = ?')
    .get(id) as { data: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM platform_sessions WHERE id = ?').run(id);
    return null;
  }
  return JSON.parse(row.data) as PlatformSessionRecord;
}

export function deletePlatformSession(db: DatabaseSync, id: string): void {
  if (!id) return;
  db.prepare('DELETE FROM platform_sessions WHERE id = ?').run(id);
}

export function getPlatformSettings(db: DatabaseSync): PlatformSettings {
  const row = db
    .prepare('SELECT data FROM platform_settings WHERE id = ?')
    .get('global') as { data: string } | undefined;
  if (row) {
    return { ...(JSON.parse(row.data) as PlatformSettings), billingCurrency: PLATFORM_CURRENCY };
  }
  const defaults = buildDefaultPlatformSettings();
  db.prepare('INSERT OR IGNORE INTO platform_settings (id, data) VALUES (?, ?)').run(
    'global',
    JSON.stringify(defaults)
  );
  return defaults;
}

export function savePlatformSettings(
  db: DatabaseSync,
  settings: PlatformSettings
): PlatformSettings {
  const next: PlatformSettings = {
    ...settings,
    id: 'global',
    updatedAt: new Date().toISOString(),
  };
  db.prepare(
    'INSERT INTO platform_settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run('global', JSON.stringify(next));
  return next;
}

export function listAllAuthSessions(db: DatabaseSync): AuthSessionRecord[] {
  const nowIso = new Date().toISOString();
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(nowIso);
  const rows = db.prepare('SELECT data FROM auth_sessions').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as AuthSessionRecord);
}

export function listAllOAuthConnections(db: DatabaseSync): OAuthConnectionRecord[] {
  const rows = db.prepare('SELECT data FROM oauth_connections').all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as OAuthConnectionRecord);
}
