export interface InlineAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  cid: string;
}

/**
 * Extracts embedded data:image/... URIs into MIME CID attachments so email clients
 * render logos, banners, QR codes, and user photos without "Download pictures" prompts.
 */
export function extractInlineDataUris(html: string): {
  htmlWithCids: string;
  attachments: InlineAttachment[];
} {
  const attachments: InlineAttachment[] = [];
  let counter = 0;

  const htmlWithCids = html.replace(
    /src=["'](data:image\/([a-zA-Z0-9+.-]+)(?:;charset=[^;,"']*)?;(base64|utf8),([^"']+))["']/gi,
    (_full, _uri: string, mimeSub: string, encoding: string, payload: string) => {
      counter += 1;
      const cid = `zedtwo-img-${counter}@signatures.local`;
      const ext = mimeSub.toLowerCase().includes('svg')
        ? 'svg'
        : mimeSub.toLowerCase().includes('jpeg')
        ? 'jpg'
        : mimeSub.toLowerCase().split('+')[0] || 'png';
      const contentType = `image/${mimeSub}`;
      const buf =
        encoding.toLowerCase() === 'base64'
          ? Buffer.from(payload, 'base64')
          : Buffer.from(decodeURIComponent(payload), 'utf8');

      attachments.push({
        filename: `signature-asset-${counter}.${ext}`,
        content: buf,
        contentType,
        cid,
      });

      return `src="cid:${cid}"`;
    }
  );

  return { htmlWithCids, attachments };
}

export function buildEmlDocument(params: {
  fromName: string;
  fromEmail: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}): string {
  const boundary = `----=_Part_${Date.now()}`;
  const altBoundary = `----=_Alt_${Date.now()}`;
  const { htmlWithCids, attachments } = extractInlineDataUris(params.html);

  const lines = [
    `From: "${params.fromName}" <${params.fromEmail}>`,
    `To: ${params.to.join(', ')}`,
    `Subject: ${params.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/related; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="utf-8"`,
    `Content-Transfer-Encoding: 8bit`,
    '',
    params.text,
    '',
    `--${altBoundary}`,
    `Content-Type: text/html; charset="utf-8"`,
    `Content-Transfer-Encoding: 8bit`,
    '',
    `<!doctype html><html><body>${htmlWithCids}</body></html>`,
    '',
    `--${altBoundary}--`,
  ];

  for (const att of attachments) {
    lines.push(
      `--${boundary}`,
      `Content-Type: ${att.contentType}; name="${att.filename}"`,
      `Content-Transfer-Encoding: base64`,
      `Content-ID: <${att.cid}>`,
      `Content-Disposition: inline; filename="${att.filename}"`,
      '',
      att.content.toString('base64').replace(/(.{76})/g, '$1\r\n'),
      ''
    );
  }

  lines.push(`--${boundary}--`);
  return lines.join('\r\n');
}
