/**
 * Converts a rendered HTML email signature or body into clean, structured plain text
 * suitable for MIME multipart/alternative plain-text parts and plain-text email clients.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  let text = html;

  // Replace common block/table boundaries with newlines or spaces
  text = text.replace(/<\s*br\s*\/?>/gi, '\n');
  text = text.replace(/<\/\s*(p|div|tr|li|h[1-6])\s*>/gi, '\n');
  text = text.replace(/<\/\s*td\s*>/gi, '  ');
  text = text.replace(/<a[^>]*href=["']mailto:([^"']+)["'][^>]*>(.*?)<\/a>/gi, '$2 ($1)');
  text = text.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, (_m, href: string, label: string) => {
    const cleanLabel = label.replace(/<[^>]+>/g, '').trim();
    if (!cleanLabel || cleanLabel === href) return href;
    return `${cleanLabel} (${href})`;
  });
  text = text.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, (_m, alt: string) =>
    alt ? `[${alt}]` : ''
  );

  // Strip remaining HTML tags
  text = text.replace(/<[^>]+>/g, '');

  // Decode common HTML entities
  const entities: Record<string, string> = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&middot;': '·',
    '&bull;': '•',
    '&mdash;': '—',
    '&rarr;': '→',
    '&#127793;': '🌱',
  };
  for (const [ent, val] of Object.entries(entities)) {
    text = text.replaceAll(ent, val);
  }

  // Collapse excessive whitespace per line and excessive blank lines
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
