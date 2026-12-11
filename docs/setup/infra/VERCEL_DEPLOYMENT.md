# MELO — Vercel Hosting & Deployment Guide

This guide walks through deploying the MELO online store to **Vercel** on the 100% free Hobby tier, specifically configured to **only deploy when you push or merge to the `live` branch**.

---

## 🌟 What's Pre-Configured in the Codebase

1. **`vercel.json`**:
   * Pre-configured with edge CDN caching for all product images (`/products/*` cached for 1 year as `immutable`). If you replace a photo, give the new file a **new name**; otherwise returning visitors keep seeing the old one.
   * Production security headers: `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, and `Referrer-Policy`.
   * `cleanUrls: true` and an explicit `npm run build` build command.
2. **`next.config.ts`**:
   * `images.unoptimized: true`: images are served as-is. Product photos are already pre-converted to WebP by `npm run convert-images`, so the Vercel image optimizer is not used (and the `formats` setting has no effect).
   * The Turbopack loader for Tailwind CSS v4 (`@tailwindcss/turbopack`).
3. **`@vercel/analytics`** is mounted in the root layout, so page views appear in the Vercel **Analytics** tab once you enable it there.

---

## 🔒 Setup: Deploy ONLY on the `live` Branch

To ensure Vercel only deploys when you push or merge into the `live` branch (and completely ignores all other branches):

### Step 1: Create and Push the `live` Branch on GitHub
> The `live` branch already exists on `origin`, so skip this step unless you are setting up a fresh repository.

Run these commands in your project terminal:
```bash
# 1. Create and switch to the 'live' branch
git checkout -b live

# 2. Push the 'live' branch to GitHub
git push -u origin live
```

---

### Step 2: Set the Production Branch to `live` in Vercel
1. Go to your [Vercel Dashboard](https://vercel.com/dashboard) and select your **melo** project.
2. Click on **Settings** (top navigation tab) → **Git** (left sidebar).
3. Find the **Production Branch** section.
4. Change the branch name from `main` to **`live`**.
5. Click **Save**.

---

### Step 3: Tell Vercel to IGNORE All Other Branches
By default, Vercel builds "Preview Deployments" for every branch. To make sure Vercel **ONLY builds when changes hit `live`**:

1. In the same **Settings** → **Git** page, scroll down to **Ignored Build Step**.
2. Select **Custom**.
3. Paste the following command into the box:
   ```bash
   if [ "$VERCEL_GIT_COMMIT_REF" != "live" ]; then exit 0; else exit 1; fi
   ```
   *(How this works: in Vercel, `exit 0` tells Vercel to skip/ignore the build; `exit 1` tells Vercel to proceed. This guarantees that only commits to `live` trigger a build).*
4. Click **Save**.

---

## 🚀 Daily Workflow: How to Release Updates

The repository uses three long-lived branches:

| Branch | Purpose | Deploys? |
| :--- | :--- | :--- |
| `dev` | Day-to-day development | No |
| `main` | Stable, reviewed code | No |
| `live` | What customers see | **Yes**, production |

1. **Do your development work on `dev` (or a feature branch), then merge into `main`:**
   * Test your changes locally (`npm run dev`, `npx jest <file>`, `npm run lint`, `npm run build`).
   * Pushing to `dev` or `main` will **NOT** trigger a deployment.
2. **When you are ready to publish live to customers:**
   ```bash
   # Switch to live branch
   git checkout live

   # Merge your latest work from main
   git merge main

   # Push to live (this automatically triggers the Vercel production deployment)
   git push origin live
   ```
   Within 30–45 seconds, your updates will be live on your production URL!

---

## 🔑 Environment Variables on Vercel

`.env.local` is git-ignored and never uploaded. Add the variables you use under **Settings → Environment Variables** (scope: **Production**), then redeploy:

| Variable | Needed for |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Live database |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional: server-side order inserts in `/api/orders` |
| `NEXT_PUBLIC_SITE_URL` | Correct social-share (Open Graph) URLs once you have a custom domain |
| `NEXT_PUBLIC_BKASH_NUMBER`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_MESSENGER_USERNAME` | Default payment and chat links |
| `ENABLE_EMAIL_INVOICES`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `STORE_NOTIFICATION_EMAIL` | Email invoices (see [`GMAIL_INVOICE_SETUP.md`](../channels/GMAIL_INVOICE_SETUP.md)) |

> [!IMPORTANT]
> `NEXT_PUBLIC_*` values are baked in at **build time**, so changing them requires a new deployment.

The full list with descriptions is in [`ARCHITECTURE.md`](../../reference/ARCHITECTURE.md#10-environment-variables).

---

## 🖥️ Deploying from the CLI (optional)

`package.json` includes Vercel CLI shortcuts (needs `npx vercel login` once):

```bash
npm run deploy         # preview deployment of your current local files
npm run deploy:prod    # production deployment, bypassing the live-branch flow
```

Prefer the `live` branch flow for production so that what is deployed always matches a commit.

---

## 🌐 Connecting a Custom Domain (e.g. `melobd.com`)

1. Go to your project on the [Vercel Dashboard](https://vercel.com/dashboard).
2. Navigate to **Settings** → **Domains**.
3. Type your domain name (e.g., `melobd.com`) and click **Add**.
4. Set the domain to point to your **Production Branch (`live`)**.
5. Copy the DNS records (`A` record pointing to `76.76.21.21` or a `CNAME`) into your registrar (Namecheap, Cloudflare, etc.).
6. Vercel automatically provisions a free SSL certificate (HTTPS) within 5 minutes.
7. Set `NEXT_PUBLIC_SITE_URL=https://yourdomain.com` in Vercel and redeploy so share previews use the new domain.
