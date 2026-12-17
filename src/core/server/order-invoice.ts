/**
 * Order invoice email via Gmail SMTP (`mailer.ts`). Sent by `/api/orders` right after the server
 * saved an order, so it always shows the server's prices and can't be used to email anyone else.
 * Inactive unless `ENABLE_EMAIL_INVOICES=true`, `GMAIL_USER` and `GMAIL_APP_PASSWORD` are set
 * (see docs/setup/channels/GMAIL_INVOICE_SETUP.md). Never throws. Server-only.
 */
import { Order } from '@/core/models/order.model';
import { generateInvoiceHtml } from '@/core/emails/invoice-template';
import { isMailConfigured, mailSender, sendMail } from './mailer';

export async function sendOrderInvoice(order: Order): Promise<void> {
  if (process.env.ENABLE_EMAIL_INVOICES !== 'true' || !isMailConfigured()) return;

  const customerEmail = order.customer.email?.trim();
  const adminEmail = process.env.STORE_NOTIFICATION_EMAIL || mailSender();
  try {
    await sendMail({
      fromName: 'MELO Orders',
      to: customerEmail || adminEmail,
      bcc: customerEmail ? adminEmail : undefined,
      subject: `Order Confirmed: ${order.orderNumber} — MELO Bangladesh`,
      html: generateInvoiceHtml(order),
    });
  } catch (err) {
    console.error('[orders] Invoice email failed:', err instanceof Error ? err.message : err);
  }
}
