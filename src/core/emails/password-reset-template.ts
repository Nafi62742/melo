/**
 * Password-reset email (HTML and plain text), in the language the customer was using.
 * Inline styles only, since email apps ignore stylesheets.
 */
import type { TranslationType } from '../i18n/en';
import { fill } from '../i18n/fill';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Builds the reset email for `name` with the one-time `link`. */
export function generatePasswordResetEmail(
  t: TranslationType,
  { name, link, minutes }: { name: string; link: string; minutes: number },
): { subject: string; html: string; text: string } {
  const e = t.resetEmail;
  const greeting = fill(e.greeting, { name });
  const body = fill(e.body, { minutes });
  const safeLink = escapeHtml(link);

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f4f1;font-family:Arial,Helvetica,sans-serif;color:#1f1d1a">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
    <div style="font-size:22px;font-weight:700;letter-spacing:3px;margin-bottom:20px">MELO</div>
    <p style="margin:0 0 12px;font-size:15px">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6">${escapeHtml(body)}</p>
    <a href="${safeLink}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;font-size:15px">${escapeHtml(e.button)}</a>
    <p style="margin:24px 0 6px;font-size:13px;color:#6b665f">${escapeHtml(e.fallback)}</p>
    <p style="margin:0 0 20px;font-size:13px;word-break:break-all"><a href="${safeLink}" style="color:#1f1d1a">${safeLink}</a></p>
    <p style="margin:0;font-size:13px;color:#6b665f;line-height:1.5">${escapeHtml(e.ignore)}</p>
  </div>
</body></html>`;

  const text = [greeting, '', body, '', link, '', e.ignore].join('\n');
  return { subject: e.subject, html, text };
}
