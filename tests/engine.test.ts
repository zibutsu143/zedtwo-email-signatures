import assert from 'node:assert/strict';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  consumeOAuthState,
  getOAuthConnection,
  getPrimaryTenant,
  listAdmins,
  listConditionalPlaceholders,
  listRules,
  listUsers,
  resetDbForTesting,
  saveAuthSession,
  saveOAuthState,
} from '../server/db.ts';
import { htmlToPlainText } from '../server/engine/htmlToPlainText.ts';
import { resolvePlaceholders } from '../server/engine/placeholderEngine.ts';
import { evaluateRules } from '../server/engine/ruleEngine.ts';
import { createApp } from '../server/index.ts';
import {
  isAllowedReturnOrigin,
  resolveAppFromHost,
  resolveAppOriginMap,
  resolveAppTargetUrl,
  shouldOpenInSeparateWindow,
} from '../server/services/appUrls.ts';
import { extractInlineDataUris } from '../server/services/mailer.ts';
import {
  buildMicrosoftAuthorizeUrl,
  computePkceChallenge,
  parseJwtPayload,
} from '../server/services/microsoftGraph.ts';
import { createSessionRecord, SESSION_COOKIE_NAME } from '../server/services/ssoService.ts';

function setupMemoryDb() {
  const db = new DatabaseSync(':memory:');
  resetDbForTesting(db);
  return db;
}

function mintTestAuthCookie(db: DatabaseSync, email = 'elena.rostova@northwind.io'): string {
  const tenant = getPrimaryTenant(db);
  const session = createSessionRecord({
    userEmail: email,
    userName: 'Test Admin',
    tenant,
    admins: listAdmins(db),
    users: listUsers(db),
    forceOwner: true,
  });
  saveAuthSession(db, session);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.id)}`;
}

function extractSessionCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/zedtwo_session=([^;]+)/);
  assert.ok(match, `Expected zedtwo_session cookie in Set-Cookie header, got "${raw}"`);
  return `zedtwo_session=${match[1]}`;
}

test('placeholderEngine resolves user attributes, {RT} blank removal, conditionals, and QR codes', async () => {
  const db = setupMemoryDb();
  const users = listUsers(db);
  const conditionals = listConditionalPlaceholders(db);

  // Marcus Chen (usr-3) has empty mobile ('') and department 'Customer Support'
  const marcus = users.find((u) => u.email === 'marcus.chen@northwind.io')!;
  const david = users.find((u) => u.email === 'david.johnson@northwind.io')!;

  const template =
    '<p>{First name} {Last name} ({ZedTwo.Pronouns})</p>' +
    '<p>{RT}Mobile: {Mobile} | {/RT}{RT}Phone: {Phone}{/RT}</p>' +
    '<p>{Conditional:RegionalSupportDesk}</p>' +
    '<div>{QR Code}</div>';

  const renderedMarcus = await resolvePlaceholders(template, marcus, conditionals);
  assert.ok(renderedMarcus.includes('Marcus Chen (he/him)'));
  assert.ok(!renderedMarcus.includes('Mobile:'), 'Empty mobile should strip entire {RT} block');
  assert.ok(renderedMarcus.includes('Phone: +1 (555) 800-9144'));
  assert.ok(renderedMarcus.includes('24/7 Priority Support'));
  assert.ok(renderedMarcus.includes('data:image/png;base64,'), 'QR code data URI should be generated');

  const renderedDavid = await resolvePlaceholders(template, david, conditionals);
  assert.ok(renderedDavid.includes('Mobile: +1 (555) 202-0109 | Phone: +1 (555) 800-9017'));
  assert.ok(renderedDavid.includes('Global Switchboard'));
});

test('ruleEngine evaluates external vs internal routing, #nosig keyword removal, and reply placement', async () => {
  const db = setupMemoryDb();
  const tenant = getPrimaryTenant(db);
  const rules = listRules(db);
  const users = listUsers(db);
  const conditionals = listConditionalPlaceholders(db);

  // 1. Customer Support -> External should hit Support CSAT rule first and stop
  const supportExternal = await evaluateRules(
    {
      fromEmail: 'marcus.chen@northwind.io',
      toEmails: ['customer@example.com'],
      subject: 'Ticket #104 resolved',
      bodyHtml: '<p>Your ticket is resolved.</p>',
      modeFilter: 'cloud',
    },
    { tenant, rules, users, conditionals }
  );
  assert.deepEqual(supportExternal.appliedRuleIds, ['rule-cloud-support']);
  assert.ok(supportExternal.finalHtml.includes('How would you rate our support today?'));

  // 2. Internal email should hit Internal Compact Signature
  const internalRes = await evaluateRules(
    {
      fromEmail: 'david.johnson@northwind.io',
      toEmails: ['elena.rostova@northwind.io'],
      subject: 'Sync',
      bodyHtml: '<p>Hey Elena</p>',
      modeFilter: 'cloud',
    },
    { tenant, rules, users, conditionals }
  );
  assert.deepEqual(internalRes.appliedRuleIds, ['rule-cloud-internal']);

  // 3. #nosig suppression keyword should prevent signature and strip #nosig from body
  const suppressedRes = await evaluateRules(
    {
      fromEmail: 'david.johnson@northwind.io',
      toEmails: ['external@partner.org'],
      subject: 'Quick note',
      bodyHtml: '<p>Please review #nosig</p>',
      modeFilter: 'cloud',
    },
    { tenant, rules, users, conditionals }
  );
  assert.equal(suppressedRes.appliedRuleIds.length, 0);
  assert.ok(!suppressedRes.finalHtml.includes('#nosig'));

  // 4. Reply placement under_latest_reply inserts signature BEFORE <blockquote>
  const replyRes = await evaluateRules(
    {
      fromEmail: 'david.johnson@northwind.io',
      toEmails: ['external@partner.org'],
      subject: 'Re: Deck',
      bodyHtml: '<p>Reply text</p><blockquote><p>Quoted old message</p></blockquote>',
      isReply: true,
      modeFilter: 'cloud',
    },
    { tenant, rules, users, conditionals }
  );
  const sigIdx = replyRes.finalHtml.indexOf('zedtwo-signature');
  const quoteIdx = replyRes.finalHtml.indexOf('<blockquote>');
  assert.ok(sigIdx > 0 && quoteIdx > sigIdx, 'Signature should appear before quoted reply');
});

test('htmlToPlainText and extractInlineDataUris produce clean output', () => {
  const plain = htmlToPlainText(
    '<p><b>David Johnson</b><br/><a href="mailto:d@northwind.io">d@northwind.io</a></p>'
  );
  assert.ok(plain.includes('David Johnson'));
  assert.ok(plain.includes('d@northwind.io'));

  const { htmlWithCids, attachments } = extractInlineDataUris(
    '<img src="data:image/png;base64,iVBORw0KGgo=" alt="Logo" />'
  );
  assert.equal(attachments.length, 1);
  assert.ok(htmlWithCids.includes('src="cid:'));
});

test('HTTP API supports survey ratings updating Insights, tracked link clicks, and Outlook manifest', async () => {
  const db = setupMemoryDb();
  const authCookie = mintTestAuthCookie(db);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 0. Protected endpoints reject unauthenticated calls while public endpoints remain reachable
    const unauthRes = await fetch(`${base}/api/tenants`);
    assert.equal(unauthRes.status, 401);

    // 1. Live CSAT rating via /survey/:id/rate (public) & Insights (authenticated)
    const beforeInsights = await fetch(`${base}/api/insights/survey-support-csat`, {
      headers: { Cookie: authCookie },
    }).then((r) => r.json());
    const rateRes = await fetch(
      `${base}/survey/survey-support-csat/rate?score=5&sender=marcus.chen@northwind.io&recipient=vip@client.com`
    );
    assert.equal(rateRes.status, 200);
    const rateHtml = await rateRes.text();
    assert.ok(rateHtml.includes('Thank you for your feedback!'));

    const afterInsights = await fetch(`${base}/api/insights/survey-support-csat`, {
      headers: { Cookie: authCookie },
    }).then((r) => r.json());
    assert.equal(afterInsights.summary.totalValid, beforeInsights.summary.totalValid + 1);

    // 2. Tracked link redirect increments clicks
    const linksBefore = await fetch(`${base}/api/links`, { headers: { Cookie: authCookie } }).then((r) =>
      r.json()
    );
    const firstLink = linksBefore.links[0];
    const clickRes = await fetch(`${base}/t/${firstLink.id}`, { redirect: 'manual' });
    assert.equal(clickRes.status, 302);
    const linksAfter = await fetch(`${base}/api/links`, { headers: { Cookie: authCookie } }).then((r) =>
      r.json()
    );
    const updatedLink = linksAfter.links.find((l: { id: string }) => l.id === firstLink.id);
    assert.equal(updatedLink.clicks, firstLink.clicks + 1);

    // 3. Outlook Add-in manifest XML, LaunchEvent auto-insert runtime, & compose-signature resolution
    const manifestRes = await fetch(`${base}/outlook-addin/manifest.xml`);
    assert.equal(manifestRes.status, 200);
    const xml = await manifestRes.text();
    assert.ok(xml.includes('<OfficeApp') && xml.includes('/outlook-addin/taskpane'));
    assert.ok(xml.includes('<Version>1.0.5.0</Version>') && xml.includes('MinVersion="1.5"'));
    assert.ok(xml.includes('<Set Name="Mailbox" MinVersion="1.1" />'));
    assert.ok(xml.includes('FormType="Read"') && xml.includes('MobileMessageReadCommandSurface'));
    assert.ok(xml.includes('xsi:type="LaunchEvent"') && xml.includes('OnNewMessageCompose'));
    assert.ok(xml.includes('OnMessageRecipientsChanged') && xml.includes('OnMessageFromChanged') && xml.includes('<Runtimes>'));
    assert.ok(xml.includes('<MobileFormFactor>') && xml.includes('/outlook-addin/autorun.js'));
    const mobileBlock = xml.split('<MobileFormFactor>')[1]?.split('</MobileFormFactor>')[0] || '';
    assert.ok(!mobileBlock.includes('<FunctionFile'), 'MobileFormFactor should match Microsoft mobile LaunchEvent schema without FunctionFile');

    const cmdHtmlRes = await fetch(`${base}/outlook-addin/commands.html`);
    assert.equal(cmdHtmlRes.status, 200);
    const cmdHtml = await cmdHtmlRes.text();
    assert.ok(cmdHtml.includes('appsforoffice.microsoft.com/lib/1/hosted/office.js'));
    assert.ok(cmdHtml.includes('/outlook-addin/autorun.js?_v='));

    const autorunJsRes = await fetch(`${base}/outlook-addin/autorun.js`);
    assert.equal(autorunJsRes.status, 200);
    const autorunJs = await autorunJsRes.text();
    assert.ok(autorunJs.includes("Office.actions.associate('onNewMessageComposeHandler'"));
    assert.ok(autorunJs.includes("Office.actions.associate('onFromChangedHandler'"));
    assert.ok(autorunJs.includes('disableNativeIfNeeded') && autorunJs.includes('appendBodyFallback'));
    assert.ok(autorunJs.includes('function onNewMessageComposeHandler(event)'));
    assert.ok(autorunJs.includes('/api/outlook-addin/compose-signature'));
    assert.ok(autorunJs.includes("'_t=' + Date.now()"));
    assert.ok(autorunJs.includes("reportDiag('signature_applied'"));
    assert.ok(autorunJs.includes('<!--zedtwo-sig-start-->'));

    const iconRes = await fetch(`${base}/outlook-addin/icon-80.png`);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('content-type'), 'image/png');
    const icon25Res = await fetch(`${base}/outlook-addin/icon-25.png`);
    assert.equal(icon25Res.status, 200);
    const icon48Res = await fetch(`${base}/outlook-addin/icon-48.png`);
    assert.equal(icon48Res.status, 200);

    const wellKnownRes = await fetch(`${base}/.well-known/microsoft-officeaddins-allowed.json`);
    assert.equal(wellKnownRes.status, 200);
    const wellKnownJson = await wellKnownRes.json();
    assert.ok(Array.isArray(wellKnownJson.allowed) && wellKnownJson.allowed[0].endsWith('/outlook-addin/autorun.js'));

    const composeSigRes = await fetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromEmail: 'david.johnson@northwind.io',
        toEmails: [],
        isReply: false,
        clientPlatform: 'iOS',
        clientVersion: '4.2401.0',
        manifestVersion: '1.0.5.0',
      }),
    });
    assert.equal(composeSigRes.status, 200);
    assert.ok((composeSigRes.headers.get('cache-control') || '').includes('no-store'));
    const composeSig = await composeSigRes.json();
    assert.equal(composeSig.insert, true);
    assert.equal(composeSig.disableNative, true);
    assert.ok(typeof composeSig.ruleEditedAt === 'string' && composeSig.ruleEditedAt.length > 0);
    assert.ok(composeSig.html.includes('<!--zedtwo-sig-start-->') && composeSig.html.includes('<!--zedtwo-sig-end-->'));
    assert.ok(composeSig.html.includes('zedtwo-signature') && composeSig.html.includes('David Johnson'));
    const tenantsAfterIos = await fetch(`${base}/api/tenants`, {
      headers: { Cookie: authCookie },
    }).then((r) => r.json());
    assert.equal(tenantsAfterIos.tenants[0].m365Provisioning.lastAddinPlatform, 'iOS');
    assert.equal(tenantsAfterIos.tenants[0].m365Provisioning.deployedVersion, '1.0.5.0');

    const telemetryRes = await fetch(`${base}/api/outlook-addin/telemetry`, {
      headers: { Cookie: authCookie },
    }).then((r) => r.json());
    assert.ok(telemetryRes.events.some((e: { stage: string }) => e.stage === 'commands_html_get'));
    assert.ok(telemetryRes.events.some((e: { stage: string; platform: string }) => e.stage === 'compose_signature' && e.platform === 'iOS'));

    const previewPaneRes = await fetch(`${base}/outlook-addin/taskpane?preview=1`);
    assert.equal(previewPaneRes.status, 200);
    const previewHtml = await previewPaneRes.text();
    assert.ok(!previewHtml.includes('appsforoffice.microsoft.com/lib/1/hosted/office.js'));
    assert.ok(previewHtml.includes('ZEDTWO SIGNATURES ADD-IN'));

    // 4. Mail send simulator
    const mailRes = await fetch(`${base}/api/mail/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        fromEmail: 'sofia.alvarez@northwind.io',
        toEmails: ['buyer@acme.com'],
        subject: 'Enterprise Quote',
        bodyHtml: '<p>Attached quote.</p>',
        deliverVia: 'simulator',
      }),
    });
    assert.equal(mailRes.status, 201);
    const mailJson = await mailRes.json();
    assert.ok(mailJson.message.appliedRuleIds.includes('rule-cloud-external'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Microsoft 365 OAuth 2.0 PKCE, callback, Graph user/group sync, and disconnect flow', async () => {
  const db = setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  const prevEnv = {
    MS_TENANT_ID: process.env.MS_TENANT_ID,
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
  };
  const originalFetch = globalThis.fetch;

  try {
    // Verify PKCE + Authorize URL + JWT helpers
    const challenge = await computePkceChallenge('test-verifier-string');
    assert.ok(challenge.length > 20 && !challenge.includes('='));
    const authUrl = buildMicrosoftAuthorizeUrl({
      msTenantId: '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8',
      clientId: '1e875eee-5cbd-4b0f-ab18-1b93fe18360d',
      redirectUri: `${base}/api/auth/microsoft/callback`,
      state: 'state-123',
      codeChallenge: challenge,
    });
    assert.ok(authUrl.includes('login.microsoftonline.com/858b64cd-46ed-4a4b-aff4-2376f5d7e7f8/oauth2/v2.0/authorize'));
    assert.ok(authUrl.includes('code_challenge_method=S256'));

    const fakeClaims = Buffer.from(JSON.stringify({ oid: 'oid-1', tid: '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8', preferred_username: 'owner@zedrex.com', name: 'Zed Owner' })).toString('base64url');
    const parsed = parseJwtPayload(`h.${fakeClaims}.s`);
    assert.equal(parsed?.preferred_username, 'owner@zedrex.com');

    // Configure test OAuth env
    process.env.MS_TENANT_ID = '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8';
    process.env.MS_CLIENT_ID = '1e875eee-5cbd-4b0f-ab18-1b93fe18360d';
    process.env.MS_CLIENT_SECRET = 'secret-test';

    // 1. Initial status
    const primaryTenantId = getPrimaryTenant(db).id;
    const initStatusRes = await originalFetch(`${base}/api/auth/microsoft/status`);
    assert.equal(initStatusRes.status, 200);
    const initStatus = await initStatusRes.json();
    assert.equal(initStatus.status.configured, true);
    assert.equal(initStatus.status.connected, false);

    // 2. Start OAuth login (mode=json) & verify state persisted once
    const loginRes = await originalFetch(`${base}/api/auth/microsoft/login?mode=json&tenantId=${encodeURIComponent(primaryTenantId)}`);
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.ok(loginData.state && loginData.authorizeUrl.includes(loginData.state));

    // Confirm saveOAuthState / single-use consumeOAuthState guard
    saveOAuthState(db, {
      state: 'one-shot-state',
      codeVerifier: 'v1',
      tenantId: primaryTenantId,
      redirectUri: `${base}/api/auth/microsoft/callback`,
      returnTo: '/?app=admin',
      createdAt: new Date().toISOString(),
    });
    assert.ok(consumeOAuthState(db, 'one-shot-state'));
    assert.equal(consumeOAuthState(db, 'one-shot-state'), null);

    // 3. Intercept Microsoft Token + Graph API calls for callback & sync
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.startsWith(base)) {
        return originalFetch(input, init);
      }
      if (targetUrl.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'ms-access-tok',
            refresh_token: 'ms-refresh-tok',
            expires_in: 3600,
            scope: 'openid profile email offline_access User.Read User.Read.All GroupMember.Read.All Mail.Send',
            id_token: `h.${fakeClaims}.s`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-owner', displayName: 'Zed Owner', mail: 'owner@zedrex.com', userPrincipalName: 'owner@zedrex.com' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: 'org-1', displayName: 'Zed Rex', verifiedDomains: [{ name: 'zedrex.com', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users/')) {
        return new Response('', { status: 404 });
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users?')) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: 'g-owner',
                displayName: 'Zed Owner',
                givenName: 'Zed',
                surname: 'Owner',
                mail: 'owner@zedrex.com',
                jobTitle: 'Founder',
                department: 'Executive',
                companyName: 'Zed Rex',
                accountEnabled: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/groups?')) {
        return new Response(
          JSON.stringify({ value: [{ id: 'grp-1', displayName: 'All Company', members: [{ id: 'g-owner' }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const cbRes = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=auth-code-xyz&state=${encodeURIComponent(loginData.state)}`,
      { redirect: 'manual' }
    );
    assert.equal(cbRes.status, 302);
    const sessionCookie = extractSessionCookieHeader(cbRes);
    const loc = cbRes.headers.get('location') || '';
    assert.ok(loc.includes('m365=connected'));
    assert.ok(loc.includes('m365_synced=1'));

    // Verify M365 SSO session is active using returned cookie
    const sessionRes = await originalFetch(`${base}/api/auth/session`, {
      headers: { Cookie: sessionCookie },
    }).then((r) => r.json());
    assert.equal(sessionRes.authenticated, true);
    assert.equal(sessionRes.user.email, 'owner@zedrex.com');

    // Verify D1/SQLite connection + synced Zed Rex domain + owner@zedrex.com user
    const conn = getOAuthConnection(db, primaryTenantId);
    assert.equal(conn?.accountEmail, 'owner@zedrex.com');
    assert.equal(getPrimaryTenant(db).primaryDomain, 'zedrex.com');
    const syncedOwner = listUsers(db).find((u) => u.email === 'owner@zedrex.com');
    assert.ok(syncedOwner && syncedOwner.groups.includes('All Company'));

    const postStatus = await originalFetch(`${base}/api/auth/microsoft/status`).then((r) => r.json());
    assert.equal(postStatus.status.connected, true);
    assert.equal(postStatus.status.canSendMail, true);
    assert.equal(postStatus.status.accountEmail, 'owner@zedrex.com');

    // 4. Disconnect clears stored connection
    const discRes = await originalFetch(`${base}/api/auth/microsoft/disconnect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ tenantId: primaryTenantId }),
    });
    assert.equal(discRes.status, 200);
    assert.equal(getOAuthConnection(db, primaryTenantId), null);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.MS_TENANT_ID = prevEnv.MS_TENANT_ID;
    process.env.MS_CLIENT_ID = prevEnv.MS_CLIENT_ID;
    process.env.MS_CLIENT_SECRET = prevEnv.MS_CLIENT_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Multi-tenant client onboarding auto-provisions tenant, rules, heartbeat verification, and PS1 script', async () => {
  setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  const prevEnv = {
    MS_TENANT_ID: process.env.MS_TENANT_ID,
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
  };
  const originalFetch = globalThis.fetch;

  try {
    process.env.MS_TENANT_ID = '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8';
    process.env.MS_CLIENT_ID = '1e875eee-5cbd-4b0f-ab18-1b93fe18360d';
    process.env.MS_CLIENT_SECRET = 'secret-test';

    // 1. Onboard uses multi-tenant /organizations authority
    const onboardStart = await originalFetch(`${base}/api/auth/microsoft/onboard?mode=json`).then((r) => r.json());
    assert.equal(onboardStart.authority, 'organizations');
    assert.ok(onboardStart.authorizeUrl.includes('login.microsoftonline.com/organizations/oauth2/v2.0/authorize'));

    const clientTid = '99999999-aaaa-bbbb-cccc-111111111111';
    const clientClaims = Buffer.from(
      JSON.stringify({ oid: 'client-oid', tid: clientTid, preferred_username: 'admin@newclient.example', name: 'Clara Admin' })
    ).toString('base64url');

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.startsWith(base)) return originalFetch(input, init);
      if (targetUrl.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'client-access',
            refresh_token: 'client-refresh',
            expires_in: 3600,
            scope: 'openid profile email offline_access User.Read User.Read.All GroupMember.Read.All Mail.Send',
            id_token: `h.${clientClaims}.s`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-clara', displayName: 'Clara Admin', mail: 'admin@newclient.example', userPrincipalName: 'admin@newclient.example' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: clientTid, displayName: 'New Client Corp', verifiedDomains: [{ name: 'newclient.example', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users/')) {
        return new Response('', { status: 404 });
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users?')) {
        return new Response(
          JSON.stringify({
            value: [{ id: 'g-clara', displayName: 'Clara Admin', mail: 'admin@newclient.example', jobTitle: 'IT Admin', department: 'IT', companyName: 'New Client Corp', accountEnabled: true }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/groups?')) {
        return new Response(JSON.stringify({ value: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const cbRes = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=code-new-client&state=${encodeURIComponent(onboardStart.state)}`,
      { redirect: 'manual' }
    );
    assert.equal(cbRes.status, 302);
    const sessionCookie = extractSessionCookieHeader(cbRes);
    const loc = cbRes.headers.get('location') || '';
    assert.ok(loc.includes('m365=connected'));
    assert.ok(loc.includes('m365_tenant_id=tenant-99999999'));
    assert.ok(loc.includes('m365_rules_created=2'));

    // 2. Compose-signature resolves new client starter rule and records live add-in heartbeat
    const composeRes = await originalFetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: 'admin@newclient.example', toEmails: [] }),
    });
    assert.equal(composeRes.status, 200);
    const composeJson = await composeRes.json();
    assert.equal(composeJson.insert, true);
    assert.ok(composeJson.ruleName.includes('New Client Corp'));

    // 3. Verify provisioning checklist reports all 5 checks passing
    const verifyRes = await originalFetch(`${base}/api/tenants/tenant-99999999/verify-provisioning`, {
      method: 'POST',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.ok, true);
    assert.equal(verifyJson.checks.every((c: { ok: boolean }) => c.ok), true);

    // 4. Downloadable PowerShell deploy script targets client's domain & live manifest URL
    const ps1Res = await originalFetch(`${base}/api/tenants/tenant-99999999/deploy-addin.ps1`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(ps1Res.status, 200);
    const ps1 = await ps1Res.text();
    assert.ok(ps1.includes('Connect-ExchangeOnline -Organization "newclient.example"'));
    assert.ok(ps1.includes('New-App -OrganizationApp -ProvidedTo Everyone'));
    assert.ok(ps1.includes(`${base}/outlook-addin/manifest.xml`));
  } finally {
    globalThis.fetch = originalFetch;
    process.env.MS_TENANT_ID = prevEnv.MS_TENANT_ID;
    process.env.MS_CLIENT_ID = prevEnv.MS_CLIENT_ID;
    process.env.MS_CLIENT_SECRET = prevEnv.MS_CLIENT_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('PUT /api/rules/:id immediately reflects updated signature HTML across rules, render, simulate, and compose-signature', async () => {
  const db = setupMemoryDb();
  const authCookie = mintTestAuthCookie(db);
  const { createApp } = await import('../server/index.ts');
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;
  let createdId = '';

  try {
    // 1. Create an outlook rule with highest priority so compose-signature picks it up cleanly
    const createRes = await fetch(`${base}/api/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        kind: 'outlook',
        name: 'Edit Persistence Verification Rule',
        published: true,
        priority: -1,
        senders: { include: [{ id: 's-all', type: 'all_senders', label: 'All senders', values: [] }], exceptions: [] },
        recipients: { include: [{ id: 'r-all', type: 'all_recipients', label: 'All recipients', values: [] }], exceptions: [] },
      }),
    });
    assert.equal(createRes.status, 201);
    const { rule: created } = await createRes.json();
    createdId = created.id;

    // 2. Save signature edits via PUT /api/rules/:id
    const updatedPrimary = '<p>Updated Signature Banner — {First name} &lt;{E-mail}&gt;</p>';
    const updatedSubsequent = '<p>Short Reply — {First name}</p>';
    const putRes = await fetch(`${base}/api/rules/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        ...created,
        design: {
          ...created.design,
          conversationMode: 'different_first_subsequent',
          primaryHtml: updatedPrimary,
          subsequentHtml: updatedSubsequent,
          headerHtml: '<div>Quarterly Header</div>',
        },
      }),
    });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.headers.get('cache-control'), 'no-store, max-age=0, must-revalidate');
    const { rule: saved } = await putRes.json();
    assert.equal(saved.design.primaryHtml, updatedPrimary);
    assert.equal(saved.design.subsequentHtml, updatedSubsequent);

    // 3. Partial design PUT preserves sibling design fields instead of wiping them
    const partialPutRes = await fetch(`${base}/api/rules/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        design: {
          primaryHtml: '<p>Updated V2 — {First name}</p>',
        },
      }),
    });
    assert.equal(partialPutRes.status, 200);
    const { rule: afterPartial } = await partialPutRes.json();
    assert.equal(afterPartial.design.primaryHtml, '<p>Updated V2 — {First name}</p>');
    assert.equal(afterPartial.design.subsequentHtml, updatedSubsequent);
    assert.equal(afterPartial.design.headerHtml, '<div>Quarterly Header</div>');

    // 4. GET /api/rules returns non-cached list with the updated design
    const listRes = await fetch(`${base}/api/rules`, { headers: { Cookie: authCookie } });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers.get('cache-control'), 'no-store, max-age=0, must-revalidate');
    const { rules } = await listRes.json();
    const fetchedRule = rules.find((r: { id: string }) => r.id === created.id);
    assert.ok(fetchedRule);
    assert.equal(fetchedRule.design.primaryHtml, '<p>Updated V2 — {First name}</p>');
    assert.equal(fetchedRule.design.headerHtml, '<div>Quarterly Header</div>');

    // 5. Render, Simulate & Outlook compose-signature reflect edits immediately
    const { users } = await fetch(`${base}/api/directory/users`, {
      headers: { Cookie: authCookie },
    }).then((r) => r.json());
    const testUser = (users.find((u: { preferredOutlookSignatureId?: string }) => !u.preferredOutlookSignatureId) ?? users[0]) as { email: string; firstName: string };
    assert.ok(testUser?.email);

    const renderRes = await fetch(`${base}/api/rules/${created.id}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({ userEmail: testUser.email }),
    });
    assert.equal(renderRes.status, 200);
    const rendered = await renderRes.json();
    assert.ok(rendered.html.includes(`Updated V2 — ${testUser.firstName}`));

    const simRes = await fetch(`${base}/api/rules/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        fromEmail: testUser.email,
        toEmails: ['ext@partner.org'],
        subject: 'Update',
        bodyHtml: '<p>Hello</p>',
        modeFilter: 'outlook',
      }),
    });
    assert.equal(simRes.status, 200);
    const simulated = await simRes.json();
    assert.ok(
      simulated.finalHtml.includes(`Updated V2 — ${testUser.firstName}`),
      `Expected simulated finalHtml for ${testUser.email} to include Updated V2; got ${JSON.stringify({
        appliedRuleIds: simulated.appliedRuleIds,
        matchedRules: simulated.matchedRules,
        finalHtml: simulated.finalHtml,
      })}`
    );

    const composeRes = await fetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: testUser.email, toEmails: ['ext@partner.org'], isReply: false }),
    });
    assert.equal(composeRes.status, 200);
    assert.ok((composeRes.headers.get('cache-control') || '').includes('no-store'));
    const composed = await composeRes.json();
    assert.equal(composed.insert, true);
    assert.ok(typeof composed.ruleEditedAt === 'string' && composed.ruleEditedAt.length > 0);
    assert.ok(composed.html.includes(`Updated V2 — ${testUser.firstName}`));
    assert.ok(composed.html.includes('Quarterly Header'));

    const composeReplyRes = await fetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: testUser.email, toEmails: ['ext@partner.org'], isReply: true }),
    });
    assert.equal(composeReplyRes.status, 200);
    const composedReply = await composeReplyRes.json();
    assert.equal(composedReply.insert, true);
    assert.ok(composedReply.html.includes(`Short Reply — ${testUser.firstName}`));
  } finally {
    if (createdId) {
      await fetch(`${base}/api/rules/${createdId}`, {
        method: 'DELETE',
        headers: { Cookie: authCookie },
      }).catch(() => {});
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Multi-subdomain routing, separate-window policy, M365 SSO auth gating, and cross-subdomain SSO ticket handoff', async () => {
  // 1. Subdomain detection & origin map across localhost and *.workers.dev
  assert.equal(resolveAppFromHost('zedtwo-admin.maldives.workers.dev'), 'admin');
  assert.equal(resolveAppFromHost('zedtwo-signatures.maldives.workers.dev'), 'signatures');
  assert.equal(resolveAppFromHost('admin.localhost'), 'admin');
  assert.equal(resolveAppFromHost('signatures.localhost'), 'signatures');
  assert.equal(shouldOpenInSeparateWindow('admin', 'signatures'), true);
  assert.equal(shouldOpenInSeparateWindow('signatures', 'admin'), true);
  assert.equal(shouldOpenInSeparateWindow('admin', 'admin'), false);

  const workerMap = resolveAppOriginMap({
    currentOrigin: 'https://zedtwo-admin.maldives.workers.dev',
  });
  assert.equal(workerMap.admin, 'https://zedtwo-admin.maldives.workers.dev');
  assert.equal(workerMap.signatures, 'https://zedtwo-signatures.maldives.workers.dev');
  assert.equal(workerMap.authBroker, 'https://zedtwo-email-signatures.maldives.workers.dev');
  assert.equal(
    isAllowedReturnOrigin('https://zedtwo-signatures.maldives.workers.dev', workerMap, workerMap.admin),
    true
  );
  assert.equal(
    isAllowedReturnOrigin('https://evil.attacker.example', workerMap, workerMap.admin),
    false
  );

  const localMap = resolveAppOriginMap({ currentOrigin: 'http://admin.localhost:5173' });
  assert.equal(localMap.admin, 'http://admin.localhost:5173');
  assert.equal(localMap.signatures, 'http://signatures.localhost:5173');
  assert.equal(
    resolveAppTargetUrl('signatures', workerMap, workerMap.admin),
    'https://zedtwo-signatures.maldives.workers.dev/'
  );

  // 2. SSO session gating, /api/auth/sso/open -> /api/auth/sso/complete single-use handoff, and logout
  const db = setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const anonSess = await fetch(`${base}/api/auth/session`).then((r) => r.json());
    assert.equal(anonSess.authenticated, false);
    assert.equal((await fetch(`${base}/api/rules`)).status, 401);

    const adminCookie = mintTestAuthCookie(db);
    const openRes = await fetch(`${base}/api/auth/sso/open?targetApp=signatures`, {
      headers: { Cookie: adminCookie },
      redirect: 'manual',
    });
    assert.equal(openRes.status, 302);
    const handoffLoc = openRes.headers.get('location') || '';
    assert.ok(handoffLoc.includes('/api/auth/sso/complete?sso_ticket='));

    const completeRes = await fetch(handoffLoc, { redirect: 'manual' });
    assert.equal(completeRes.status, 302);
    const sigCookie = extractSessionCookieHeader(completeRes);
    assert.equal((await fetch(`${base}/api/rules`, { headers: { Cookie: sigCookie } })).status, 200);

    // Reusing single-use sso_ticket fails
    const replayRes = await fetch(handoffLoc, { redirect: 'manual' });
    assert.ok((replayRes.headers.get('location') || '').includes('sso_error=invalid_ticket'));

    // Logout revokes session everywhere
    await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: sigCookie } });
    assert.equal((await fetch(`${base}/api/rules`, { headers: { Cookie: sigCookie } })).status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Subscription plans, self-serve signup checkout, license limit blocking, and seat upgrade enforcement', async () => {
  const db = setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  const prevEnv = {
    MS_TENANT_ID: process.env.MS_TENANT_ID,
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
  };
  const originalFetch = globalThis.fetch;

  try {
    process.env.MS_TENANT_ID = '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8';
    process.env.MS_CLIENT_ID = '1e875eee-5cbd-4b0f-ab18-1b93fe18360d';
    process.env.MS_CLIENT_SECRET = 'secret-test';

    // 1. Public plans list available before authentication
    const publicPlans = await originalFetch(`${base}/api/billing/plans`).then((r) => r.json());
    assert.ok(publicPlans.plans.some((p: { id: string }) => p.id === 'plan-starter'));

    // 2. Unauthenticated user submits signup-intent for 1-seat Starter subscription
    const signupRes = await originalFetch(`${base}/api/billing/signup-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationName: 'Beta Wave Ltd',
        billingEmail: 'founder@betawave.example',
        planId: 'plan-starter',
        billingCycle: 'monthly',
        seats: 1,
        startAsTrial: false,
        paymentMethodLabel: 'Visa •••• 9999',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupJson = await signupRes.json();
    assert.equal(signupJson.pricing.totalAmountMvr, 25);
    assert.equal(signupJson.pricing.currency, 'MVR');

    // 3. Complete M365 onboard link with signupIntentId -> provisions tenant, activates subscription, and records order
    const onboardUrl = new URL(signupJson.m365OnboardUrl);
    onboardUrl.searchParams.set('mode', 'json');
    const startAuth = await originalFetch(`${base}${onboardUrl.pathname}${onboardUrl.search}`).then((r) =>
      r.json()
    );
    const betaTid = 'bbbbbbbb-1111-2222-3333-444444444444';
    const betaClaims = Buffer.from(
      JSON.stringify({ oid: 'beta-oid', tid: betaTid, preferred_username: 'founder@betawave.example', name: 'Beta Founder' })
    ).toString('base64url');

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.startsWith(base)) return originalFetch(input, init);
      if (targetUrl.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'beta-access',
            refresh_token: 'beta-refresh',
            expires_in: 3600,
            scope: 'openid profile email offline_access User.Read User.Read.All',
            id_token: `h.${betaClaims}.s`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-beta', displayName: 'Beta Founder', mail: 'founder@betawave.example', userPrincipalName: 'founder@betawave.example' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: betaTid, displayName: 'Beta Wave Ltd', verifiedDomains: [{ name: 'betawave.example', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users/')) {
        return new Response('', { status: 404 });
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users?')) {
        return new Response(
          JSON.stringify({
            value: [{ id: 'g-beta', displayName: 'Beta Founder', mail: 'founder@betawave.example', accountEnabled: true }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/groups?')) {
        return new Response(JSON.stringify({ value: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const cbRes = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=beta-code&state=${encodeURIComponent(startAuth.state)}`,
      { redirect: 'manual' }
    );
    assert.equal(cbRes.status, 302);
    const betaCookie = extractSessionCookieHeader(cbRes);

    // Overview verifies active 1-seat subscription, paid invoice, AND strict tenant isolation
    const overview = await originalFetch(`${base}/api/billing/overview?tenantId=tenant-bbbbbbbb`, {
      headers: { Cookie: betaCookie },
    }).then((r) => r.json());
    assert.equal(overview.tenant.licensesTotal, 1);
    assert.equal(overview.tenant.plan, 'Starter');
    assert.equal(overview.orders.length, 1);
    assert.equal(overview.orders[0].totalAmountMvr, 25);
    assert.equal(overview.orders[0].currency, 'MVR');

    const betaDirectory = await originalFetch(`${base}/api/directory/users`, {
      headers: { Cookie: betaCookie },
    }).then((r) => r.json());
    assert.equal(betaDirectory.users.length, 1);
    assert.equal(betaDirectory.users[0].email, 'founder@betawave.example');
    assert.equal(
      (await originalFetch(`${base}/api/tenants/tenant-northwind/verify-provisioning`, {
        method: 'POST',
        headers: { Cookie: betaCookie },
      })).status,
      403
    );

    // 4. Create custom subscription plan
    const customPlanRes = await originalFetch(`${base}/api/billing/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: betaCookie },
      body: JSON.stringify({
        name: 'Custom Studio 20',
        pricePerSeatMonthly: 35.0,
        annualDiscountPercent: 10,
        minSeats: 5,
        maxSeats: 200,
      }),
    });
    assert.equal(customPlanRes.status, 201);
    const { plan: customPlan } = await customPlanRes.json();

    // 5. Enforce license limit (1 isolated founder user == 1 seat => adding 2nd blocked with 403!)
    const overAddRes = await originalFetch(`${base}/api/directory/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: betaCookie },
      body: JSON.stringify({
        tenantId: 'tenant-bbbbbbbb',
        firstName: 'Over',
        lastName: 'Limit',
        email: 'over@betawave.example',
      }),
    });
    assert.equal(overAddRes.status, 403);
    const overErr = await overAddRes.json();
    assert.equal(overErr.code, 'LICENSE_LIMIT_EXCEEDED');

    // Existing signatures continue functioning cleanly even at full/over limit (A3)
    const composeWhileFull = await originalFetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: 'founder@betawave.example', toEmails: ['ext@partner.org'] }),
    }).then((r) => r.json());
    assert.equal(composeWhileFull.insert, true);

    // 6. Upgrade seats via checkout -> unlocks adding 2nd user!
    const upgradeRes = await originalFetch(`${base}/api/billing/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: betaCookie },
      body: JSON.stringify({
        tenantId: 'tenant-bbbbbbbb',
        planId: customPlan.id,
        billingCycle: 'monthly',
        seats: 20,
      }),
    });
    assert.equal(upgradeRes.status, 201);
    const addAfterUpgrade = await originalFetch(`${base}/api/directory/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: betaCookie },
      body: JSON.stringify({
        tenantId: 'tenant-bbbbbbbb',
        firstName: 'Second',
        lastName: 'User',
        email: 'second@betawave.example',
      }),
    });
    assert.equal(addAfterUpgrade.status, 201);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.MS_TENANT_ID = prevEnv.MS_TENANT_ID;
    process.env.MS_CLIENT_ID = prevEnv.MS_CLIENT_ID;
    process.env.MS_CLIENT_SECRET = prevEnv.MS_CLIENT_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Rejects unregistered external M365 SSO logins without overwriting tenant, and excludes Entra B2B #EXT# Guests', async () => {
  const db = setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  const prevEnv = {
    MS_TENANT_ID: process.env.MS_TENANT_ID,
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
  };
  const originalFetch = globalThis.fetch;

  try {
    process.env.MS_TENANT_ID = '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8';
    process.env.MS_CLIENT_ID = '1e875eee-5cbd-4b0f-ab18-1b93fe18360d';
    process.env.MS_CLIENT_SECRET = 'secret-test';

    // Pre-register owner@zedrex.com on tenant-northwind
    const primary = getPrimaryTenant(db);
    primary.primaryDomain = 'zedrex.com';
    primary.msTenantId = '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8';
    const { saveTenant, saveUser } = await import('../server/db.ts');
    saveTenant(db, primary);
    saveUser(db, {
      id: 'usr-zed-1',
      tenantId: primary.id,
      firstName: 'Zed',
      lastName: 'Owner',
      displayName: 'Zed Owner',
      initials: 'ZO',
      email: 'owner@zedrex.com',
      title: 'CEO',
      department: 'Executive',
      company: 'Zed Rex',
      office: '',
      phone: '',
      mobile: '',
      homePhone: '',
      fax: '',
      pager: '',
      street: '',
      city: '',
      state: '',
      postalCode: '',
      country: '',
      postOfficeBox: '',
      webPage: 'zedrex.com',
      notes: '',
      photoUrl: '',
      groups: ['All Company'],
      customAttributes: {},
      codeTwoAttributes: {},
    });

    // 1. Unregistered external user ahmed.ziyau@statepharma.mv clicks SSO Login (sso=1, NOT signup)
    const loginStart = await originalFetch(
      `${base}/api/auth/microsoft/login?sso=1&authority=organizations&mode=json`
    ).then((r) => r.json());

    const extTid = '2c85ac3e-8f39-4971-beba-38bf7fefc87f';
    const extClaims = Buffer.from(
      JSON.stringify({ oid: 'ext-oid', tid: extTid, preferred_username: 'ahmed.ziyau@statepharma.mv', name: 'External User' })
    ).toString('base64url');

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.startsWith(base)) return originalFetch(input, init);
      if (targetUrl.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'ext-access',
            refresh_token: 'ext-refresh',
            expires_in: 3600,
            scope: 'openid profile email User.Read User.Read.All',
            id_token: `h.${extClaims}.s`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-ext', displayName: 'External User', mail: 'ahmed.ziyau@statepharma.mv', userPrincipalName: 'ahmed.ziyau@statepharma.mv' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: extTid, displayName: 'State Pharma', verifiedDomains: [{ name: 'statepharma.mv', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const rejectedCb = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=ext-code&state=${encodeURIComponent(loginStart.state)}`,
      { redirect: 'manual' }
    );
    assert.equal(rejectedCb.status, 302);
    assert.equal(rejectedCb.headers.get('set-cookie'), null, 'Must NOT issue session cookie to unregistered tenant');
    const loc = rejectedCb.headers.get('location') || '';
    const locUrl = new URL(loc, 'http://localhost');
    assert.equal(locUrl.searchParams.get('m365'), 'error');
    assert.ok((locUrl.searchParams.get('m365_message') || '').includes('No ZedTwo subscription found'));

    // Verify zedrex.com tenant, OAuth connection, admins, and directory remain untouched
    assert.equal(getPrimaryTenant(db).primaryDomain, 'zedrex.com');
    assert.equal(getOAuthConnection(db, primary.id), null);
    assert.equal(listUsers(db).some((u) => u.email.includes('statepharma.mv')), false);

    // 2. Legitimate Zed Rex Graph sync filters out B2B #EXT# / Guest users cleanly
    const zedClaims = Buffer.from(
      JSON.stringify({ oid: 'zed-oid', tid: '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8', preferred_username: 'owner@zedrex.com', name: 'Zed Owner' })
    ).toString('base64url');
    const zedLogin = await originalFetch(
      `${base}/api/auth/microsoft/login?mode=json&tenantId=${encodeURIComponent(primary.id)}`
    ).then((r) => r.json());

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (targetUrl.startsWith(base)) return originalFetch(input, init);
      if (targetUrl.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'zed-access',
            refresh_token: 'zed-refresh',
            expires_in: 3600,
            scope: 'openid profile email offline_access User.Read User.Read.All GroupMember.Read.All',
            id_token: `h.${zedClaims}.s`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-zed', displayName: 'Zed Owner', mail: 'owner@zedrex.com', userPrincipalName: 'owner@zedrex.com' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: '858b64cd-46ed-4a4b-aff4-2376f5d7e7f8', displayName: 'Zed Rex', verifiedDomains: [{ name: 'zedrex.com', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users/')) {
        return new Response('', { status: 404 });
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/users?')) {
        return new Response(
          JSON.stringify({
            value: [
              { id: 'u1', userType: 'Member', displayName: 'Zed Owner', mail: 'owner@zedrex.com', userPrincipalName: 'owner@zedrex.com', accountEnabled: true },
              { id: 'g1', userType: 'Guest', displayName: 'External Partner', mail: 'partner@gmail.com', userPrincipalName: 'partner_gmail.com#EXT#@zedrex.onmicrosoft.com', accountEnabled: true },
              { id: 'g2', displayName: 'EXT Without UserType', mail: 'contact@health.gov.mv', userPrincipalName: 'contact#EXT#@zedrex.onmicrosoft.com', accountEnabled: true },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (targetUrl.startsWith('https://graph.microsoft.com/v1.0/groups?')) {
        return new Response(JSON.stringify({ value: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const validCb = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=zed-code&state=${encodeURIComponent(zedLogin.state)}`,
      { redirect: 'manual' }
    );
    const zedCookie = extractSessionCookieHeader(validCb);
    const dirRes = await originalFetch(`${base}/api/directory/users`, {
      headers: { Cookie: zedCookie },
    }).then((r) => r.json());

    // Scoped directory must contain owner@zedrex.com ONLY — zero northwind.io seed users & zero B2B Guests!
    assert.deepEqual(
      dirRes.users.map((u: { email: string }) => u.email),
      ['owner@zedrex.com']
    );
  } finally {
    globalThis.fetch = originalFetch;
    process.env.MS_TENANT_ID = prevEnv.MS_TENANT_ID;
    process.env.MS_CLIENT_ID = prevEnv.MS_CLIENT_ID;
    process.env.MS_CLIENT_SECRET = prevEnv.MS_CLIENT_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

function extractSuperadminCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/zedtwo_superadmin_session=([^;]+)/);
  assert.ok(match, `Expected zedtwo_superadmin_session cookie in Set-Cookie header, got "${raw}"`);
  return `zedtwo_superadmin_session=${match[1]}`;
}

test('Super Admin panel: default admin/password login, isolation, plans, billing, platform settings & tenant blocking enforcement', async () => {
  const db = setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const prevEnv = {
    MS_TENANT_ID: process.env.MS_TENANT_ID,
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
  };
  process.env.MS_TENANT_ID = 'organizations';
  process.env.MS_CLIENT_ID = 'client-id';
  process.env.MS_CLIENT_SECRET = 'client-secret';
  const originalFetch = globalThis.fetch;

  try {
    // 1. Unauthenticated access to Super Admin endpoints must return 401
    const unauthOverview = await fetch(`${base}/api/superadmin/overview`);
    assert.equal(unauthOverview.status, 401);

    // 2. Tenant SSO cookie must be rejected on /api/superadmin/* (strict privilege isolation)
    const tenantCookie = mintTestAuthCookie(db);
    const tenantTrySa = await fetch(`${base}/api/superadmin/overview`, {
      headers: { Cookie: tenantCookie },
    });
    assert.equal(tenantTrySa.status, 401);

    // 3. Invalid password rejected; default admin / "password" succeeds with PBKDF2 verification
    const badLogin = await fetch(`${base}/api/superadmin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await fetch(`${base}/api/superadmin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'password' }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as {
      authenticated: boolean;
      admin: { username: string; role: string };
    };
    assert.equal(loginJson.authenticated, true);
    assert.equal(loginJson.admin.username, 'admin');
    const saCookie = extractSuperadminCookieHeader(loginRes);

    // 4. Create custom subscription model via Super Admin and verify public billing catalog reflects it
    const createPlanRes = await fetch(`${base}/api/superadmin/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({
        name: 'Enterprise Sovereign',
        tagline: 'Dedicated control tier',
        pricePerSeatMonthly: 75,
        annualDiscountPercent: 25,
        minSeats: 10,
        maxSeats: 2500,
        trialDays: 30,
        isPublic: true,
        features: ['Dedicated SLA', 'Multi-Region Routing'],
      }),
    });
    assert.equal(createPlanRes.status, 201);
    const createdPlan = ((await createPlanRes.json()) as { plan: { id: string; name: string } }).plan;
    assert.equal(createdPlan.name, 'Enterprise Sovereign');

    // 5. Charge primary tenant billing order in MVR & update order status
    const primary = getPrimaryTenant(db);
    const chargeRes = await fetch(`${base}/api/superadmin/tenants/${primary.id}/billing/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({
        planId: createdPlan.id,
        billingCycle: 'monthly',
        seats: 20,
        paymentMethod: 'Wire Transfer #INV-900',
        paymentStatus: 'paid',
      }),
    });
    assert.equal(chargeRes.status, 201);
    const chargeJson = (await chargeRes.json()) as {
      tenant: { licensesTotal: number; plan: string };
      order: { id: string; status: string; totalAmountMvr: number; currency: string };
    };
    assert.equal(chargeJson.tenant.licensesTotal, 20);
    assert.equal(chargeJson.tenant.plan, 'Enterprise Sovereign');
    assert.equal(chargeJson.order.status, 'paid');
    assert.equal(chargeJson.order.currency, 'MVR');
    assert.equal(chargeJson.order.totalAmountMvr, 1500);

    const overviewMvrRes = await fetch(`${base}/api/superadmin/overview`, {
      headers: { Cookie: saCookie },
    });
    const overviewMvr = (await overviewMvrRes.json()) as {
      kpis: { paidRevenueMvr: number };
      settings: { billingCurrency: string };
    };
    assert.equal(overviewMvr.settings.billingCurrency, 'MVR');
    assert.equal(overviewMvr.kpis.paidRevenueMvr, 1500);

    const patchOrderRes = await fetch(`${base}/api/superadmin/orders/${chargeJson.order.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ status: 'refunded' }),
    });
    assert.equal(patchOrderRes.status, 200);
    assert.equal(((await patchOrderRes.json()) as { order: { status: string } }).order.status, 'refunded');

    // 6. Global platform configuration enforces self-serve signup pause
    const pauseSignupRes = await fetch(`${base}/api/superadmin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ allowSelfServeSignup: false }),
    });
    assert.equal(pauseSignupRes.status, 200);

    const signupBlockedRes = await fetch(`${base}/api/billing/signup-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: createdPlan.id, seats: 10 }),
    });
    assert.equal(signupBlockedRes.status, 403);

    await fetch(`${base}/api/superadmin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ allowSelfServeSignup: true }),
    });

    // 7. Block tenant -> blocks tenant API, mail send, M365 SSO callback, & Outlook Add-in insertion
    const blockRes = await fetch(`${base}/api/superadmin/tenants/${primary.id}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ reason: 'Overdue invoice hold' }),
    });
    assert.equal(blockRes.status, 200);

    const blockedRulesRes = await fetch(`${base}/api/rules`, {
      headers: { Cookie: tenantCookie },
    });
    assert.equal(blockedRulesRes.status, 403);
    assert.equal(((await blockedRulesRes.json()) as { code: string }).code, 'TENANT_BLOCKED');

    const blockedSessionRes = await fetch(`${base}/api/auth/session`, {
      headers: { Cookie: tenantCookie },
    });
    assert.equal(blockedSessionRes.status, 200);
    const blockedSessionJson = (await blockedSessionRes.json()) as {
      tenantBlocked: boolean;
      blockedReason: string;
    };
    assert.equal(blockedSessionJson.tenantBlocked, true);
    assert.match(blockedSessionJson.blockedReason, /Overdue invoice hold/);

    const blockedAddinRes = await fetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: 'elena.rostova@northwind.io', toEmails: ['a@b.com'] }),
    });
    const blockedAddinJson = (await blockedAddinRes.json()) as { insert: boolean; reason?: string };
    assert.equal(blockedAddinJson.insert, false);
    assert.match(blockedAddinJson.reason || '', /Overdue invoice hold|suspended/i);

    // M365 SSO login against blocked tenant rejects callback
    const ssoLogin = await originalFetch(
      `${base}/api/auth/microsoft/login?sso=1&authority=organizations&mode=json`
    ).then((r) => r.json());
    const claims = Buffer.from(
      JSON.stringify({ oid: 'elena-oid', tid: 'blocked-tid', preferred_username: 'elena.rostova@northwind.io', name: 'Elena' })
    ).toString('base64url');
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (u.startsWith(base)) return originalFetch(input, init);
      if (u.includes('/oauth2/v2.0/token')) {
        return new Response(
          JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600, scope: 'openid profile email', id_token: `h.${claims}.s` }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.startsWith('https://graph.microsoft.com/v1.0/me')) {
        return new Response(
          JSON.stringify({ id: 'g-1', displayName: 'Elena', mail: 'elena.rostova@northwind.io', userPrincipalName: 'elena.rostova@northwind.io' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.startsWith('https://graph.microsoft.com/v1.0/organization')) {
        return new Response(
          JSON.stringify({ value: [{ id: 'blocked-tid', displayName: 'Northwind', verifiedDomains: [{ name: 'northwind.io', isDefault: true }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const blockedCb = await originalFetch(
      `${base}/api/auth/microsoft/callback?code=c1&state=${encodeURIComponent(ssoLogin.state)}`,
      { redirect: 'manual' }
    );
    assert.equal(blockedCb.status, 302);
    assert.match(blockedCb.headers.get('location') || '', /m365=error.*suspended/i);

    // 8. Re-enable tenant -> tenant API, session & add-in recover cleanly
    const enableRes = await originalFetch(`${base}/api/superadmin/tenants/${primary.id}/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({}),
    });
    assert.equal(enableRes.status, 200);

    const restoredRulesRes = await originalFetch(`${base}/api/rules`, {
      headers: { Cookie: tenantCookie },
    });
    assert.equal(restoredRulesRes.status, 200);

    const restoredAddinRes = await originalFetch(`${base}/api/outlook-addin/compose-signature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromEmail: 'elena.rostova@northwind.io', toEmails: ['a@b.com'] }),
    });
    const restoredAddinJson = (await restoredAddinRes.json()) as { insert: boolean };
    assert.equal(restoredAddinJson.insert, true);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.MS_TENANT_ID = prevEnv.MS_TENANT_ID;
    process.env.MS_CLIENT_ID = prevEnv.MS_CLIENT_ID;
    process.env.MS_CLIENT_SECRET = prevEnv.MS_CLIENT_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
