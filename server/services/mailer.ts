import nodemailer from 'nodemailer';
import type { SmtpConfig } from '../../src/types/models.ts';
import { buildEmlDocument, extractInlineDataUris } from './emlBuilder.ts';

export { buildEmlDocument, extractInlineDataUris };

export async function testSmtpConnection(smtp: SmtpConfig): Promise<{ ok: boolean; message: string }> {
  if (!smtp.host || !smtp.port) {
    return { ok: false, message: 'SMTP host and port are required.' };
  }
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  try {
    await transporter.verify();
    return { ok: true, message: `Connected successfully to ${smtp.host}:${smtp.port}` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'SMTP verification failed',
    };
  }
}

export async function sendViaSmtp(
  smtp: SmtpConfig,
  params: {
    fromName: string;
    fromEmail: string;
    to: string[];
    cc?: string[];
    subject: string;
    html: string;
    text: string;
  }
): Promise<{ messageId: string }> {
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });

  const { htmlWithCids, attachments } = extractInlineDataUris(params.html);
  const info = await transporter.sendMail({
    from: `"${params.fromName || smtp.fromName}" <${smtp.user || params.fromEmail || smtp.fromEmail}>`,
    replyTo: params.fromEmail,
    to: params.to.join(', '),
    cc: params.cc?.length ? params.cc.join(', ') : undefined,
    subject: params.subject,
    html: `<!doctype html><html><body style="margin:0;padding:12px;font-family:Arial,sans-serif;">${htmlWithCids}</body></html>`,
    text: params.text,
    attachments: attachments.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType,
      cid: a.cid,
    })),
  });

  return { messageId: info.messageId };
}
