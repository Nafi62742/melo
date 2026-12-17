# MELO — How to Activate Gmail Invoice Sending (Step-by-Step)

The email invoice system is built and wired into checkout: after the server saves an order, `POST /api/orders` sends the invoice from [`order-invoice.ts`](../../../src/core/server/order-invoice.ts) using the saved order (so the prices are always the server's). It is **inactive by default** (`ENABLE_EMAIL_INVOICES=false`), so nothing is sent and nothing breaks until you finish the steps below.

> [!NOTE]
> **Password reset uses the same Gmail settings.** Customers who tap "Forgot password?" get a reset link from [`password-reset.ts`](../../../src/core/server/password-reset.ts) as soon as `GMAIL_USER` and `GMAIL_APP_PASSWORD` are set; it does not need `ENABLE_EMAIL_INVOICES`. Without them the forgot-password form tells customers to message on WhatsApp instead. Only accounts with an email address can reset by email.

> This uses **Gmail SMTP via `nodemailer`**, not Resend. The Resend approach in [`FREE_EMAIL_INVOICE_AND_SOCIAL_PLAN.md`](../../archive/melo/FREE_EMAIL_INVOICE_AND_SOCIAL_PLAN.md) was a plan and is not in the code. Gmail allows roughly 500 emails a day.

Whenever you are ready to activate automated invoice delivery for customers, follow these 3 simple steps:

---

## Step 1: Create a Google App Password (2 Minutes)

Google requires an **App Password** (16 characters) instead of your regular Gmail account password:

1. Open your Google Account at [myaccount.google.com/security](https://myaccount.google.com/security).
2. Ensure **2-Step Verification** is turned ON.
3. In the search box at the top, type **`App passwords`** (or go to **Security → 2-Step Verification → App passwords**).
4. For **App Name**, enter: `MELO Store` → Click **Create**.
5. Google will display a 16-character code (e.g. `abcd efgh ijkl mnop`). **Copy this code**.

---

## Step 2: Add Keys to `.env.local`

Create (or open) `.env.local` in the project root and add:

```env
# Activate the Email Invoice System
ENABLE_EMAIL_INVOICES=true

# Your Store's Gmail Address
GMAIL_USER=your_store_email@gmail.com

# The 16-character App Password generated in Step 1
GMAIL_APP_PASSWORD=abcd efgh ijkl mnop

# (Optional) Personal email where you want a copy of every customer invoice
STORE_NOTIFICATION_EMAIL=your_personal_email@gmail.com
```

> [!NOTE]
> When deploying on Vercel, add the same variables (`ENABLE_EMAIL_INVOICES`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and optionally `STORE_NOTIFICATION_EMAIL`) under **Vercel Project Settings → Environment Variables**, then redeploy.

---

## Step 3: Test an Order

1. Start your local server (`npm run dev`) or test on your Vercel deployment.
2. Add an item to your bag and go to `/checkout`.
3. Enter your email in the optional **Email Address** field.
4. Place the order.
5. Check your Gmail inbox: you will receive the luxury, branded HTML receipt with order reference (`MELO-XXXXXX`), item breakdown, and delivery details.

---

## How It Works Behind the Scenes
- **Sender:** [`src/core/server/order-invoice.ts`](../../../src/core/server/order-invoice.ts), called by `/api/orders`
- **HTML Template:** [`src/core/emails/invoice-template.ts`](../../../src/core/emails/invoice-template.ts)
- **Recipients:**
  - If the customer entered an email, the invoice goes to them and a BCC copy goes to `STORE_NOTIFICATION_EMAIL` (or `GMAIL_USER` if that is not set).
  - If the customer left email blank, the invoice goes to `STORE_NOTIFICATION_EMAIL` / `GMAIL_USER` instead, so you still get a copy of every order.
- **Sender:** `"MELO Orders" <GMAIL_USER>`, subject `Order Confirmed: MELO-XXXXXX — MELO Bangladesh`.
- **Safety Guard:** If `ENABLE_EMAIL_INVOICES` is not `true` or the Gmail credentials are missing, the endpoint returns `{ active: false }` without sending. The call is fire-and-forget, so checkout never waits on it or fails because of it.
- **Manual orders** created in `/admin` do not send an invoice.
- **WhatsApp support link:** the template hardcodes `wa.me/8801522111036`. It does not read the Chat & URLs setting, so edit [`invoice-template.ts`](../../../src/core/emails/invoice-template.ts) if the store number changes.
