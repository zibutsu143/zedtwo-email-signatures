import type {
  ConditionItem,
  ConditionalPlaceholder,
  DirectoryUser,
  KeywordCondition,
  SchedulerConfig,
  SignatureRule,
  Tenant,
} from '../../src/types/models.ts';
import { htmlToPlainText } from './htmlToPlainText.ts';
import { getUserFieldValue, resolvePlaceholders } from './placeholderEngine.ts';

export interface EvaluationInput {
  fromEmail: string;
  toEmails: string[];
  subject: string;
  bodyHtml: string;
  bodyPlain?: string;
  isReply?: boolean;
  sendAt?: Date;
  modeFilter?: 'cloud' | 'outlook' | 'autoresponder' | 'all';
  baseUrl?: string;
}

export interface RuleMatchDetail {
  ruleId: string;
  ruleName: string;
  kind: SignatureRule['kind'];
  matched: boolean;
  reasons: string[];
}

export interface EvaluationOutput {
  matchedRules: RuleMatchDetail[];
  appliedRuleIds: string[];
  appliedRuleNames: string[];
  finalHtml: string;
  finalPlain: string;
  cleanedSubject: string;
  cleanedBodyHtml: string;
  autoReplies: {
    ruleId: string;
    ruleName: string;
    from: string;
    to: string;
    subject: string;
    html: string;
    rateLimited: boolean;
  }[];
  senderUsed: DirectoryUser | null;
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

function keywordToRegex(phrase: string): RegExp {
  const trimmed = phrase.trim();
  const escaped = trimmed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
  // Case-insensitive substring match unless anchors implied; if wildcard present, match across text
  return new RegExp(escaped, 'gi');
}

function matchesAddressPattern(email: string, patterns: string[]): boolean {
  const clean = email.trim().toLowerCase();
  return patterns.some((p) => {
    const trimmed = p.trim().toLowerCase();
    if (!trimmed) return false;
    if (trimmed.includes('*')) {
      return wildcardToRegex(trimmed).test(clean);
    }
    return clean === trimmed;
  });
}

function matchesSenderCondition(
  cond: ConditionItem,
  senderEmail: string,
  senderUser: DirectoryUser | null
): boolean {
  switch (cond.type) {
    case 'all_senders':
      return true;
    case 'selected_senders':
    case 'email_addresses':
      return matchesAddressPattern(senderEmail, cond.values);
    case 'group_members':
      if (!senderUser) return false;
      return cond.values.some((g) =>
        senderUser.groups.some((ug) => ug.toLowerCase() === g.trim().toLowerCase())
      );
    case 'entra_filter': {
      if (!senderUser || !cond.filterField) return false;
      const actual = getUserFieldValue(senderUser, cond.filterField).trim().toLowerCase();
      const target = (cond.filterValue ?? '').trim().toLowerCase();
      switch (cond.filterOperator) {
        case 'equals':
          return actual === target;
        case 'not_equals':
          return actual !== target;
        case 'contains':
          return actual.includes(target);
        case 'starts_with':
          return actual.startsWith(target);
        default:
          return false;
      }
    }
    default:
      return false;
  }
}

function isInternalAddress(
  email: string,
  tenantDomain: string,
  users: DirectoryUser[]
): boolean {
  const low = email.trim().toLowerCase();
  const domainPart = low.split('@')[1] ?? '';
  if (tenantDomain && domainPart === tenantDomain.toLowerCase()) return true;
  return users.some((u) => u.email.toLowerCase() === low);
}

function matchesRecipientCondition(
  cond: ConditionItem,
  toEmails: string[],
  tenantDomain: string,
  users: DirectoryUser[]
): boolean {
  if (toEmails.length === 0) return cond.type === 'all_recipients';
  switch (cond.type) {
    case 'all_recipients':
      return true;
    case 'internal_recipients':
      return toEmails.some((e) => isInternalAddress(e, tenantDomain, users));
    case 'external_recipients':
      return toEmails.some((e) => !isInternalAddress(e, tenantDomain, users));
    case 'email_addresses':
      return toEmails.some((e) => matchesAddressPattern(e, cond.values));
    case 'group_members':
      return toEmails.some((e) => {
        const u = users.find((du) => du.email.toLowerCase() === e.trim().toLowerCase());
        if (!u) return false;
        return cond.values.some((g) =>
          u.groups.some((ug) => ug.toLowerCase() === g.trim().toLowerCase())
        );
      });
    default:
      return false;
  }
}

function matchesKeywordList(
  keywords: KeywordCondition[],
  subject: string,
  bodyPlain: string
): { matched: boolean; matchedConditions: KeywordCondition[] } {
  const matchedConditions: KeywordCondition[] = [];
  for (const kw of keywords) {
    if (!kw.phrase.trim()) continue;
    const re = keywordToRegex(kw.phrase);
    const haystack =
      kw.searchIn === 'subject'
        ? subject
        : kw.searchIn === 'body'
        ? bodyPlain
        : `${subject}\n${bodyPlain}`;
    if (re.test(haystack)) {
      matchedConditions.push(kw);
    }
  }
  return { matched: matchedConditions.length > 0, matchedConditions };
}

function matchesScheduler(scheduler: SchedulerConfig, sendAt: Date): boolean {
  if (!scheduler.enabled) return true;
  const isoDay = sendAt.toISOString().slice(0, 10);
  if (scheduler.startDate && isoDay < scheduler.startDate) return false;
  if (scheduler.endDate && isoDay > scheduler.endDate) return false;
  if (scheduler.daysOfWeek.length > 0 && !scheduler.daysOfWeek.includes(sendAt.getDay())) {
    return false;
  }
  const hhmm = sendAt.toTimeString().slice(0, 5);
  if (scheduler.timeFrom && hhmm < scheduler.timeFrom) return false;
  if (scheduler.timeTo && hhmm > scheduler.timeTo) return false;
  return true;
}

function injectSignatureIntoBody(
  bodyHtml: string,
  signatureBlockHtml: string,
  position: 'under_latest_reply' | 'very_bottom',
  isReply: boolean,
  headerHtml = '',
  leftBannerHtml = '',
  rightBannerHtml = ''
): string {
  let content = bodyHtml;

  if (signatureBlockHtml) {
    const wrappedSig = `<div class="zedtwo-signature" style="margin-top:14px;">${signatureBlockHtml}</div>`;
    if (position === 'under_latest_reply' && isReply) {
      const replyMarkers = [
        /<div[^>]*class=["'][^"']*gmail_quote[^"']*["'][^>]*>/i,
        /<div[^>]*id=["']divRplyFwdMsg["'][^>]*>/i,
        /<blockquote[^>]*>/i,
        /-----Original Message-----/i,
      ];
      let splitIdx = -1;
      for (const marker of replyMarkers) {
        const m = marker.exec(content);
        if (m && (splitIdx === -1 || m.index < splitIdx)) {
          splitIdx = m.index;
        }
      }
      if (splitIdx !== -1) {
        content = `${content.slice(0, splitIdx)}${wrappedSig}${content.slice(splitIdx)}`;
      } else {
        content = `${content}${wrappedSig}`;
      }
    } else {
      content = `${content}${wrappedSig}`;
    }
  }

  if (headerHtml) {
    content = `<div class="zedtwo-header-banner" style="margin-bottom:12px;">${headerHtml}</div>${content}`;
  }

  if (leftBannerHtml || rightBannerHtml) {
    content = `<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;"><tr>${
      leftBannerHtml
        ? `<td style="vertical-align:top;padding-right:14px;width:160px;">${leftBannerHtml}</td>`
        : ''
    }<td style="vertical-align:top;">${content}</td>${
      rightBannerHtml
        ? `<td style="vertical-align:top;padding-left:14px;width:160px;">${rightBannerHtml}</td>`
        : ''
    }</tr></table>`;
  }

  return content;
}

export async function evaluateRules(
  input: EvaluationInput,
  deps: {
    tenant: Tenant;
    rules: SignatureRule[];
    users: DirectoryUser[];
    conditionals: ConditionalPlaceholder[];
    recentAutoReplies?: { ruleId: string; senderEmail: string; sentAt: string }[];
  }
): Promise<EvaluationOutput> {
  const sendAt = input.sendAt ?? new Date();
  const senderUser =
    deps.users.find((u) => u.email.toLowerCase() === input.fromEmail.trim().toLowerCase()) ?? null;

  let cleanedSubject = input.subject;
  let cleanedBodyHtml = input.bodyHtml;
  const plainBody = input.bodyPlain ?? htmlToPlainText(input.bodyHtml);

  const filterKind = input.modeFilter ?? 'cloud';
  const sortedRules = [...deps.rules]
    .filter((r) => r.published)
    .filter((r) => (filterKind === 'all' ? true : r.kind === filterKind))
    .sort((a, b) => a.priority - b.priority);

  const matchedDetails: RuleMatchDetail[] = [];
  const appliedRuleIds: string[] = [];
  const appliedRuleNames: string[] = [];
  let workingBodyHtml = input.bodyHtml;

  let stopProcessingSignatures = false;

  for (const rule of sortedRules) {
    if (rule.kind === 'autoresponder') continue;
    if (stopProcessingSignatures) {
      matchedDetails.push({
        ruleId: rule.id,
        ruleName: rule.name,
        kind: rule.kind,
        matched: false,
        reasons: ['Skipped because a higher-priority rule stopped further processing'],
      });
      continue;
    }

    const reasons: string[] = [];

    // 1. Senders
    const senderIncluded =
      rule.senders.include.length > 0 &&
      rule.senders.include.some((c) => matchesSenderCondition(c, input.fromEmail, senderUser));
    const senderExcluded = rule.senders.exceptions.some((c) =>
      matchesSenderCondition(c, input.fromEmail, senderUser)
    );
    if (!senderIncluded) reasons.push('Sender did not match inclusion list');
    if (senderExcluded) reasons.push('Sender matched exception list');

    // 2. Recipients
    const recipIncluded =
      rule.recipients.include.length > 0 &&
      rule.recipients.include.some((c) =>
        matchesRecipientCondition(c, input.toEmails, deps.tenant.primaryDomain, deps.users)
      );
    const recipExcluded = rule.recipients.exceptions.some((c) =>
      matchesRecipientCondition(c, input.toEmails, deps.tenant.primaryDomain, deps.users)
    );
    if (!recipIncluded) reasons.push('Recipient did not match inclusion list');
    if (recipExcluded) reasons.push('Recipient matched exception list');

    // 3. Keywords (Cloud only)
    let keywordsOk = true;
    const phrasesToRemove: KeywordCondition[] = [];
    if (rule.kind === 'cloud') {
      if (rule.keywords.triggers.length > 0) {
        const trig = matchesKeywordList(rule.keywords.triggers, cleanedSubject, plainBody);
        if (!trig.matched) {
          keywordsOk = false;
          reasons.push('Required trigger keyword not found');
        } else {
          phrasesToRemove.push(...trig.matchedConditions.filter((k) => k.removePhrase));
        }
      }
      if (rule.keywords.suppressions.length > 0) {
        const sup = matchesKeywordList(rule.keywords.suppressions, cleanedSubject, plainBody);
        if (sup.matched) {
          keywordsOk = false;
          reasons.push(`Suppressed by keyword "${sup.matchedConditions[0]?.phrase}"`);
          phrasesToRemove.push(...sup.matchedConditions.filter((k) => k.removePhrase));
        }
      }
    }

    // Apply keyword phrase removal even when suppressing (like #nosig!)
    for (const kw of phrasesToRemove) {
      const re = keywordToRegex(kw.phrase);
      if (kw.searchIn === 'subject' || kw.searchIn === 'subject_and_body') {
        cleanedSubject = cleanedSubject.replace(re, '').replace(/\s{2,}/g, ' ').trim();
      }
      if (kw.searchIn === 'body' || kw.searchIn === 'subject_and_body') {
        cleanedBodyHtml = cleanedBodyHtml.replace(re, '');
        workingBodyHtml = workingBodyHtml.replace(re, '');
      }
    }

    // 4. Scheduler
    const schedOk = matchesScheduler(rule.scheduler, sendAt);
    if (!schedOk) reasons.push('Outside active Scheduler window');

    const matched = senderIncluded && !senderExcluded && recipIncluded && !recipExcluded && keywordsOk && schedOk;

    matchedDetails.push({
      ruleId: rule.id,
      ruleName: rule.name,
      kind: rule.kind,
      matched,
      reasons: matched ? ['All conditions matched'] : reasons,
    });

    if (matched) {
      // Conversation handling
      const isReply = Boolean(input.isReply);
      let templateHtml = rule.design.primaryHtml;
      if (rule.design.conversationMode === 'first_only' && isReply) {
        templateHtml = '';
      } else if (
        rule.design.conversationMode === 'different_first_subsequent' &&
        isReply &&
        rule.design.subsequentHtml
      ) {
        templateHtml = rule.design.subsequentHtml;
      }

      if (templateHtml) {
        const ctx = {
          subject: cleanedSubject,
          recipientEmail: input.toEmails[0] ?? '',
          sendAt,
          baseUrl: input.baseUrl,
          ruleId: rule.id,
        };
        const renderedSig = await resolvePlaceholders(
          templateHtml,
          senderUser,
          deps.conditionals,
          ctx,
          'html'
        );
        const renderedHeader = rule.design.headerHtml
          ? await resolvePlaceholders(rule.design.headerHtml, senderUser, deps.conditionals, ctx, 'html')
          : '';
        const renderedLeft = rule.design.leftBannerHtml
          ? await resolvePlaceholders(rule.design.leftBannerHtml, senderUser, deps.conditionals, ctx, 'html')
          : '';
        const renderedRight = rule.design.rightBannerHtml
          ? await resolvePlaceholders(rule.design.rightBannerHtml, senderUser, deps.conditionals, ctx, 'html')
          : '';

        workingBodyHtml = injectSignatureIntoBody(
          workingBodyHtml,
          renderedSig,
          rule.design.signaturePosition,
          isReply,
          renderedHeader,
          renderedLeft,
          renderedRight
        );
        appliedRuleIds.push(rule.id);
        appliedRuleNames.push(rule.name);
      }

      if (rule.logic.ifApplied === 'stop') {
        stopProcessingSignatures = true;
      }
    } else if (rule.logic.ifNotApplied === 'stop') {
      stopProcessingSignatures = true;
    }
  }

  // Evaluate active Autoresponder rules separately when enabled on tenant
  const autoReplies: EvaluationOutput['autoReplies'] = [];
  if (deps.tenant.autoresponderEnabled) {
    const autoRules = [...deps.rules]
      .filter((r) => r.published && r.kind === 'autoresponder')
      .sort((a, b) => a.priority - b.priority);

    for (const rule of autoRules) {
      const replyFromMatch = rule.senders.include.some((c) =>
        matchesRecipientCondition(c, input.toEmails, deps.tenant.primaryDomain, deps.users)
      );
      const replyToMatch = rule.recipients.include.some((c) =>
        matchesSenderCondition(c, input.fromEmail, senderUser) ||
        (c.type === 'external_recipients' &&
          !isInternalAddress(input.fromEmail, deps.tenant.primaryDomain, deps.users)) ||
        (c.type === 'internal_recipients' &&
          isInternalAddress(input.fromEmail, deps.tenant.primaryDomain, deps.users)) ||
        c.type === 'all_recipients'
      );
      const kwMatch =
        rule.keywords.triggers.length === 0 ||
        matchesKeywordList(rule.keywords.triggers, cleanedSubject, plainBody).matched;
      const schedOk = matchesScheduler(rule.scheduler, sendAt);

      const matched = replyFromMatch && replyToMatch && kwMatch && schedOk;
      matchedDetails.push({
        ruleId: rule.id,
        ruleName: rule.name,
        kind: 'autoresponder',
        matched,
        reasons: matched ? ['Autoresponder triggered'] : ['Conditions did not trigger autoresponder'],
      });

      if (matched) {
        const windowMs = rule.limiter.perUnit === 'hour' ? 3600_000 : 86400_000;
        const recentCount = (deps.recentAutoReplies ?? []).filter(
          (log) =>
            log.ruleId === rule.id &&
            log.senderEmail.toLowerCase() === input.fromEmail.trim().toLowerCase() &&
            sendAt.getTime() - new Date(log.sentAt).getTime() < windowMs
        ).length;

        const rateLimited = rule.limiter.enabled && recentCount >= rule.limiter.maxCount;
        const targetMailboxUser =
          deps.users.find((u) => input.toEmails.some((t) => t.toLowerCase() === u.email.toLowerCase())) ??
          senderUser;

        const ctx = {
          subject: cleanedSubject,
          recipientEmail: input.fromEmail,
          sendAt,
          baseUrl: input.baseUrl,
          ruleId: rule.id,
        };
        const replySubject = await resolvePlaceholders(
          rule.design.autoReply?.subject || 'Re: {Message subject}',
          targetMailboxUser,
          deps.conditionals,
          ctx,
          'plain'
        );
        const replyHtml = await resolvePlaceholders(
          rule.design.primaryHtml,
          targetMailboxUser,
          deps.conditionals,
          ctx,
          'html'
        );

        autoReplies.push({
          ruleId: rule.id,
          ruleName: rule.name,
          from: rule.design.autoReply?.fromAddress || input.toEmails[0] || deps.tenant.smtp.fromEmail,
          to: input.fromEmail,
          subject: replySubject,
          html: replyHtml,
          rateLimited,
        });

        if (rule.logic.ifApplied === 'stop') break;
      }
    }
  }

  return {
    matchedRules: matchedDetails,
    appliedRuleIds,
    appliedRuleNames,
    finalHtml: workingBodyHtml,
    finalPlain: htmlToPlainText(workingBodyHtml),
    cleanedSubject,
    cleanedBodyHtml,
    autoReplies,
    senderUsed: senderUser,
  };
}
