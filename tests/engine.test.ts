import assert from 'node:assert/strict';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  getPrimaryTenant,
  listConditionalPlaceholders,
  listRules,
  listUsers,
  resetDbForTesting,
} from '../server/db.ts';
import { htmlToPlainText } from '../server/engine/htmlToPlainText.ts';
import { resolvePlaceholders } from '../server/engine/placeholderEngine.ts';
import { evaluateRules } from '../server/engine/ruleEngine.ts';
import { createApp } from '../server/index.ts';
import { extractInlineDataUris } from '../server/services/mailer.ts';

function setupMemoryDb() {
  const db = new DatabaseSync(':memory:');
  resetDbForTesting(db);
  return db;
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
  setupMemoryDb();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Live CSAT rating via /survey/:id/rate
    const beforeInsights = await fetch(`${base}/api/insights/survey-support-csat`).then((r) =>
      r.json()
    );
    const rateRes = await fetch(
      `${base}/survey/survey-support-csat/rate?score=5&sender=marcus.chen@northwind.io&recipient=vip@client.com`
    );
    assert.equal(rateRes.status, 200);
    const rateHtml = await rateRes.text();
    assert.ok(rateHtml.includes('Thank you for your feedback!'));

    const afterInsights = await fetch(`${base}/api/insights/survey-support-csat`).then((r) =>
      r.json()
    );
    assert.equal(afterInsights.summary.totalValid, beforeInsights.summary.totalValid + 1);

    // 2. Tracked link redirect increments clicks
    const linksBefore = await fetch(`${base}/api/links`).then((r) => r.json());
    const firstLink = linksBefore.links[0];
    const clickRes = await fetch(`${base}/t/${firstLink.id}`, { redirect: 'manual' });
    assert.equal(clickRes.status, 302);
    const linksAfter = await fetch(`${base}/api/links`).then((r) => r.json());
    const updatedLink = linksAfter.links.find((l: { id: string }) => l.id === firstLink.id);
    assert.equal(updatedLink.clicks, firstLink.clicks + 1);

    // 3. Outlook Add-in manifest XML & preview taskpane
    const manifestRes = await fetch(`${base}/outlook-addin/manifest.xml`);
    assert.equal(manifestRes.status, 200);
    const xml = await manifestRes.text();
    assert.ok(xml.includes('<OfficeApp') && xml.includes('/outlook-addin/taskpane'));

    const previewPaneRes = await fetch(`${base}/outlook-addin/taskpane?preview=1`);
    assert.equal(previewPaneRes.status, 200);
    const previewHtml = await previewPaneRes.text();
    assert.ok(!previewHtml.includes('appsforoffice.microsoft.com/lib/1/hosted/office.js'));
    assert.ok(previewHtml.includes('ZEDTWO SIGNATURES ADD-IN'));

    // 4. Mail send simulator
    const mailRes = await fetch(`${base}/api/mail/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
