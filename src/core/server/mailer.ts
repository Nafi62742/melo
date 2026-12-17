/**
 * Sends email through Gmail SMTP (`nodemailer`) for order invoices and password-reset links.
 * Needs `GMAIL_USER` and `GMAIL_APP_PASSWORD` (a Gmail app password, not the account password);
 * see docs/setup/channels/GMAIL_INVOICE_SETUP.md. Server-only.
 */

/** True when the Gmail settings are present, so email can be sent. */
export function isMailConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

/** The address emails come from (and the store's own inbox when no other is set). */
export const mailSender = (): string => process.env.GMAIL_USER || '';

export interface MailMessage {
  to: string;
  bcc?: string;
  subject: string;
  html: string;
  text?: string;
  /** Shown as the sender's name, e.g. "MELO Orders". */
  fromName?: string;
}

/** Sends one email. Throws when email is not configured or Gmail refuses it. */
export async function sendMail(message: MailMessage): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error('Email is not configured (GMAIL_USER / GMAIL_APP_PASSWORD)');
  const { default: nodemailer } = await import('nodemailer');
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: `"${message.fromName ?? 'MELO'}" <${user}>`,
    to: message.to,
    bcc: message.bcc,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
}
