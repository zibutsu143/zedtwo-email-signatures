import type { SignatureTemplate } from '../src/types/models.ts';

const svgLogo = (bg: string, textColor: string, label = 'YOUR LOGO') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="110" height="84" viewBox="0 0 110 84"><rect width="110" height="84" rx="8" fill="${bg}"/><text x="55" y="38" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="${textColor}">${label.split(' ')[0] || 'LOGO'}</text><text x="55" y="56" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#60a5fa">${label.split(' ')[1] || 'HERE'}</text></svg>`
  )}`;

const svgBanner = (bg1: string, bg2: string, title: string, cta = 'LEARN MORE') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="78" viewBox="0 0 480 78"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="480" height="78" rx="4" fill="url(#g)"/><circle cx="430" cy="39" r="56" fill="rgba(255,255,255,0.08)"/><circle cx="385" cy="18" r="26" fill="rgba(255,255,255,0.06)"/><text x="24" y="34" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#ffffff">${title}</text><rect x="24" y="44" width="108" height="22" rx="3" fill="none" stroke="#ffffff" stroke-width="1.4"/><text x="78" y="59" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="#ffffff">${cta}</text></svg>`
  )}`;

const socialIcon = (bg: string, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="11" fill="${bg}"/><text x="11" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="#ffffff">${label}</text></svg>`
  )}`;

export const DEFAULT_LOGO_URI = svgLogo('#374151', '#ffffff', 'YOUR LOGO');
export const DEFAULT_BANNER_URI = svgBanner('#0f4c81', '#1d4ed8', 'Discover Our 2026 Product Release');
export const DEFAULT_BANNER_GOLD_URI = svgBanner('#1f2937', '#b45309', 'Book Your Free Strategy Demo');
export const DEFAULT_BANNER_TEAL_URI = svgBanner('#0f766e', '#0d9488', 'Rated #1 Customer Experience');

export const SOCIAL_ICONS = {
  facebook: socialIcon('#1877f2', 'f'),
  linkedin: socialIcon('#0a66c2', 'in'),
  x: socialIcon('#111827', 'X'),
  youtube: socialIcon('#dc2626', '▶'),
  instagram: socialIcon('#db2777', 'IG'),
};

const STANDARD_DISCLAIMER =
  'This email and any files transmitted with it are confidential and intended solely for the use of the individual or entity to whom they are addressed. If you have received this email in error, please notify us immediately and delete the message from your system.';

const SOCIAL_ROW_HTML = `
<p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:9pt;" data-zedtwo-visible="Social links">
  <a href="https://www.facebook.com" target="_blank" style="display:inline-block;text-decoration:none;margin-right:4px;"><img src="${SOCIAL_ICONS.facebook}" alt="Facebook" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>
  <a href="https://www.linkedin.com" target="_blank" style="display:inline-block;text-decoration:none;margin-right:4px;"><img src="${SOCIAL_ICONS.linkedin}" alt="LinkedIn" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>
  <a href="https://x.com" target="_blank" style="display:inline-block;text-decoration:none;margin-right:4px;"><img src="${SOCIAL_ICONS.x}" alt="X" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>
  <a href="https://www.youtube.com" target="_blank" style="display:inline-block;text-decoration:none;"><img src="${SOCIAL_ICONS.youtube}" alt="YouTube" width="20" height="20" style="display:inline-block;width:20px;height:20px;border:0;vertical-align:middle;" /></a>
</p>`.trim();

const now = '2026-12-01T10:00:00.000Z';

export const BUILT_IN_TEMPLATES: SignatureTemplate[] = [
  {
    id: 'tpl-blank',
    name: 'Blank template',
    category: 'Layout only',
    tags: ['Blank'],
    description: 'Start with a clean empty canvas.',
    html: '<p style="font-family:Arial,sans-serif;font-size:10pt;color:#333333;">Best regards,<br/><b>{First name} {Last name}</b><br/>{Title}</p>',
    plainText: 'Best regards,\n{First name} {Last name}\n{Title}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-01',
    name: 'Template 01',
    category: 'Banner',
    tags: ['Logo', 'Photo', 'Social links', 'Banner', 'Disclaimer'],
    description: 'Flagship corporate layout with logo, photo, contact block, social buttons, promotional banner, and legal disclaimer.',
    html: `<table cellspacing="0" cellpadding="0" style="width:500px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="width:120px; padding:0 12px 6px 0; vertical-align:top;" rowspan="2">
        <p style="margin:0.1pt;" data-zedtwo-visible="Logo">
          <a href="https://{Web page}" target="_blank"><img src="${DEFAULT_LOGO_URI}" alt="Company logo" width="108" height="82" style="width:108px;height:82px;border:0;display:block;" /></a>
        </p>
      </td>
      <td style="width:270px; padding:0 0 8px 0; vertical-align:top;">
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:13pt; line-height:1.15; color:#005799;" data-zedtwo-visible="Name"><b>{First name} {Last name}</b></p>
        <p style="margin:2px 0 0 0; font-family:Arial,sans-serif; font-size:9pt; color:#34839f;" data-zedtwo-visible="Job title"><b>{Title}</b>{RT} &middot; {Department}{/RT}</p>
      </td>
      <td style="width:110px; padding:0 0 6px 8px; vertical-align:top; text-align:right;" rowspan="2">
        <p style="margin:0.1pt;" data-zedtwo-visible="Photo">{Photo}</p>
      </td>
    </tr>
    <tr>
      <td style="width:270px; padding:0; vertical-align:bottom;">
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:8.5pt; line-height:1.35; color:#494949;" data-zedtwo-visible="Phone">{RT}<b>mobile:</b> <a href="tel:{Mobile}" style="color:#494949;text-decoration:none;">{Mobile}</a> &nbsp;|&nbsp; {/RT}{RT}<b>telephone:</b> <a href="tel:{Phone}" style="color:#494949;text-decoration:none;">{Phone}</a>{/RT}</p>
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:8.5pt; line-height:1.35; color:#494949;" data-zedtwo-visible="Email">{RT}<b>email:</b> <a href="mailto:{E-mail}" style="color:#005799;text-decoration:none;">{E-mail}</a>{/RT}</p>
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:8.5pt; line-height:1.35; color:#494949;" data-zedtwo-visible="Company address">{RT}{Street}, {/RT}{RT}{City}, {State} {Postal code}, {Country}{/RT}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 0;" colspan="3">${SOCIAL_ROW_HTML}</td>
    </tr>
    <tr>
      <td style="padding:4px 0 8px 0;" colspan="3">
        <p style="margin:0.1pt;" data-zedtwo-visible="Banner">
          <a href="https://{Web page}" target="_blank"><img src="${DEFAULT_BANNER_URI}" alt="Promotional banner" width="480" height="78" style="width:480px;max-width:100%;height:auto;border:0;display:block;" /></a>
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:4px 0 8px 0; border-top:1px solid #d1d5db; border-bottom:1px solid #d1d5db;" colspan="3">
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:8.5pt; color:#005799;" data-zedtwo-visible="Website">
          <a href="https://{Web page}" style="color:#005799;font-weight:bold;text-decoration:none;">{Web page}</a>
          &nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;
          <a href="https://calendly.com" style="color:#005799;text-decoration:none;">Book a meeting</a>
          &nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;
          <a href="https://www.linkedin.com" style="color:#005799;text-decoration:none;">Company updates</a>
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 0 0 0;" colspan="3">
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:7.5pt; line-height:1.35; color:#6b7280;" data-zedtwo-visible="Disclaimer">${STANDARD_DISCLAIMER}</p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: `{First name} {Last name}\n{Title} - {Department}\nMobile: {Mobile} | Phone: {Phone}\nEmail: {E-mail}\n{Street}, {City}, {State} {Postal code}, {Country}\nWeb: {Web page}\n\n${STANDARD_DISCLAIMER}`,
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-02',
    name: 'Template 02',
    category: 'Logo',
    tags: ['Banner', 'Social links', 'Disclaimer'],
    description: 'Header split with green-blue brand accent, right-aligned logo, and dark showcase banner.',
    html: `<table cellspacing="0" cellpadding="0" style="width:500px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="width:350px; vertical-align:top; padding-bottom:8px;">
        <p style="margin:0.1pt; font-size:13pt; font-weight:bold; color:#111827;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 6px 0; font-size:9pt; color:#65a30d; font-weight:bold;" data-zedtwo-visible="Job title">{Title}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.4;" data-zedtwo-visible="Phone">{RT}<b>Mobile:</b> {Mobile} &nbsp;|&nbsp; {/RT}{RT}<b>Phone:</b> {Phone}{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.4;" data-zedtwo-visible="Email">{RT}<b>Email:</b> <a href="mailto:{E-mail}" style="color:#111827;text-decoration:none;">{E-mail}</a>{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.4;" data-zedtwo-visible="Company address"><b>{Company}</b>{RT}, {Street}, {City}, {Country}{/RT}</p>
      </td>
      <td style="width:150px; vertical-align:top; text-align:right; padding-bottom:8px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Logo"><img src="${svgLogo('#ecfccb', '#3f6212', 'BRAND LOGO')}" alt="Logo" width="110" height="72" style="width:110px;height:72px;border:0;" /></p>
      </td>
    </tr>
    <tr>
      <td style="padding:6px 0; border-top:2px solid #84cc16;" colspan="2">
        <table width="100%" cellspacing="0" cellpadding="0"><tr>
          <td><p style="margin:0.1pt; font-size:8.5pt;" data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#4d7c0f;font-weight:bold;text-decoration:none;">{Web page}</a></p></td>
          <td style="text-align:right;">${SOCIAL_ROW_HTML}</td>
        </tr></table>
      </td>
    </tr>
    <tr>
      <td style="padding:6px 0;" colspan="2">
        <p style="margin:0.1pt;" data-zedtwo-visible="Banner"><img src="${DEFAULT_BANNER_GOLD_URI}" alt="Banner" width="480" height="76" style="width:480px;max-width:100%;height:auto;border:0;display:block;" /></p>
      </td>
    </tr>
    <tr>
      <td style="padding-top:4px;" colspan="2">
        <p style="margin:0.1pt; font-size:7.5pt; color:#6b7280;" data-zedtwo-visible="Disclaimer">${STANDARD_DISCLAIMER}</p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name} - {Title}\nMobile: {Mobile} | Phone: {Phone}\nEmail: {E-mail}\n{Company}, {City}\n{Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-03',
    name: 'Template 03',
    category: 'Photo',
    tags: ['Social links', 'Photo'],
    description: 'Clean vertical personal card with portrait photo at top and crisp typographic hierarchy.',
    html: `<table cellspacing="0" cellpadding="0" style="width:320px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="padding-bottom:10px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Photo">{Photo}</p>
      </td>
    </tr>
    <tr>
      <td style="padding-bottom:6px; border-bottom:2px solid #2563eb;">
        <p style="margin:0.1pt; font-size:13pt; font-weight:bold; color:#111827;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 0 0; font-size:9pt; color:#2563eb;" data-zedtwo-visible="Job title">{Title}{RT} | {Company}{/RT}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 0; font-size:8.5pt; line-height:1.45; color:#4b5563;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Phone">{RT}m: <a href="tel:{Mobile}" style="color:#4b5563;text-decoration:none;">{Mobile}</a><br/>{/RT}{RT}t: <a href="tel:{Phone}" style="color:#4b5563;text-decoration:none;">{Phone}</a>{/RT}</p>
        <p style="margin:0.1pt;" data-zedtwo-visible="Email">{RT}e: <a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a>{/RT}</p>
        <p style="margin:4px 0 0 0;" data-zedtwo-visible="Company address">{RT}{Street}, {City}, {State} {Postal code}{/RT}</p>
        <p style="margin:2px 0 0 0;" data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#2563eb;text-decoration:none;">{Web page}</a></p>
      </td>
    </tr>
    <tr><td>${SOCIAL_ROW_HTML}</td></tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} | {Company}\nm: {Mobile}\nt: {Phone}\ne: {E-mail}\n{Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-04',
    name: 'Template 04',
    category: 'Banner',
    tags: ['Logo', 'Social links', 'Banner'],
    description: 'Left brand crest with gold highlight, tidy contact strip, and wide bottom call-to-action banner.',
    html: `<table cellspacing="0" cellpadding="0" style="width:480px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="width:95px; vertical-align:middle; padding-right:14px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Logo"><img src="${svgLogo('#fffbeb', '#b45309', 'GOLD CORP')}" alt="Logo" width="84" height="72" style="width:84px;height:72px;border:0;" /></p>
      </td>
      <td style="vertical-align:top;">
        <p style="margin:0.1pt; font-size:12pt; font-weight:bold; color:#1f2937;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:1px 0 5px 0; font-size:9pt; color:#b45309; font-weight:bold;" data-zedtwo-visible="Job title">{Title}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#4b5563;" data-zedtwo-visible="Phone">{RT}T: {Phone} &nbsp;|&nbsp; {/RT}{RT}M: {Mobile}{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#4b5563;" data-zedtwo-visible="Email">{RT}E: <a href="mailto:{E-mail}" style="color:#1f2937;text-decoration:none;">{E-mail}</a> &nbsp;|&nbsp; {/RT}<span data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#b45309;text-decoration:none;">{Web page}</a></span></p>
        <p style="margin:2px 0 6px 0; font-size:8.5pt; color:#6b7280;" data-zedtwo-visible="Company address">{RT}{Street} | {City}, {Country}{/RT}</p>
        ${SOCIAL_ROW_HTML}
      </td>
    </tr>
    <tr>
      <td colspan="2" style="padding-top:10px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Banner"><img src="${DEFAULT_BANNER_GOLD_URI}" alt="Banner" width="460" height="75" style="width:460px;max-width:100%;height:auto;border:0;" /></p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name} - {Title}\nT: {Phone} | M: {Mobile}\nE: {E-mail} | {Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-05',
    name: 'Template 05',
    category: 'Photo',
    tags: ['Logo', 'Photo', 'Social links'],
    description: 'Two-column executive profile with vertical blue bar, circular portrait, and stacked details.',
    html: `<table cellspacing="0" cellpadding="0" style="width:460px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="width:92px; padding-right:12px; vertical-align:top; border-right:3px solid #2563eb;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Photo">{Photo}</p>
      </td>
      <td style="padding-left:14px; vertical-align:top;">
        <p style="margin:0.1pt; font-size:13pt; font-weight:bold; color:#1e3a8a;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 6px 0; font-size:9pt; color:#4b5563;" data-zedtwo-visible="Job title">{Title}{RT} — {Department}{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.45;" data-zedtwo-visible="Phone">{RT}<b>P:</b> {Phone} &nbsp; {/RT}{RT}<b>M:</b> {Mobile}{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.45;" data-zedtwo-visible="Email">{RT}<b>E:</b> <a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a>{/RT}</p>
        <p style="margin:0.1pt 0 6px 0; font-size:8.5pt; color:#374151;" data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#2563eb;text-decoration:none;">{Web page}</a></p>
        ${SOCIAL_ROW_HTML}
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} - {Department}\nP: {Phone} | M: {Mobile}\nE: {E-mail}\n{Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-06',
    name: 'Template 06',
    category: 'Banner',
    tags: ['Social links', 'Banner'],
    description: 'Support & Customer Success signature featuring an interactive One-Click CSAT Survey block.',
    html: `<table cellspacing="0" cellpadding="0" style="width:480px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="padding-bottom:8px; border-bottom:1px solid #e5e7eb;">
        <p style="margin:0.1pt; font-size:12pt; font-weight:bold; color:#0f766e;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 4px 0; font-size:9pt; color:#374151;" data-zedtwo-visible="Job title">{Title} &middot; {Company}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#6b7280;" data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#0f766e;text-decoration:none;">{E-mail}</a>{RT} &nbsp;|&nbsp; {Phone}{/RT}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:10px 12px; background-color:#f0fdfa; border:1px solid #ccfbf1; border-radius:6px;">
        <p style="margin:0 0 6px 0; font-size:9.5pt; font-weight:bold; color:#115e59;">How would you rate our support today?</p>
        <p style="margin:0.1pt; font-size:16pt; letter-spacing:6px;">
          <a href="/survey/survey-support-csat/rate?score=5&sender={E-mail}" style="text-decoration:none;" title="Excellent">😄</a>
          <a href="/survey/survey-support-csat/rate?score=3&sender={E-mail}" style="text-decoration:none;" title="Okay">😐</a>
          <a href="/survey/survey-support-csat/rate?score=1&sender={E-mail}" style="text-decoration:none;" title="Needs improvement">😞</a>
        </p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} - {Company}\n{E-mail} | {Phone}\n\nHow did we do today? Rate our support!',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-07',
    name: 'Template 07',
    category: 'Text only',
    tags: ['Text only', 'Disclaimer'],
    description: 'Clean compact text-only signature ideal for internal emails, replies, and mobile efficiency.',
    html: `<table cellspacing="0" cellpadding="0" style="width:420px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="border-left:3px solid #4a89dc; padding-left:10px;">
        <p style="margin:0.1pt; font-size:10.5pt; font-weight:bold; color:#1f2937;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:1px 0 3px 0; font-size:8.5pt; color:#4a89dc;" data-zedtwo-visible="Job title">{Title}{RT} &bull; {Department}{/RT}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#4b5563;" data-zedtwo-visible="Phone">{RT}P: {Phone} &nbsp;|&nbsp; {/RT}{RT}M: {Mobile} &nbsp;|&nbsp; {/RT}<span data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#4a89dc;text-decoration:none;">{E-mail}</a></span></p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} - {Department}\nP: {Phone} | M: {Mobile} | {E-mail}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-08',
    name: 'Template 08',
    category: 'Banner',
    tags: ['Logo', 'Social links', 'Banner'],
    description: 'Dark-slate header strip with crisp high-contrast identity and campaign banner.',
    html: `<table cellspacing="0" cellpadding="0" style="width:490px; border-collapse:collapse; font-family:Arial,sans-serif; border:1px solid #e5e7eb;">
  <tbody>
    <tr style="background-color:#1f2937;">
      <td style="padding:12px 16px;">
        <p style="margin:0.1pt; font-size:13pt; font-weight:bold; color:#ffffff;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 0 0; font-size:9pt; color:#93c5fd;" data-zedtwo-visible="Job title">{Title}</p>
      </td>
      <td style="padding:12px 16px; text-align:right; color:#e5e7eb; font-size:9.5pt; font-weight:bold;">
        <span data-zedtwo-visible="Logo">{Company}</span>
      </td>
    </tr>
    <tr>
      <td colspan="2" style="padding:12px 16px; font-size:8.5pt; color:#374151; line-height:1.5;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Company address">{RT}{Street}, {City}, {State} {Postal code}, {Country}{/RT}</p>
        <p style="margin:2px 0;" data-zedtwo-visible="Email">{RT}Mail: <a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a> &nbsp;|&nbsp; {/RT}<span data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#2563eb;text-decoration:none;">{Web page}</a></span></p>
        <p style="margin:2px 0 8px 0;" data-zedtwo-visible="Phone">{RT}Mobile: {Mobile} &nbsp;|&nbsp; {/RT}{RT}Phone: {Phone}{/RT}</p>
        ${SOCIAL_ROW_HTML}
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name} | {Title}\n{Company}\n{Street}, {City}\nMail: {E-mail} | {Web page}\nMobile: {Mobile} | Phone: {Phone}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-09',
    name: 'Template 09',
    category: 'Social links',
    tags: ['Photo', 'Social links', 'Banner'],
    description: 'Sales & Growth layout with direct Calendly meeting link CTA button and social bar.',
    html: `<table cellspacing="0" cellpadding="0" style="width:470px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="width:88px; vertical-align:top; padding-right:12px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Photo">{Photo}</p>
      </td>
      <td style="vertical-align:top;">
        <p style="margin:0.1pt; font-size:12.5pt; font-weight:bold; color:#111827;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 6px 0; font-size:9pt; color:#6b7280;" data-zedtwo-visible="Job title">{Title}, {Company}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151;" data-zedtwo-visible="Phone">{RT}Tel: {Phone} &nbsp;|&nbsp; {/RT}{RT}Cell: {Mobile}{/RT}</p>
        <p style="margin:2px 0 8px 0; font-size:8.5pt;" data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a></p>
        <p style="margin:0 0 8px 0;">
          <a href="https://calendly.com" target="_blank" style="display:inline-block; background-color:#2563eb; color:#ffffff; font-size:8.5pt; font-weight:bold; padding:6px 12px; border-radius:4px; text-decoration:none;">Schedule a 15-min call</a>
        </p>
        ${SOCIAL_ROW_HTML}
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title}, {Company}\nTel: {Phone} | Cell: {Mobile}\n{E-mail}\nSchedule a call: https://calendly.com',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-10',
    name: 'Template 10',
    category: 'Logo',
    tags: ['Logo', 'Disclaimer'],
    description: 'Executive & Legal formal card with serif name styling and green eco-reminder.',
    html: `<table cellspacing="0" cellpadding="0" style="width:480px; border-collapse:collapse; font-family:Georgia,serif;">
  <tbody>
    <tr>
      <td style="padding-bottom:8px; border-bottom:2px solid #1e293b;">
        <p style="margin:0.1pt; font-size:14pt; color:#0f172a;" data-zedtwo-visible="Name"><b>{First name} {Last name}</b></p>
        <p style="margin:2px 0 0 0; font-family:Arial,sans-serif; font-size:9pt; color:#475569; text-transform:uppercase; letter-spacing:0.6px;" data-zedtwo-visible="Job title">{Title} &bull; {Company}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 0; font-family:Arial,sans-serif; font-size:8.5pt; color:#334155; line-height:1.5;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Phone">{RT}Direct: {Phone} &nbsp;|&nbsp; {/RT}{RT}Mobile: {Mobile}{/RT}</p>
        <p style="margin:0.1pt;" data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#0f172a;text-decoration:none;">{E-mail}</a> &nbsp;|&nbsp; <span data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#0f172a;text-decoration:none;">{Web page}</a></span></p>
        <p style="margin:0.1pt;" data-zedtwo-visible="Company address">{RT}{Street}, {City}, {State} {Postal code}{/RT}</p>
      </td>
    </tr>
    <tr>
      <td style="padding-top:6px; border-top:1px solid #e2e8f0;">
        <p style="margin:0.1pt; font-family:Arial,sans-serif; font-size:7.5pt; color:#15803d;" data-zedtwo-visible="Disclaimer">&#127793; Please consider the environment before printing this email.</p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} - {Company}\nDirect: {Phone} | Mobile: {Mobile}\n{E-mail} | {Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-11',
    name: 'Template 11',
    category: 'Photo',
    tags: ['Photo', 'Logo'],
    description: 'Includes dynamic QR code digital business card on the right for instant mobile contact saving.',
    html: `<table cellspacing="0" cellpadding="0" style="width:480px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="vertical-align:top; padding-right:16px;">
        <p style="margin:0.1pt; font-size:12.5pt; font-weight:bold; color:#111827;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 6px 0; font-size:9pt; color:#2563eb; font-weight:bold;" data-zedtwo-visible="Job title">{Title}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#374151; line-height:1.45;" data-zedtwo-visible="Phone">{RT}Phone: {Phone}<br/>{/RT}{RT}Mobile: {Mobile}{/RT}</p>
        <p style="margin:2px 0; font-size:8.5pt;" data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#2563eb;text-decoration:none;">{E-mail}</a></p>
        <p style="margin:2px 0 0 0; font-size:8.5pt; color:#6b7280;" data-zedtwo-visible="Company address">{Company} &bull; {City}, {Country}</p>
      </td>
      <td style="width:92px; vertical-align:top; text-align:center; border-left:1px solid #e5e7eb; padding-left:12px;">
        <p style="margin:0.1pt;">{QR Code}</p>
        <p style="margin:3px 0 0 0; font-size:7pt; color:#6b7280;">Scan to save contact</p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title}\nPhone: {Phone}\nMobile: {Mobile}\n{E-mail}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-12',
    name: 'Template 12',
    category: 'Banner',
    tags: ['Banner', 'Logo', 'Social links'],
    description: 'Vibrant teal accent card with direct video call link and campaign banner.',
    html: `<table cellspacing="0" cellpadding="0" style="width:490px; border-collapse:collapse; font-family:Arial,sans-serif;">
  <tbody>
    <tr>
      <td style="padding:10px 14px; background-color:#f8fafc; border-left:4px solid #0d9488;">
        <p style="margin:0.1pt; font-size:12pt; font-weight:bold; color:#0f172a;" data-zedtwo-visible="Name">{First name} {Last name}</p>
        <p style="margin:2px 0 6px 0; font-size:9pt; color:#0f766e;" data-zedtwo-visible="Job title">{Title} &mdash; {Department}</p>
        <p style="margin:0.1pt; font-size:8.5pt; color:#334155;" data-zedtwo-visible="Phone">{RT}<b>T:</b> {Phone} &nbsp;|&nbsp; {/RT}{RT}<b>M:</b> {Mobile} &nbsp;|&nbsp; {/RT}<a href="https://meet.zedtwo.io/{E-mail}" style="color:#0f766e;font-weight:bold;text-decoration:none;">Start Video Call</a></p>
        <p style="margin:3px 0 0 0; font-size:8.5pt;" data-zedtwo-visible="Email"><a href="mailto:{E-mail}" style="color:#0f766e;text-decoration:none;">{E-mail}</a> &nbsp;&bull;&nbsp; <span data-zedtwo-visible="Website"><a href="https://{Web page}" style="color:#334155;text-decoration:none;">{Web page}</a></span></p>
      </td>
    </tr>
    <tr>
      <td style="padding-top:8px;">
        <p style="margin:0.1pt;" data-zedtwo-visible="Banner"><img src="${DEFAULT_BANNER_TEAL_URI}" alt="Banner" width="490" height="78" style="width:490px;max-width:100%;height:auto;border:0;" /></p>
      </td>
    </tr>
  </tbody>
</table>`,
    plainText: '{First name} {Last name}\n{Title} - {Department}\nT: {Phone} | M: {Mobile}\n{E-mail} | {Web page}',
    isBuiltIn: true,
    createdAt: now,
  },
  // Layouts (Structural Wireframes)
  ...Array.from({ length: 6 }, (_, i): SignatureTemplate => {
    const num = String(i + 1).padStart(2, '0');
    const htmlVariants = [
      `<table cellspacing="0" cellpadding="6" style="width:440px; border-collapse:collapse; font-family:Arial,sans-serif; border:1px dashed #cbd5e1;"><tr><td style="width:90px; vertical-align:top;">{Photo}</td><td style="vertical-align:top;"><p style="margin:0;font-weight:bold;font-size:11pt;">{First name} {Last name}</p><p style="margin:2px 0;font-size:9pt;color:#475569;">{Title}</p><p style="margin:2px 0;font-size:8.5pt;">{E-mail} | {Phone}</p></td></tr></table>`,
      `<table cellspacing="0" cellpadding="6" style="width:460px; border-collapse:collapse; font-family:Arial,sans-serif;"><tr><td colspan="2" style="border-bottom:2px solid #334155;"><b style="font-size:12pt;">{First name} {Last name}</b> &mdash; <span style="font-size:9pt;color:#64748b;">{Title}</span></td></tr><tr><td style="width:50%;font-size:8.5pt;color:#334155;">{E-mail}<br/>{Phone}</td><td style="width:50%;font-size:8.5pt;color:#334155;">{Company}<br/>{City}, {Country}</td></tr></table>`,
      `<table cellspacing="0" cellpadding="6" style="width:360px; border-collapse:collapse; font-family:Arial,sans-serif; text-align:center;"><tr><td><p style="margin:0;font-weight:bold;font-size:12pt;">{First name} {Last name}</p><p style="margin:2px 0;font-size:9pt;color:#4a89dc;">{Title}</p><p style="margin:4px 0;font-size:8.5pt;">{E-mail} &bull; {Mobile}</p></td></tr></table>`,
      `<table cellspacing="0" cellpadding="6" style="width:450px; border-collapse:collapse; font-family:Arial,sans-serif;"><tr><td style="width:6px;background:#4a89dc;"></td><td style="padding-left:12px;"><b style="font-size:11.5pt;">{First name} {Last name}</b><br/><span style="font-size:9pt;color:#475569;">{Title}, {Department}</span><br/><span style="font-size:8.5pt;">{Phone} | {E-mail}</span></td></tr></table>`,
      `<table cellspacing="0" cellpadding="4" style="width:480px; border-collapse:collapse; font-family:Arial,sans-serif;"><tr><td style="font-size:9pt;"><b>{First name} {Last name}</b> &nbsp;|&nbsp; {Title} &nbsp;|&nbsp; {E-mail} &nbsp;|&nbsp; {Phone}</td></tr></table>`,
      `<table cellspacing="0" cellpadding="6" style="width:480px; border-collapse:collapse; font-family:Arial,sans-serif;"><tr><td style="background:#f8fafc;border:1px solid #e2e8f0;font-size:9pt;"><b>{First name} {Last name}</b><br/>{Title} at {Company}<br/>{E-mail} | {Web page}</td></tr><tr><td style="font-size:7.5pt;color:#64748b;padding-top:6px;">${STANDARD_DISCLAIMER}</td></tr></table>`,
    ];
    return {
      id: `tpl-layout-${num}`,
      name: `Layout ${num}`,
      category: 'Layout only',
      tags: ['Layout only'],
      description: `Clean wireframe structure ${num} ready for custom branding.`,
      html: htmlVariants[i],
      plainText: '{First name} {Last name}\n{Title}\n{E-mail} | {Phone}',
      isBuiltIn: true,
      createdAt: now,
    };
  }),
  // Disclaimers
  {
    id: 'tpl-disc-01',
    name: 'Disclaimer 01',
    category: 'Disclaimer',
    tags: ['Disclaimer'],
    description: 'Standard corporate confidentiality notice.',
    html: `<p style="font-family:Arial,sans-serif;font-size:7.5pt;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:8px;"><b>CONFIDENTIALITY NOTICE:</b> ${STANDARD_DISCLAIMER}</p>`,
    plainText: `CONFIDENTIALITY NOTICE: ${STANDARD_DISCLAIMER}`,
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-disc-02',
    name: 'Disclaimer 02',
    category: 'Disclaimer',
    tags: ['Disclaimer'],
    description: 'GDPR & Data Protection compliance statement.',
    html: `<p style="font-family:Arial,sans-serif;font-size:7.5pt;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:8px;"><b>DATA PROTECTION:</b> {Company} processes personal data in accordance with GDPR and applicable privacy laws. To contact our Data Protection Officer, reply to {E-mail} or visit {Web page}.</p>`,
    plainText: 'DATA PROTECTION: {Company} processes personal data in accordance with GDPR.',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-disc-03',
    name: 'Disclaimer 03',
    category: 'Disclaimer',
    tags: ['Disclaimer'],
    description: 'Environmental responsibility notice.',
    html: `<p style="font-family:Arial,sans-serif;font-size:8pt;color:#15803d;padding-top:6px;">&#127793; Please consider the environment before printing this email. Save paper, save trees.</p>`,
    plainText: 'Please consider the environment before printing this email.',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-disc-04',
    name: 'Disclaimer 04',
    category: 'Disclaimer',
    tags: ['Disclaimer'],
    description: 'Financial / legal non-binding disclaimer.',
    html: `<p style="font-family:Arial,sans-serif;font-size:7.5pt;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:8px;">Nothing in this message constitutes binding contractual advice or an official commitment on behalf of {Company} unless confirmed in a signed agreement.</p>`,
    plainText: 'Nothing in this message constitutes binding contractual advice on behalf of {Company}.',
    isBuiltIn: true,
    createdAt: now,
  },
  // Auto replies
  {
    id: 'tpl-auto-01',
    name: 'Auto reply 01',
    category: 'Auto reply',
    tags: ['Auto reply'],
    description: 'Out of office notification with backup contact.',
    html: `<div style="font-family:Arial,sans-serif;font-size:10pt;color:#1f2937;line-height:1.5;"><p>Hello,</p><p>Thank you for your email. I am currently out of the office with limited access to email until <b>{Future date}</b>.</p><p>For urgent matters, please contact our team at <a href="mailto:support@northwind.io" style="color:#2563eb;">support@northwind.io</a>.</p><p>Best regards,<br/><b>{First name} {Last name}</b><br/>{Title}, {Company}</p></div>`,
    plainText: 'Hello,\nThank you for your email. I am currently out of the office until {Future date}.\nBest regards,\n{First name} {Last name}',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-auto-02',
    name: 'Auto reply 02',
    category: 'Auto reply',
    tags: ['Auto reply'],
    description: 'Customer Support ticket confirmation auto-response.',
    html: `<div style="font-family:Arial,sans-serif;font-size:10pt;color:#1f2937;line-height:1.5;"><p>Hi there,</p><p>We have received your message regarding <b>"{Message subject}"</b>. A support specialist at {Company} will review your request and respond within 4 business hours.</p><p>Thank you for reaching out,<br/><b>{Company} Customer Experience Team</b></p></div>`,
    plainText: 'Hi there,\nWe received your message regarding "{Message subject}". We will respond shortly.',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-auto-03',
    name: 'Auto reply 03',
    category: 'Auto reply',
    tags: ['Auto reply'],
    description: 'Company holiday closure notice.',
    html: `<div style="font-family:Arial,sans-serif;font-size:10pt;color:#1f2937;line-height:1.5;"><p>Season's Greetings,</p><p>{Company} offices are currently closed for the holiday break and will reopen on the next business day.</p><p>Warm wishes,<br/>{First name} {Last name}</p></div>`,
    plainText: 'Season\'s Greetings,\n{Company} offices are currently closed for the holiday break.',
    isBuiltIn: true,
    createdAt: now,
  },
  {
    id: 'tpl-auto-04',
    name: 'Auto reply 04',
    category: 'Auto reply',
    tags: ['Auto reply'],
    description: 'Sales & Partnership inquiry routing reply.',
    html: `<div style="font-family:Arial,sans-serif;font-size:10pt;color:#1f2937;line-height:1.5;"><p>Hello,</p><p>Thank you for contacting {Company} Sales! An account executive will reach out shortly. If you'd like to pick a time immediately, feel free to <a href="https://calendly.com" style="color:#2563eb;">book a 15-minute discovery call</a>.</p><p>Best,<br/>{First name} {Last name}</p></div>`,
    plainText: 'Thank you for contacting {Company} Sales! Book a call: https://calendly.com',
    isBuiltIn: true,
    createdAt: now,
  },
];
