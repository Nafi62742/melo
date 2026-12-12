/**
 * Order invoice email via Gmail SMTP (`nodemailer`). Sent by `/api/orders` right after the server
 * saved an order, so it always shows the server's prices and can't be used to email anyone else.
 * Inactive unless `ENABLE_EMAIL_INVOICES=true`, `GMAIL_USER` and `GMAIL_APP_PASSWORD` are set
 * (see docs/setup/channels/GMAIL_INVOICE_SETUP.md). Never throws. Server-only.
 */
import { Order } from '@/core/models/order.model';
import { generateInvoiceHtml } from '@/core/emails/invoice-template';

export async function sendOrderInvoice(order: Order): Promise<void> {
  const gmailUser = process.env.GMAIL_USER;
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;
  if (process.env.ENABLE_EMAIL_INVOICES !== 'true' || !gmailUser || !gmailAppPassword) return;

  const customerEmail = order.customer.email?.trim();
  const adminEmail = process.env.STORE_NOTIFICATION_EMAIL || gmailUser;
  try {
    const { default: nodemailer } = await import('nodemailer');
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: gmailUser, pass: gmailAppPassword } });
    await transporter.sendMail({
      from: `"MELO Orders" <${gmailUser}>`,
      to: customerEmail || adminEmail,
      bcc: customerEmail ? adminEmail : undefined,
      subject: `Order Confirmed: ${order.orderNumber} — MELO Bangladesh`,
      html: generateInvoiceHtml(order),
    });
  } catch (err) {
    console.error('[orders] Invoice email failed:', err instanceof Error ? err.message : err);
  }
}
