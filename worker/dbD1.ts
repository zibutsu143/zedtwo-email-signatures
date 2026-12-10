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
import { buildInitialSeed } from '../server/seedData.ts';
import { normalizeOrderCurrency, PLATFORM_CURRENCY } from '../src/utils/currency.ts';
import { buildDefaultSubscriptionPlans } from '../server/services/billingService.ts';
import {
  buildDefaultPlatformSettings,
  buildDefaultSuperAdminRecord,
} from '../server/services/superadminService.ts';

export interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T = Record<string, unknown>>(col?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1Prepared;
  batch(statements: D1Prepared[]): Promise<unknown[]>;
}

let seededMemo = false;

export async function ensureD1Seeded(db: D1DatabaseLike): Promise<void> {
  if (seededMemo) return;
  const row = await db.prepare('SELECT COUNT(*) as cnt FROM tenants').first<{ cnt: number }>();
  if (row && Number(row.cnt) > 0) {
    seededMemo = true;
    return;
  }

  const seed = buildInitialSeed();
  const stmts: D1Prepared[] = [];

  for (const t of seed.tenants) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO tenants (id, data) VALUES (?, ?)').bind(t.id, JSON.stringify(t)));
  }
  for (const a of seed.admins) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO admins (id, data) VALUES (?, ?)').bind(a.id, JSON.stringify(a)));
  }
  for (const u of seed.users) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO directory_users (id, email, data) VALUES (?, ?, ?)').bind(u.id, u.email.toLowerCase(), JSON.stringify(u))
    );
  }
  seed.attributes.forEach((attr, idx) => {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO attribute_configs (key, sort_order, data) VALUES (?, ?, ?)').bind(attr.key, idx, JSON.stringify(attr))
    );
  });
  for (const tpl of seed.templates) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO templates (id, data) VALUES (?, ?)').bind(tpl.id, JSON.stringify(tpl)));
  }
  for (const r of seed.rules) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO rules (id, kind, priority, data) VALUES (?, ?, ?, ?)').bind(r.id, r.kind, r.priority, JSON.stringify(r))
    );
  }
  for (const cp of seed.conditionals) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO conditional_placeholders (id, name, data) VALUES (?, ?, ?)').bind(cp.id, cp.name, JSON.stringify(cp))
    );
  }
  for (const s of seed.surveys) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO surveys (id, data) VALUES (?, ?)').bind(s.id, JSON.stringify(s)));
  }
  for (const sr of seed.surveyResponses) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO survey_responses (id, survey_id, created_at, data) VALUES (?, ?, ?, ?)').bind(sr.id, sr.surveyId, sr.createdAt, JSON.stringify(sr))
    );
  }
  for (const l of seed.trackedLinks) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO tracked_links (id, data) VALUES (?, ?)').bind(l.id, JSON.stringify(l)));
  }
  for (const m of seed.mailMessages) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO mail_messages (id, sent_at, data) VALUES (?, ?, ?)').bind(m.id, m.sentAt, JSON.stringify(m))
    );
  }

  for (let i = 0; i < stmts.length; i += 40) {
    await db.batch(stmts.slice(i, i + 40));
  }
  seededMemo = true;
}

export async function d1ListTenants(db: D1DatabaseLike): Promise<Tenant[]> {
  const { results } = await db.prepare('SELECT data FROM tenants').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as Tenant);
}

export async function d1GetPrimaryTenant(db: D1DatabaseLike): Promise<Tenant> {
  const row = await db.prepare('SELECT data FROM tenants LIMIT 1').first<{ data: string }>();
  if (!row) throw new Error('No tenant configured');
  return JSON.parse(row.data) as Tenant;
}

export async function d1SaveTenant(db: D1DatabaseLike, t: Tenant): Promise<Tenant> {
  await db
    .prepare('INSERT INTO tenants (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(t.id, JSON.stringify(t))
    .run();
  return t;
}

export async function d1ListAdmins(db: D1DatabaseLike): Promise<AdminMember[]> {
  const { results } = await db.prepare('SELECT data FROM admins').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as AdminMember);
}

export async function d1SaveAdmin(db: D1DatabaseLike, a: AdminMember): Promise<AdminMember> {
  await db
    .prepare('INSERT INTO admins (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(a.id, JSON.stringify(a))
    .run();
  return a;
}

export async function d1DeleteAdmin(db: D1DatabaseLike, id: string): Promise<void> {
  await db.prepare('DELETE FROM admins WHERE id = ?').bind(id).run();
}

export async function d1ListUsers(db: D1DatabaseLike): Promise<DirectoryUser[]> {
  const { results } = await db.prepare('SELECT data FROM directory_users ORDER BY email ASC').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as DirectoryUser);
}

export async function d1FindUserByEmail(db: D1DatabaseLike, email: string): Promise<DirectoryUser | null> {
  const row = await db
    .prepare('SELECT data FROM directory_users WHERE email = ?')
    .bind(email.trim().toLowerCase())
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as DirectoryUser) : null;
}

export async function d1SaveUser(db: D1DatabaseLike, u: DirectoryUser): Promise<DirectoryUser> {
  await db
    .prepare('INSERT INTO directory_users (id, email, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, data = excluded.data')
    .bind(u.id, u.email.trim().toLowerCase(), JSON.stringify(u))
    .run();
  return u;
}

export async function d1DeleteUser(db: D1DatabaseLike, id: string): Promise<void> {
  await db.prepare('DELETE FROM directory_users WHERE id = ?').bind(id).run();
}

export async function d1ListAttributes(db: D1DatabaseLike): Promise<AttributeConfig[]> {
  const { results } = await db.prepare('SELECT data FROM attribute_configs ORDER BY sort_order ASC').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as AttributeConfig);
}

export async function d1SaveAttribute(db: D1DatabaseLike, attr: AttributeConfig): Promise<AttributeConfig> {
  const existing = await db.prepare('SELECT sort_order FROM attribute_configs WHERE key = ?').bind(attr.key).first<{ sort_order: number }>();
  let order = existing?.sort_order;
  if (order === undefined) {
    const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM attribute_configs').first<{ m: number }>();
    order = Number(maxRow?.m ?? -1) + 1;
  }
  await db
    .prepare('INSERT INTO attribute_configs (key, sort_order, data) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET sort_order = excluded.sort_order, data = excluded.data')
    .bind(attr.key, order, JSON.stringify(attr))
    .run();
  return attr;
}

export async function d1ListRules(db: D1DatabaseLike): Promise<SignatureRule[]> {
  const { results } = await db.prepare('SELECT data FROM rules ORDER BY kind ASC, priority ASC').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as SignatureRule);
}

export async function d1GetRule(db: D1DatabaseLike, id: string): Promise<SignatureRule | null> {
  const row = await db.prepare('SELECT data FROM rules WHERE id = ?').bind(id).first<{ data: string }>();
  return row ? (JSON.parse(row.data) as SignatureRule) : null;
}

export async function d1SaveRule(db: D1DatabaseLike, rule: SignatureRule): Promise<SignatureRule> {
  await db
    .prepare('INSERT INTO rules (id, kind, priority, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, priority = excluded.priority, data = excluded.data')
    .bind(rule.id, rule.kind, rule.priority, JSON.stringify(rule))
    .run();
  return rule;
}

export async function d1DeleteRule(db: D1DatabaseLike, id: string): Promise<void> {
  await db.prepare('DELETE FROM rules WHERE id = ?').bind(id).run();
}

export async function d1ListTemplates(db: D1DatabaseLike): Promise<SignatureTemplate[]> {
  const { results } = await db.prepare('SELECT data FROM templates').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as SignatureTemplate);
}

export async function d1SaveTemplate(db: D1DatabaseLike, tpl: SignatureTemplate): Promise<SignatureTemplate> {
  await db
    .prepare('INSERT INTO templates (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(tpl.id, JSON.stringify(tpl))
    .run();
  return tpl;
}

export async function d1DeleteTemplate(db: D1DatabaseLike, id: string): Promise<void> {
  await db.prepare('DELETE FROM templates WHERE id = ?').bind(id).run();
}

export async function d1ListConditionals(db: D1DatabaseLike): Promise<ConditionalPlaceholder[]> {
  const { results } = await db.prepare('SELECT data FROM conditional_placeholders').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as ConditionalPlaceholder);
}

export async function d1SaveConditional(db: D1DatabaseLike, cp: ConditionalPlaceholder): Promise<ConditionalPlaceholder> {
  await db
    .prepare('INSERT INTO conditional_placeholders (id, name, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data')
    .bind(cp.id, cp.name, JSON.stringify(cp))
    .run();
  return cp;
}

export async function d1DeleteConditional(db: D1DatabaseLike, id: string): Promise<void> {
  await db.prepare('DELETE FROM conditional_placeholders WHERE id = ?').bind(id).run();
}

export async function d1ListSurveys(db: D1DatabaseLike): Promise<Survey[]> {
  const { results } = await db.prepare('SELECT data FROM surveys').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as Survey);
}

export async function d1GetSurvey(db: D1DatabaseLike, id: string): Promise<Survey | null> {
  const row = await db.prepare('SELECT data FROM surveys WHERE id = ?').bind(id).first<{ data: string }>();
  return row ? (JSON.parse(row.data) as Survey) : null;
}

export async function d1SaveSurvey(db: D1DatabaseLike, s: Survey): Promise<Survey> {
  await db
    .prepare('INSERT INTO surveys (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(s.id, JSON.stringify(s))
    .run();
  return s;
}

export async function d1DeleteSurvey(db: D1DatabaseLike, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM surveys WHERE id = ?').bind(id),
    db.prepare('DELETE FROM survey_responses WHERE survey_id = ?').bind(id),
  ]);
}

export async function d1ListSurveyResponses(db: D1DatabaseLike, surveyId?: string): Promise<SurveyResponse[]> {
  const stmt = surveyId
    ? db.prepare('SELECT data FROM survey_responses WHERE survey_id = ? ORDER BY created_at DESC').bind(surveyId)
    : db.prepare('SELECT data FROM survey_responses ORDER BY created_at DESC');
  const { results } = await stmt.all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as SurveyResponse);
}

export async function d1SaveSurveyResponse(db: D1DatabaseLike, resp: SurveyResponse): Promise<SurveyResponse> {
  await db
    .prepare('INSERT INTO survey_responses (id, survey_id, created_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(resp.id, resp.surveyId, resp.createdAt, JSON.stringify(resp))
    .run();
  return resp;
}

export async function d1ListTrackedLinks(db: D1DatabaseLike): Promise<TrackedLink[]> {
  const { results } = await db.prepare('SELECT data FROM tracked_links').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as TrackedLink);
}

export async function d1GetTrackedLink(db: D1DatabaseLike, id: string): Promise<TrackedLink | null> {
  const row = await db.prepare('SELECT data FROM tracked_links WHERE id = ?').bind(id).first<{ data: string }>();
  return row ? (JSON.parse(row.data) as TrackedLink) : null;
}

export async function d1SaveTrackedLink(db: D1DatabaseLike, link: TrackedLink): Promise<TrackedLink> {
  await db
    .prepare('INSERT INTO tracked_links (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(link.id, JSON.stringify(link))
    .run();
  return link;
}

export async function d1ListMailMessages(db: D1DatabaseLike): Promise<MailMessage[]> {
  const { results } = await db.prepare('SELECT data FROM mail_messages ORDER BY sent_at DESC LIMIT 100').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as MailMessage);
}

export async function d1SaveMailMessage(db: D1DatabaseLike, msg: MailMessage): Promise<MailMessage> {
  await db
    .prepare('INSERT INTO mail_messages (id, sent_at, data) VALUES (?, ?, ?)')
    .bind(msg.id, msg.sentAt, JSON.stringify(msg))
    .run();
  return msg;
}

export async function d1ListAutoresponderLogs(db: D1DatabaseLike) {
  const { results } = await db
    .prepare('SELECT rule_id, sender_email, sent_at FROM autoresponder_log')
    .all<{ rule_id: string; sender_email: string; sent_at: string }>();
  return results.map((r) => ({ ruleId: r.rule_id, senderEmail: r.sender_email, sentAt: r.sent_at }));
}

export async function d1InsertAutoresponderLog(
  db: D1DatabaseLike,
  id: string,
  ruleId: string,
  senderEmail: string,
  sentAt: string
) {
  await db
    .prepare('INSERT INTO autoresponder_log (id, rule_id, sender_email, sent_at) VALUES (?, ?, ?, ?)')
    .bind(id, ruleId, senderEmail, sentAt)
    .run();
}

export async function d1SaveOAuthState(db: D1DatabaseLike, record: OAuthStateRecord): Promise<void> {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM oauth_states WHERE created_at < ?').bind(cutoff),
    db
      .prepare(
        'INSERT INTO oauth_states (state, data, created_at) VALUES (?, ?, ?) ON CONFLICT(state) DO UPDATE SET data = excluded.data, created_at = excluded.created_at'
      )
      .bind(record.state, JSON.stringify(record), record.createdAt),
  ]);
}

export async function d1ConsumeOAuthState(
  db: D1DatabaseLike,
  state: string
): Promise<OAuthStateRecord | null> {
  const row = await db
    .prepare('SELECT data FROM oauth_states WHERE state = ?')
    .bind(state)
    .first<{ data: string }>();
  await db.prepare('DELETE FROM oauth_states WHERE state = ?').bind(state).run();
  if (!row) return null;
  const parsed = JSON.parse(row.data) as OAuthStateRecord;
  if (Date.now() - new Date(parsed.createdAt).getTime() > 15 * 60 * 1000) {
    return null;
  }
  return parsed;
}

export async function d1GetOAuthConnection(
  db: D1DatabaseLike,
  tenantId: string
): Promise<OAuthConnectionRecord | null> {
  const row = await db
    .prepare('SELECT data FROM oauth_connections WHERE tenant_id = ?')
    .bind(tenantId)
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as OAuthConnectionRecord) : null;
}

export async function d1SaveOAuthConnection(
  db: D1DatabaseLike,
  conn: OAuthConnectionRecord
): Promise<OAuthConnectionRecord> {
  await db
    .prepare(
      'INSERT INTO oauth_connections (tenant_id, provider, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(tenant_id) DO UPDATE SET provider = excluded.provider, data = excluded.data, updated_at = excluded.updated_at'
    )
    .bind(conn.tenantId, conn.provider, JSON.stringify(conn), new Date().toISOString())
    .run();
  return conn;
}

export async function d1DeleteOAuthConnection(db: D1DatabaseLike, tenantId: string): Promise<void> {
  await db.prepare('DELETE FROM oauth_connections WHERE tenant_id = ?').bind(tenantId).run();
}

async function ensureD1TelemetryTable(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS addin_telemetry (id TEXT PRIMARY KEY, stage TEXT NOT NULL, platform TEXT NOT NULL, user_agent TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL)'
    )
    .run();
}

export async function d1RecordAddinTelemetry(
  db: D1DatabaseLike,
  evt: Omit<AddinTelemetryEvent, 'id' | 'createdAt'>
): Promise<void> {
  await ensureD1TelemetryTable(db);
  const id = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        'INSERT INTO addin_telemetry (id, stage, platform, user_agent, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(
        id,
        evt.stage.slice(0, 64),
        evt.platform.slice(0, 48),
        evt.userAgent.slice(0, 260),
        evt.detail.slice(0, 500),
        createdAt
      ),
    db.prepare(
      'DELETE FROM addin_telemetry WHERE id NOT IN (SELECT id FROM addin_telemetry ORDER BY created_at DESC LIMIT 50)'
    ),
  ]);
}

export async function d1ListAddinTelemetry(db: D1DatabaseLike): Promise<AddinTelemetryEvent[]> {
  await ensureD1TelemetryTable(db);
  const { results } = await db
    .prepare(
      'SELECT id, stage, platform, user_agent, detail, created_at FROM addin_telemetry ORDER BY created_at DESC LIMIT 50'
    )
    .all<{
      id: string;
      stage: string;
      platform: string;
      user_agent: string;
      detail: string;
      created_at: string;
    }>();
  return results.map((r) => ({
    id: r.id,
    stage: r.stage,
    platform: r.platform,
    userAgent: r.user_agent,
    detail: r.detail,
    createdAt: r.created_at,
  }));
}

let authBillingInitMemo = false;

async function ensureD1AuthBillingTables(db: D1DatabaseLike): Promise<void> {
  if (authBillingInitMemo) return;
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS sso_tickets (ticket TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS signup_intents (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS subscription_plans (id TEXT PRIMARY KEY, data TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS subscription_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS platform_admins (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, data TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS platform_sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS platform_settings (id TEXT PRIMARY KEY, data TEXT NOT NULL)'
    ),
  ]);
  authBillingInitMemo = true;
}

export async function d1SaveAuthSession(
  db: D1DatabaseLike,
  session: AuthSessionRecord
): Promise<AuthSessionRecord> {
  await ensureD1AuthBillingTables(db);
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(nowIso),
    db
      .prepare(
        'INSERT INTO auth_sessions (id, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
      )
      .bind(session.id, JSON.stringify(session), session.expiresAt),
  ]);
  return session;
}

export async function d1GetAuthSession(
  db: D1DatabaseLike,
  id: string
): Promise<AuthSessionRecord | null> {
  if (!id) return null;
  await ensureD1AuthBillingTables(db);
  const row = await db
    .prepare('SELECT data, expires_at FROM auth_sessions WHERE id = ?')
    .bind(id)
    .first<{ data: string; expires_at: string }>();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM auth_sessions WHERE id = ?').bind(id).run();
    return null;
  }
  return JSON.parse(row.data) as AuthSessionRecord;
}

export async function d1DeleteAuthSession(db: D1DatabaseLike, id: string): Promise<void> {
  if (!id) return;
  await ensureD1AuthBillingTables(db);
  await db.prepare('DELETE FROM auth_sessions WHERE id = ?').bind(id).run();
}

export async function d1SaveSsoTicket(
  db: D1DatabaseLike,
  ticket: SsoTicketRecord
): Promise<SsoTicketRecord> {
  await ensureD1AuthBillingTables(db);
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM sso_tickets WHERE expires_at < ?').bind(nowIso),
    db
      .prepare(
        'INSERT INTO sso_tickets (ticket, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(ticket) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
      )
      .bind(ticket.ticket, JSON.stringify(ticket), ticket.expiresAt),
  ]);
  return ticket;
}

export async function d1ConsumeSsoTicket(
  db: D1DatabaseLike,
  ticket: string
): Promise<SsoTicketRecord | null> {
  if (!ticket) return null;
  await ensureD1AuthBillingTables(db);
  const row = await db
    .prepare('SELECT data, expires_at FROM sso_tickets WHERE ticket = ?')
    .bind(ticket)
    .first<{ data: string; expires_at: string }>();
  await db.prepare('DELETE FROM sso_tickets WHERE ticket = ?').bind(ticket).run();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return JSON.parse(row.data) as SsoTicketRecord;
}

export async function d1SaveSignupIntent(
  db: D1DatabaseLike,
  intent: SignupIntentRecord
): Promise<SignupIntentRecord> {
  await ensureD1AuthBillingTables(db);
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM signup_intents WHERE created_at < ?').bind(cutoff),
    db
      .prepare(
        'INSERT INTO signup_intents (id, data, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, created_at = excluded.created_at'
      )
      .bind(intent.id, JSON.stringify(intent), intent.createdAt),
  ]);
  return intent;
}

export async function d1ConsumeSignupIntent(
  db: D1DatabaseLike,
  id: string
): Promise<SignupIntentRecord | null> {
  if (!id) return null;
  await ensureD1AuthBillingTables(db);
  const row = await db
    .prepare('SELECT data FROM signup_intents WHERE id = ?')
    .bind(id)
    .first<{ data: string }>();
  await db.prepare('DELETE FROM signup_intents WHERE id = ?').bind(id).run();
  if (!row) return null;
  const parsed = JSON.parse(row.data) as SignupIntentRecord;
  if (Date.now() - new Date(parsed.createdAt).getTime() > 60 * 60 * 1000) return null;
  return parsed;
}

export async function d1ListSubscriptionPlans(db: D1DatabaseLike): Promise<SubscriptionPlan[]> {
  await ensureD1AuthBillingTables(db);
  const { results } = await db
    .prepare('SELECT data FROM subscription_plans')
    .all<{ data: string }>();
  if (results.length === 0) {
    const defaults = buildDefaultSubscriptionPlans();
    await db.batch(
      defaults.map((p) =>
        db
          .prepare('INSERT OR IGNORE INTO subscription_plans (id, data) VALUES (?, ?)')
          .bind(p.id, JSON.stringify(p))
      )
    );
    return defaults;
  }
  return results
    .map((r) => JSON.parse(r.data) as SubscriptionPlan)
    .sort((a, b) => a.pricePerSeatMonthly - b.pricePerSeatMonthly);
}

export async function d1SaveSubscriptionPlan(
  db: D1DatabaseLike,
  plan: SubscriptionPlan
): Promise<SubscriptionPlan> {
  await ensureD1AuthBillingTables(db);
  await db
    .prepare(
      'INSERT INTO subscription_plans (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
    )
    .bind(plan.id, JSON.stringify(plan))
    .run();
  return plan;
}

export async function d1DeleteSubscriptionPlan(db: D1DatabaseLike, id: string): Promise<void> {
  await ensureD1AuthBillingTables(db);
  await db.prepare('DELETE FROM subscription_plans WHERE id = ?').bind(id).run();
}

export async function d1ListSubscriptionOrders(
  db: D1DatabaseLike,
  tenantId?: string
): Promise<SubscriptionOrder[]> {
  await ensureD1AuthBillingTables(db);
  const { results } = tenantId
    ? await db
        .prepare('SELECT data FROM subscription_orders WHERE tenant_id = ? ORDER BY created_at DESC')
        .bind(tenantId)
        .all<{ data: string }>()
    : await db
        .prepare('SELECT data FROM subscription_orders ORDER BY created_at DESC LIMIT 100')
        .all<{ data: string }>();
  return results.map((r) => normalizeOrderCurrency(JSON.parse(r.data) as SubscriptionOrder));
}

export async function d1SaveSubscriptionOrder(
  db: D1DatabaseLike,
  order: SubscriptionOrder
): Promise<SubscriptionOrder> {
  await ensureD1AuthBillingTables(db);
  await db
    .prepare(
      'INSERT INTO subscription_orders (id, tenant_id, created_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
    )
    .bind(order.id, order.tenantId, order.createdAt, JSON.stringify(order))
    .run();
  return order;
}

export async function d1EnsureDefaultPlatformAdmin(db: D1DatabaseLike): Promise<void> {
  await ensureD1AuthBillingTables(db);
  const row = await db.prepare('SELECT COUNT(*) as cnt FROM platform_admins').first<{ cnt: number }>();
  if (row && Number(row.cnt) > 0) return;
  const root = await buildDefaultSuperAdminRecord();
  await db
    .prepare('INSERT OR IGNORE INTO platform_admins (id, username, data) VALUES (?, ?, ?)')
    .bind(root.id, root.username.toLowerCase(), JSON.stringify(root))
    .run();
}

export async function d1ListPlatformAdmins(db: D1DatabaseLike): Promise<PlatformAdminRecord[]> {
  await d1EnsureDefaultPlatformAdmin(db);
  const { results } = await db
    .prepare('SELECT data FROM platform_admins')
    .all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as PlatformAdminRecord);
}

export async function d1GetPlatformAdminByUsername(
  db: D1DatabaseLike,
  username: string
): Promise<PlatformAdminRecord | null> {
  await d1EnsureDefaultPlatformAdmin(db);
  const row = await db
    .prepare('SELECT data FROM platform_admins WHERE username = ?')
    .bind(username.trim().toLowerCase())
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as PlatformAdminRecord) : null;
}

export async function d1SavePlatformAdmin(
  db: D1DatabaseLike,
  admin: PlatformAdminRecord
): Promise<PlatformAdminRecord> {
  await ensureD1AuthBillingTables(db);
  await db
    .prepare(
      'INSERT INTO platform_admins (id, username, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET username = excluded.username, data = excluded.data'
    )
    .bind(admin.id, admin.username.trim().toLowerCase(), JSON.stringify(admin))
    .run();
  return admin;
}

export async function d1DeletePlatformAdmin(db: D1DatabaseLike, id: string): Promise<void> {
  await ensureD1AuthBillingTables(db);
  await db.prepare('DELETE FROM platform_admins WHERE id = ?').bind(id).run();
}

export async function d1SavePlatformSession(
  db: D1DatabaseLike,
  session: PlatformSessionRecord
): Promise<PlatformSessionRecord> {
  await ensureD1AuthBillingTables(db);
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM platform_sessions WHERE expires_at < ?').bind(nowIso),
    db
      .prepare(
        'INSERT INTO platform_sessions (id, data, expires_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at'
      )
      .bind(session.id, JSON.stringify(session), session.expiresAt),
  ]);
  return session;
}

export async function d1GetPlatformSession(
  db: D1DatabaseLike,
  id: string
): Promise<PlatformSessionRecord | null> {
  if (!id) return null;
  await ensureD1AuthBillingTables(db);
  const row = await db
    .prepare('SELECT data, expires_at FROM platform_sessions WHERE id = ?')
    .bind(id)
    .first<{ data: string; expires_at: string }>();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM platform_sessions WHERE id = ?').bind(id).run();
    return null;
  }
  return JSON.parse(row.data) as PlatformSessionRecord;
}

export async function d1DeletePlatformSession(db: D1DatabaseLike, id: string): Promise<void> {
  if (!id) return;
  await ensureD1AuthBillingTables(db);
  await db.prepare('DELETE FROM platform_sessions WHERE id = ?').bind(id).run();
}

export async function d1GetPlatformSettings(db: D1DatabaseLike): Promise<PlatformSettings> {
  await ensureD1AuthBillingTables(db);
  const row = await db
    .prepare('SELECT data FROM platform_settings WHERE id = ?')
    .bind('global')
    .first<{ data: string }>();
  if (row) {
    return { ...(JSON.parse(row.data) as PlatformSettings), billingCurrency: PLATFORM_CURRENCY };
  }
  const defaults = buildDefaultPlatformSettings();
  await db
    .prepare('INSERT OR IGNORE INTO platform_settings (id, data) VALUES (?, ?)')
    .bind('global', JSON.stringify(defaults))
    .run();
  return defaults;
}

export async function d1SavePlatformSettings(
  db: D1DatabaseLike,
  settings: PlatformSettings
): Promise<PlatformSettings> {
  await ensureD1AuthBillingTables(db);
  const next: PlatformSettings = {
    ...settings,
    id: 'global',
    updatedAt: new Date().toISOString(),
  };
  await db
    .prepare(
      'INSERT INTO platform_settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
    )
    .bind('global', JSON.stringify(next))
    .run();
  return next;
}

export async function d1ListAllAuthSessions(db: D1DatabaseLike): Promise<AuthSessionRecord[]> {
  await ensureD1AuthBillingTables(db);
  const nowIso = new Date().toISOString();
  await db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(nowIso).run();
  const { results } = await db.prepare('SELECT data FROM auth_sessions').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as AuthSessionRecord);
}

export async function d1ListAllOAuthConnections(
  db: D1DatabaseLike
): Promise<OAuthConnectionRecord[]> {
  const { results } = await db.prepare('SELECT data FROM oauth_connections').all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as OAuthConnectionRecord);
}
