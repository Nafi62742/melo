# MELO — Customer Password Reset by Email (Plan)

> [!NOTE]
> **Status (2026-12-09): proposed, not started.** No code or database changes have been made for this.
> Builds on the server sign-in routes in [API_LAYER_PLAN.md](./API_LAYER_PLAN.md) (`/api/customer/register` and `/api/customer/login`, done 2026-12-09).

**Who this is for:** the store owner, who makes the decisions in §3 and the setup steps in §4, and whoever builds it.

---

## 1. What the customer sees

1. On the sign-in form, **"Forgot password?"** opens `/account/forgot-password`.
2. The customer enters the **email or mobile number** of their account and taps **Send reset link**.
3. The page always says: *"If an account with an email matches, we've sent a link. It works for 30 minutes."* It says the same whether or not an account exists, so nobody can use the form to find out who shops at MELO.
4. The email has one button, **Choose a new password**, linking to `/account/reset-password?token=…`.
5. On that page the customer types the new password twice. It must meet the same rules as registration (8–64 characters, a letter and a number). Then they are signed in and taken to their account.
6. A second short email confirms: *"Your MELO password was changed. If this wasn't you, contact us on WhatsApp."*

A link works **once**, expires after **30 minutes**, and any older unused links for that account stop working when a new one is requested or the password is changed.

## 2. The gap: customers without an email

Email is optional at registration, so many accounts only have a phone number. Email reset cannot help them. This plan handles that in three ways:

| Who | What happens |
| :--- | :--- |
| Account **has** an email | Reset link by email (this plan) |
| Account has **no** email | The forgot-password page says: *"No email on this account? Message us on WhatsApp and we'll help you reset it."* with the WhatsApp button from Chat & URLs |
| Staff helping that customer | Admin → Customers → **Create reset link** copies a one-time link (same token, same 30-minute limit) that staff paste into WhatsApp. Needs the server admin login from API_LAYER_PLAN first (§6, phase 2) |

To shrink the group without email over time:
- Change the registration hint to *"Recommended: lets you reset your password"*.
- Add **Add email** on the signed-in account page.

**SMS codes** would cover everyone but cost money per message in Bangladesh. Possible later; not part of this plan.

## 3. Decisions for the owner

| # | Decision | Recommended | Alternatives |
| :--- | :--- | :--- | :--- |
| 1 | **Who sends the email** | **Start with the Gmail account already set up for invoices** (`GMAIL_USER` + app password, `nodemailer` is already installed). No new account or cost. Gmail allows about 500 emails a day, which is plenty for resets | A transactional service (Resend, Brevo or Amazon SES). Better inbox delivery and statistics, but needs **a custom domain** (e.g. `melo.com.bd`) to verify the sender. Switch when you buy a domain; only one file changes (§5.4) |
| 2 | **Link lifetime** | 30 minutes | 15 minutes (safer), 60 minutes (easier for slow email) |
| 3 | **Allow the mobile number on the forgot-password form** | Yes: the email goes to the address saved on that account. Customers often remember their number, not which email they used | Email only |
| 4 | **Admin "Create reset link" for phone-only customers** | Yes, in phase 2 | WhatsApp only, with staff setting a temporary password by hand (not recommended: staff would know the password) |
| 5 | **Make email required at registration** | No. Keep it optional but recommended (§2) | Required: everyone can reset by email, but some customers would drop off at sign-up |

## 4. Setup steps (owner)

| # | Step | When |
| :--- | :--- | :--- |
| 1 | In Vercel, set `GMAIL_USER` and `GMAIL_APP_PASSWORD` if they are not already set (Google account → Security → App passwords). Server only: **never** with a `NEXT_PUBLIC_` prefix | Before go-live |
| 2 | Set `NEXT_PUBLIC_SITE_URL=https://melo-bd.vercel.app` (or your domain) in Vercel. Reset links are built from this value, never from the incoming request | Before go-live |
| 3 | Set `ENABLE_PASSWORD_RESET=true` in Vercel when ready. Until then the "Forgot password?" link is hidden | Go-live |
| 4 | Run the SQL in §5.1 in the Supabase SQL editor | Before go-live |
| 5 | Redeploy so the new variables are picked up | After 1–3 |

## 5. Design

### 5.1 Database: one new table

The token itself is never stored, only its SHA-256 hash. A leaked table can't be used to reset anyone's password.

```sql
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id  UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  requested_ip TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reset_tokens_customer ON public.password_reset_tokens (customer_id, created_at DESC);

-- No policies: only the server (service role key) can read or write this table.
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
```

Optional, for signing out other devices after a reset once session cookies exist (§5.5):

```sql
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
```

No other table changes. Rows older than 7 days can be deleted by a weekly cleanup (§5.6).

### 5.2 Server code

| File | Purpose |
| :--- | :--- |
| `src/core/server/reset-tokens.ts` | `createResetToken(customerId, ip)`: 32 random bytes (`crypto.randomBytes`), base64url. Stores `sha256(token)` with `expires_at = now + 30 min` and marks older unused tokens for that customer as used. `consumeResetToken(token)`: finds an unused, unexpired row by hash and marks it used in the same request (`PATCH … ?used_at=is.null`, so two tabs can't both use it) |
| `src/core/server/mailer.ts` | `sendMail({ to, subject, html, text })`. Gmail via `nodemailer` today; the only file to change when moving to Resend or SES |
| `src/core/emails/password-reset-template.ts` | Reset email and "password changed" email. Same look as `invoice-template.ts`, with a plain-text version for every email |
| `src/app/api/customer/password-reset/request/route.ts` | `POST { identifier }`, described below |
| `src/app/api/customer/password-reset/confirm/route.ts` | `POST { token, password }`, described below |

**`/request`**
1. Validate the identifier with `validateLoginId` (`customer-validation.util.ts`).
2. Look up the customer by email or phone (`customer-store.ts`).
3. If the account exists, has an email and is under the rate limit: create a token and send the email.
4. **Always** return the same `200 { ok: true }` after roughly the same delay, so the response doesn't reveal whether the account exists.

**`/confirm`**
1. Check the new password with `validateNewPassword`.
2. `consumeResetToken`. If the token is missing, used or expired, return `400` "This link has expired or was already used. Request a new one."
3. Save `hashPassword(password)` (`passwords.ts`) and set `password_changed_at`.
4. Send the "password changed" email.
5. Return the profile, the same shape as `/api/customer/login`, so the page can sign the customer in.

### 5.3 Abuse limits

Vercel functions keep no memory between requests, so the limits are counted from the tokens table:

| Limit | Value | Response |
| :--- | :--- | :--- |
| Reset emails per account | 3 per hour | Same generic `200` (no email sent) |
| Reset requests per IP address | 10 per hour | Same generic `200` |
| Wrong or expired tokens per IP | 20 per hour | `429` "Too many attempts. Try again later." |

These also keep the Gmail account from being flagged for sending too much.

### 5.4 The email

- **From:** `"MELO" <GMAIL_USER>`. **Subject:** "Reset your MELO password".
- **Content:**
  - The customer's first name.
  - One button.
  - The link written out in full as a fallback.
  - "This link works for 30 minutes and only once."
  - "Didn't ask for this? Ignore this email; your password stays the same."
- **Never include:** the password, the order history, or which device made the request.
- **Link:** `${NEXT_PUBLIC_SITE_URL}/account/reset-password?token=…`. Built from the environment variable, not the request's `Host` header, so a forged request can't send customers to another site.
- **Reset page:** sets `<meta name="referrer" content="no-referrer">` and removes the token from the address bar after reading it (`history.replaceState`), so it doesn't leak through links or browser history.

### 5.5 Browser code

| File | Change |
| :--- | :--- |
| `src/shared/customer-auth-form/customer-auth-form.component.tsx` | "Forgot password?" link under the password field in sign-in mode, shown when `NEXT_PUBLIC_PASSWORD_RESET_ENABLED` is true (a public on/off copy of the server flag) |
| `src/app/account/forgot-password/page.tsx` + feature | Identifier field, generic success message, WhatsApp help line for accounts without email (§2) |
| `src/app/account/reset-password/page.tsx` + feature | New password + confirm, show/hide, the same `FieldLabel` / `FieldMessage` pieces and rules. On success, signs in with the returned profile |
| `src/core/repositories/customer.repository.ts` | `requestPasswordReset(identifier)`, `confirmPasswordReset(token, password)` |
| `src/core/i18n/en.ts`, `bn.ts` | All new text in English and Bangla |

**Signing out other devices:**
- Today the signed-in profile lives in `localStorage`, so a reset cannot sign out a phone where someone else is signed in.
- Once the session cookies from API_LAYER_PLAN exist, each cookie stores the time it was issued. A cookie issued before `password_changed_at` is rejected.
- Until then, the "password changed" email is the warning.

### 5.6 Clean-up

A weekly Vercel Cron job (`/api/cron/cleanup-reset-tokens`, protected by `CRON_SECRET`) deletes tokens older than 7 days. Optional: the table stays tiny either way.

## 6. Phases and effort

| Phase | Scope | Effort |
| :--- | :--- | :--- |
| 1 | §5.1 table, §5.2 routes, §5.3 limits, §5.4 emails, §5.5 pages, EN + BN text, tests | About 1–1.5 days |
| 2 | Admin **Create reset link** (§2) and **Add email** on the account page. Needs the server admin login from API_LAYER_PLAN | About half a day after that |
| 3 (later) | Transactional email provider on a custom domain; sign out other devices after a reset once session cookies exist; SMS codes if wanted | — |

## 7. How to check it

- **Unit tests (jest):**
  - Token creation stores only the hash.
  - Expired, used and unknown tokens are refused.
  - A token can't be used twice.
  - Requesting a new link cancels older ones.
  - `/request` gives the same answer for existing and unknown accounts.
  - The rate limits apply.
  - Mailer calls are mocked.
- **Manual, on a Vercel Preview with a separate Supabase project:**
  - Register with your own email, request a reset, check that the email arrives (and isn't in spam), use the link, and sign in with the new password.
  - Try the same link again (refused), a link older than 30 minutes (refused), and a phone-only account (WhatsApp message, no email).
- **Never test against real customers' addresses on the live site.**

## 8. Depends on and affects

- **Depends on:**
  - `/api/customer/login` and `/register` and the server password hashing (done).
  - `SUPABASE_SERVICE_ROLE_KEY` in Vercel (done).
- **Works best after** the table lock-down in API_LAYER_PLAN step 6. Until then, anyone with the public key can still write `customers.password` directly, which no reset flow can prevent.
- **Docs to update when built:**
  - [ARCHITECTURE.md](../../reference/ARCHITECTURE.md): routes table, "Customer accounts and passwords", environment variables, database tables.
  - [DATABASE_AND_CHAT_SETUP.md](../../setup/infra/DATABASE_AND_CHAT_SETUP.md): the new SQL file in the run order.
