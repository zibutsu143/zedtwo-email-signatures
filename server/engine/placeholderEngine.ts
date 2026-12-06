import QRCode from 'qrcode';
import type { ConditionalPlaceholder, DirectoryUser } from '../../src/types/models.ts';

export interface MessageContext {
  subject?: string;
  recipientEmail?: string;
  messageId?: string;
  sendAt?: Date;
  baseUrl?: string;
  ruleId?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function ensureHrefUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '#';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getUserFieldValue(user: DirectoryUser | null, fieldKey: string): string {
  if (!user) return '';
  const normalized = fieldKey.trim().toLowerCase();

  const directMap: Record<string, string> = {
    'first name': user.firstName,
    firstname: user.firstName,
    'last name': user.lastName,
    lastname: user.lastName,
    'display name': user.displayName || `${user.firstName} ${user.lastName}`.trim(),
    displayname: user.displayName || `${user.firstName} ${user.lastName}`.trim(),
    initials:
      user.initials ||
      `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase(),
    title: user.title,
    department: user.department,
    company: user.company,
    office: user.office,
    'e-mail': user.email,
    email: user.email,
    phone: user.phone,
    mobile: user.mobile,
    'home phone': user.homePhone,
    homephone: user.homePhone,
    fax: user.fax,
    pager: user.pager,
    street: user.street,
    city: user.city,
    state: user.state,
    'postal code': user.postalCode,
    postalcode: user.postalCode,
    country: user.country,
    'p.o. box': user.postOfficeBox,
    postofficebox: user.postOfficeBox,
    'web page': user.webPage,
    webpage: user.webPage,
    notes: user.notes,
  };

  if (normalized in directMap) {
    return directMap[normalized] ?? '';
  }

  // CustomAttribute1..15
  const customMatch = /^customattribute(\d+)$/i.exec(fieldKey.trim());
  if (customMatch) {
    const canonical = `CustomAttribute${customMatch[1]}`;
    return user.customAttributes?.[canonical] ?? '';
  }

  // ZedTwo.<key> (plus legacy CodeTwo.<key> compatibility)
  if (normalized.startsWith('zedtwo.') || normalized.startsWith('codetwo.')) {
    const prefixLen = normalized.startsWith('zedtwo.') ? 'zedtwo.'.length : 'codetwo.'.length;
    const c2Key = fieldKey.trim().slice(prefixLen);
    const matchedKey = Object.keys(user.codeTwoAttributes ?? {}).find(
      (k) => k.toLowerCase() === c2Key.toLowerCase()
    );
    return matchedKey ? user.codeTwoAttributes[matchedKey] : '';
  }

  const fallbackDirect = (user as unknown as Record<string, unknown>)[fieldKey];
  return typeof fallbackDirect === 'string' ? fallbackDirect : '';
}

export function evaluateConditionalPlaceholder(
  cp: ConditionalPlaceholder,
  user: DirectoryUser | null
): string {
  for (const branch of cp.branches) {
    const actual = getUserFieldValue(user, branch.field);
    const aLow = actual.trim().toLowerCase();
    const expected = branch.value.trim().toLowerCase();
    let matches = false;

    switch (branch.operator) {
      case 'equals':
        matches = aLow === expected;
        break;
      case 'not_equals':
        matches = aLow !== expected;
        break;
      case 'contains':
        matches = aLow.includes(expected);
        break;
      case 'is_empty':
        matches = actual.trim() === '';
        break;
      case 'is_not_empty':
        matches = actual.trim() !== '';
        break;
    }

    if (matches) {
      return branch.outputHtml;
    }
  }
  return cp.fallbackHtml;
}

export async function generateVCardQrDataUri(user: DirectoryUser | null): Promise<string> {
  if (!user) return '';
  const vcard = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${user.lastName};${user.firstName};;;`,
    `FN:${user.displayName || `${user.firstName} ${user.lastName}`}`,
    user.company ? `ORG:${user.company}` : '',
    user.title ? `TITLE:${user.title}` : '',
    user.phone ? `TEL;TYPE=WORK,VOICE:${user.phone}` : '',
    user.mobile ? `TEL;TYPE=CELL:${user.mobile}` : '',
    user.email ? `EMAIL:${user.email}` : '',
    user.webPage ? `URL:${ensureHrefUrl(user.webPage)}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    return await QRCode.toDataURL(vcard, { width: 88, margin: 1 });
  } catch {
    try {
      const svg = await QRCode.toString(vcard, { type: 'svg', width: 88, margin: 1 });
      return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    } catch {
      return '';
    }
  }
}

/**
 * Resolves all ZedTwo placeholders, conditional placeholders, QR codes,
 * and {RT}...{/RT} (Remove Text if Blank) tags for a given user and message context.
 */
export async function resolvePlaceholders(
  rawContent: string,
  user: DirectoryUser | null,
  conditionals: ConditionalPlaceholder[],
  ctx: MessageContext = {},
  mode: 'html' | 'plain' = 'html'
): Promise<string> {
  if (!rawContent) return '';

  const sendDate = ctx.sendAt ?? new Date();
  const futureDate = new Date(sendDate.getTime() + 7 * 86400_000);

  let qrImgHtml = '';
  if (/\{QR Code(?:\s+image)?\}/i.test(rawContent) && user) {
    const qrUri = await generateVCardQrDataUri(user);
    if (qrUri) {
      qrImgHtml =
        mode === 'html'
          ? `<img src="${qrUri}" alt="Contact QR Code" width="84" height="84" style="width:84px;height:84px;border:0;display:block;" />`
          : '[QR Contact Card]';
    }
  }

  // First expand conditional placeholders like {Conditional:Name}
  let content = rawContent.replace(
    /\{Conditional:([^}]+)\}/gi,
    (_full, name: string) => {
      const cp = conditionals.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
      if (!cp) return '';
      return evaluateConditionalPlaceholder(cp, user);
    }
  );

  // Also allow survey links to carry dynamic rule & baseUrl params when rendered
  if (ctx.baseUrl && content.includes('/survey/')) {
    const cleanBase = ctx.baseUrl.replace(/\/$/, '');
    content = content.replace(
      /href=["'](\/survey\/[^"']+)["']/gi,
      (_m, pathUrl: string) => {
        const sep = pathUrl.includes('?') ? '&' : '?';
        const extras = [
          ctx.ruleId ? `ruleId=${encodeURIComponent(ctx.ruleId)}` : '',
          ctx.recipientEmail ? `recipient=${encodeURIComponent(ctx.recipientEmail)}` : '',
        ]
          .filter(Boolean)
          .join('&');
        return `href="${cleanBase}${pathUrl}${extras ? sep + extras : ''}"`;
      }
    );
  }

  const resolveToken = (tokenName: string, forLinkUrl = false): string => {
    const key = tokenName.trim();
    const low = key.toLowerCase();

    // Message properties
    if (low === 'message subject') return ctx.subject ?? 'Sample Email Subject';
    if (low === 'recipient address') return ctx.recipientEmail ?? 'recipient@example.com';
    if (low === 'message id') return ctx.messageId ?? `msg-${Date.now()}`;
    if (low === "display name (e-mail's from field)") {
      return user?.displayName || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
    }
    if (low === "e-mail (e-mail's from field)") return user?.email ?? '';
    if (low === "e-mail as link (e-mail's from field)") {
      const em = user?.email ?? '';
      return em ? (mode === 'html' && !forLinkUrl ? `<a href="mailto:${escapeHtml(em)}" style="color:#005799;text-decoration:none;">${escapeHtml(em)}</a>` : em) : '';
    }
    if (low === 'current date/time' || low === 'current date') {
      return sendDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    if (low === 'future date' || low === 'future date / due date') {
      return futureDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    if (low === 'qr code' || low === 'qr code image') {
      return qrImgHtml;
    }

    // Photo placeholder: {Photo} or {Photo 1}
    if (/^photo(?:\s+\d+)?$/i.test(key)) {
      if (!user?.photoUrl) return '';
      if (mode === 'plain') return '';
      const name = escapeHtml(user.displayName || `${user.firstName} ${user.lastName}`);
      return `<img src="${user.photoUrl}" alt="${name}" width="78" height="78" style="width:78px;height:78px;border-radius:6px;object-fit:cover;border:0;display:inline-block;" />`;
    }

    // "... as link" variants
    if (low.endsWith(' as link')) {
      const baseKey = key.slice(0, -' as link'.length).trim();
      const rawVal = getUserFieldValue(user, baseKey);
      if (!rawVal) return '';
      if (mode === 'plain' || forLinkUrl) return rawVal;
      if (baseKey.toLowerCase() === 'e-mail' || baseKey.toLowerCase() === 'email') {
        return `<a href="mailto:${escapeHtml(rawVal)}" style="color:#005799;text-decoration:none;">${escapeHtml(rawVal)}</a>`;
      }
      if (['phone', 'mobile', 'home phone', 'fax'].includes(baseKey.toLowerCase())) {
        return `<a href="tel:${escapeHtml(rawVal)}" style="color:#374151;text-decoration:none;">${escapeHtml(rawVal)}</a>`;
      }
      if (baseKey.toLowerCase() === 'web page') {
        return `<a href="${escapeHtml(ensureHrefUrl(rawVal))}" target="_blank" style="color:#005799;text-decoration:none;">${escapeHtml(rawVal)}</a>`;
      }
      return escapeHtml(rawVal);
    }

    // Standard user / CustomAttribute / CodeTwo.Attr
    const val = getUserFieldValue(user, key);
    if (!val) return '';
    return mode === 'html' && !forLinkUrl ? escapeHtml(val) : val;
  };

  // Step 2: Evaluate {RT}...{/RT} ("Remove if blank") blocks.
  // If any placeholder inside the {RT} block resolves to empty, the entire {RT}...{/RT} block is removed.
  content = content.replace(/\{RT\}([\s\S]*?)\{\/RT\}/gi, (_full, inner: string) => {
    const tokens = Array.from(inner.matchAll(/\{([^{}]+)\}/g)).map((m) => m[1]);
    if (tokens.length === 0) return inner;
    for (const tok of tokens) {
      if (resolveToken(tok, true).trim() === '') {
        return '';
      }
    }
    return inner;
  });

  // Clean up any stray {RT} or {/RT} markers
  content = content.replace(/\{\/?RT\}/gi, '');

  // Step 3: Replace placeholders inside attributes (href="...", src="...") safely without wrapping in extra <a> tags
  content = content.replace(
    /(href|src|title|alt)=["']([^"']*)\{([^{}]+)\}([^"']*)["']/gi,
    (_m, attr: string, before: string, tok: string, after: string) => {
      const resolved = resolveToken(tok, true);
      const joined = `${before}${resolved}${after}`;
      return `${attr}="${joined}"`;
    }
  );

  // Step 4: Replace remaining placeholders in body content
  content = content.replace(/\{([^{}]+)\}/g, (fullMatch, tok: string) => {
    // Preserve unrecognized syntax unless known
    const low = tok.trim().toLowerCase();
    if (low === 'rt' || low === '/rt') return '';
    return resolveToken(tok, false);
  });

  return content;
}
