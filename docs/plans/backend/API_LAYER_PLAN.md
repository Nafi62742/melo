# MELO — Server API Layer Plan (closing the open database)

> [!NOTE]
> **Status (2026-12-09): started.** Done: `POST /api/customer/register` and `POST /api/customer/login` with server-side password hashing (decision "Password hashing": **hash now**). They use scrypt from Node's built-in `crypto` instead of `bcryptjs`, so no new package was needed (`src/core/server/passwords.ts`). There is no session cookie yet: the signed-in profile is still kept in `localStorage`. **2026-12-12:** `POST /api/admin/login` is done (`src/core/server/admin-auth.ts`, section 5.4): the password is checked on the server and the fallback credentials are gone from the browser bundle. Unlike 5.4, the fallback is accepted only when no database is configured, so a changed table password fully retires it. `supabase/sql/04_lock_admins.sql` locks the `admins` table only (run it after this deploy). **2026-12-12 (later):** session cookies are done: `src/core/server/session.ts` (HMAC-SHA256 with `SESSION_SECRET`, httpOnly `melo_admin_session` / `melo_customer_session`, 7 days), `guards.ts` (`requireAdmin`, `requireCustomer`) and `supabase-admin.ts` (the shared server database helper; no `server-only` package was added). Routes: `/api/admin/logout`, `/api/admin/session`, `/api/customer/logout`, `/api/customer/me`; admin and customer login/register set the cookie and clear the other role's. The dashboard checks `/api/admin/session` on load. Without `SESSION_SECRET`, production refuses admin sign-in; local development uses a built-in secret. **2026-12-12 (admin routes):** every admin route in 5.2 is done, behind `requireAdmin` (`src/core/server/admin-data.ts` checks each column against a fixed list; `admin-route.ts` is the shared wrapper). Extra route: `POST /api/admin/products/[id]/stock` (compare-and-set on the server). `GET /api/admin/orders` and `/customers` read page by page instead of taking `?page=`, so the dashboard did not need to change. The dashboard's repositories call these routes. Dual-use calls stay on the public key until the customer phase: checkout's stock change and customer-link, the account page's order read, the TrxID update and customer upserts from checkout. Not started: `/api/customer/orders`, `/api/customer/orders/[id]/trx`, `/api/orders/track`, tightening `POST /api/orders`, and the lock-down SQL for the remaining tables.
> This is the detailed version of Phase 1 in [DATABASE_OPTIMIZATION_PLAN.md](./DATABASE_OPTIMIZATION_PLAN.md) (sections 3.1–3.4).

**Who this is for:** whoever builds and deploys this change, and the store owner, who has to do a few steps in Supabase and Vercel.

---

## 1. The problem in one paragraph

The site's browser code talks straight to Supabase using `NEXT_PUBLIC_SUPABASE_ANON_KEY`. That key is in the JavaScript every visitor downloads. Because the database rules (RLS policies) allow everything, anyone who copies the key can:
- read every customer's phone number, address and password,
- read the admin password,
- change prices and stock,
- delete data.

The database can't simply be locked, because checkout, sign-in and the admin all write to it from the browser today. Locking it would break them.

## 2. The fix

Move every **private** read and every write to API routes that run on Vercel's servers. Once the browser no longer needs those permissions, lock the database so the public key can only read the catalogue.

```
Today:   Browser ──(public key)──▶ Supabase                       anyone can do anything

After:   Browser ──(public key, read-only)──▶ Supabase            products, types, links, homepage content
         Browser ──▶ /api/... on Vercel ──(secret key)──▶ Supabase    everything else, after checking who is asking
```

| Who | Can do after the change |
| :--- | :--- |
| Browser with the public key | Read `products`, `product_types`, active `store_links`, `store_content`. Nothing else |
| API routes with `SUPABASE_SERVICE_ROLE_KEY` | Everything, but only after checking the admin or customer session |

**The database structure does not change.** The routes read and write the same tables and columns. The only database step is replacing the open policies (step 6 of the rollout), and that happens **after** the new code is live.

---

## 3. Decisions

| Decision | Choice | Notes |
| :--- | :--- | :--- |
| How sign-in works | **Signed httpOnly cookies + bcrypt** | Smallest change: keeps the current sign-in screens and adds no new service or SMS cost. Supabase Auth can replace it later |
| Admin fallback login (`melo@gmail.com` / `hippo#aurora`) | **Keep it for now, but move it into the server login route** | It keeps working, but disappears from the browser bundle. Remove it once the `admins` table login is confirmed working. The password is in git history, so change it when convenient |
| Password hashing | **Open: hash now, or later** | See 5.3. Hashing now is safer; hashing later makes rolling back easier |

---

## 4. Prerequisites (owner)

| # | Step | Status |
| :--- | :--- | :--- |
| 1 | `SUPABASE_SERVICE_ROLE_KEY` added in Vercel (Production + Preview) | ✅ Done |
| 2 | `SESSION_SECRET` (output of `openssl rand -base64 32`) added in Vercel (Production + Preview) | ✅ Done |
| 3 | Redeploy once if the variables were added after the latest deployment (Vercel only gives variables to new deployments) | Check |
| 4 | In Supabase → Table editor → `admins`: make sure your admin row exists and set a **new** password | Before the new code goes live |
| 5 | Optional: a second free Supabase project for testing, with its keys in a local `.env.local`, so testing never creates fake orders in the live store | Optional |

Neither secret may ever have a `NEXT_PUBLIC_` prefix, be committed, or be pasted into chats or tickets.

---

## 5. Design

### 5.1 New server-only helpers

| File | Purpose |
| :--- | :--- |
| `src/core/server/supabase-admin.ts` | `fetch` wrapper for `/rest/v1/...` using `SUPABASE_SERVICE_ROLE_KEY`. Starts with `import 'server-only'`, so the build fails if browser code ever imports it |
| `src/core/server/session.ts` | Create and verify signed cookies with `SESSION_SECRET` (HMAC-SHA256 via `node:crypto`, no extra dependency). Two cookies: `melo_admin_session` and `melo_customer_session`. Both `httpOnly`, `secure` in production, `sameSite: 'lax'`, about 7-day expiry |
| `src/core/server/passwords.ts` | `hashPassword()` / `verifyPassword()` with `bcryptjs`, including the plain-text upgrade described in 5.3 |
| `src/core/server/guards.ts` | `requireAdmin(request)` and `requireCustomer(request)`: read the cookie and return 401 if it is missing or invalid |

New dependencies: `bcryptjs` and `server-only`.

### 5.2 Routes and what they replace

Seven repository files in `src/core/repositories/` call Supabase directly today. Each private call moves to a route; each public read stays as it is.

**Admin** (all require `requireAdmin`)

| Route | Replaces |
| :--- | :--- |
| `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/session` | `admin.repository.verifyCredentialsInDb` and the hardcoded check; the `localStorage` session flag |
| `POST /api/admin/products` (single or batch upsert), `DELETE /api/admin/products/[id]` | `product.repository.upsertInDb`, `upsertBatchInDb`, `deleteFromDb` |
| `POST /api/admin/product-types`, `DELETE /api/admin/product-types/[slug]` | `product-type.repository.upsertInDb`, `upsertBatchInDb`, `deleteFromDb` |
| `POST /api/admin/store-links`, `DELETE /api/admin/store-links/[key]` | `store-link.repository.upsertInDb`, `upsertBatchInDb`, `deleteFromDb` |
| `PUT /api/admin/store-content` | `store-content.repository.saveToDb` |
| `GET /api/admin/orders?status=&q=&page=` | `order.repository.fetchAllFromDb` (admin use). Paginated, which also removes the 1,000-row cap |
| `PATCH /api/admin/orders/[id]` (status, payment status, tracking, customer link) | `order.repository.updateStatusInDb`, `updatePaymentStatusInDb`, `updateTrackingInDb`, `updateCustomerIdInDb` |
| `GET /api/admin/customers?q=&page=` | `customer.repository.fetchAllFromDb` |

**Customer** (`requireCustomer` unless noted)

| Route | Replaces |
| :--- | :--- |
| `POST /api/customer/register` (public) | `customer.repository.upsertInDb` from registration. Hashes the password |
| `POST /api/customer/login` (public), `POST /api/customer/logout` | `customer.repository.findByCredentialsInDb` (the `?password=eq.` query) |
| `GET /api/customer/me` | Reading the signed-in profile |
| `GET /api/customer/orders` | `order.repository.fetchAllFromDb` on the account page, which today downloads **every** order. Returns only this customer's orders |
| `PATCH /api/customer/orders/[id]/trx` | `order.repository.updateTrxIdInDb` (customer adds a bKash TrxID later) |

**Orders** (public)

| Route | Replaces |
| :--- | :--- |
| `GET /api/orders/track?orderNumber=&phone=` | Order tracking on the account page. Needs **both** values, so order numbers can't be guessed |
| `POST /api/orders` (existing, tightened) | Checkout insert. Re-prices every line from the `products` table, recalculates fees and total, and lowers stock on the server. Customer stats (`total_orders`, `total_spent`, saved TrxIDs) are updated here too, instead of from the browser |

**Stays in the browser** (public key, read-only): `product.repository.fetchAllFromDb`, `fetchBySlugFromDb`, `fetchAllSlugsFromDb`, `product-type.repository.fetchAllFromDb`, `store-link.repository.fetchAllFromDb`, `store-content.repository.fetchFromDb`.

Every route validates and trims its input (the length limits in today's `/api/orders` are a good template). Every route returns only the columns the screen needs: never `password`, and never other customers' data.

### 5.3 Passwords

- **New and changed passwords** are stored as bcrypt hashes (cost 10–12).
- **Existing plain-text passwords** are upgraded when each person next signs in:
  1. If the stored value is not a bcrypt hash, compare it as plain text.
  2. If it matches, store `hash(password)` straight away.
  3. Nobody has to reset their password.
- **Rollback caveat:** once someone has signed in through the new code, their stored password is a hash, and the old browser code (which compares plain text) can't sign them in. If easy rollback matters more, ship the routes with plain-text comparison on the server first, and switch hashing on in a later deploy.

### 5.4 Admin fallback login

`POST /api/admin/login` checks, in order:
1. The `admins` table, with the password check from 5.3.
2. The existing fallback credentials, now defined **only** in this server route.

The constants are removed from `src/core/repositories/admin.repository.ts`, so they no longer ship to the browser. To retire the fallback later, delete step 2 once the table login is confirmed.

### 5.5 Browser changes

- **Repositories:** the files above call `/api/...` with `fetch` instead of `${supabaseClient.baseUrl}/rest/v1/...`. Service and component APIs stay the same, so most screens don't change.
- **Admin auth:** `admin.service` asks `GET /api/admin/session` instead of reading the `localStorage` flag. Signing out calls `POST /api/admin/logout`.
- **Account page:** uses `/api/customer/orders` and `/api/orders/track` instead of `orderService.syncFromDatabase()`.
- **`.env.example`:** gets empty `SUPABASE_SERVICE_ROLE_KEY=` and `SESSION_SECRET=` lines, with a "server only" comment.

---

## 6. Rollout

| # | Step | Who | Site impact |
| :--- | :--- | :--- | :--- |
| 1 | Build the helpers, routes and repository changes (section 5). `tsc`, lint and tests pass | Developer | None until deployed |
| 2 | Test against a separate Supabase project locally, or on a Vercel **Preview** deployment | Developer + owner | None |
| 3 | Prerequisite 4: admin row with a new password | Owner | None |
| 4 | Deploy to production | Owner | Site now uses the routes. **The database is still open at this point** |
| 5 | Check on the live site: checkout (bKash and COD), customer register/sign-in, account page order list and tracking, admin sign-in, editing a product, changing an order status, Chat & URLs, Homepage content | Owner | — |
| 6 | Run the lock-down SQL ([DATABASE_OPTIMIZATION_PLAN.md §3.1](./DATABASE_OPTIMIZATION_PLAN.md#31-lock-down-row-level-security)) in the Supabase SQL editor. Do this soon after step 5 | Owner | **Database closed** to the public key |
| 7 | Verify (section 7), then re-check step 5 quickly | Owner | — |

Do step 6 only after step 5 passes. If step 6 runs while the old code is live, checkout, sign-in and the admin stop working.

## 7. Verification after locking

Run these with the **public** key, as an attacker would:

```bash
SUPABASE_URL="https://<project>.supabase.co"
ANON_KEY="<NEXT_PUBLIC_SUPABASE_ANON_KEY>"

curl -s "$SUPABASE_URL/rest/v1/customers?select=*" -H "apikey: $ANON_KEY"   # expect []
curl -s "$SUPABASE_URL/rest/v1/admins?select=*"    -H "apikey: $ANON_KEY"   # expect []
curl -s "$SUPABASE_URL/rest/v1/orders?select=*"    -H "apikey: $ANON_KEY"   # expect []
curl -s -X PATCH "$SUPABASE_URL/rest/v1/products?id=eq.<some-id>" \
  -H "apikey: $ANON_KEY" -H "Content-Type: application/json" \
  -H "Prefer: return=representation" -d '{"stock":0}'                       # expect [] (nothing changed)
curl -s "$SUPABASE_URL/rest/v1/products?select=id&limit=1" -H "apikey: $ANON_KEY"  # expect one product (catalogue still readable)
```

Then run Supabase's **Security Advisor** (Dashboard → Advisors). It should no longer report permissive policies on these tables.

## 8. Rolling back

| Situation | What to do |
| :--- | :--- |
| A problem after step 4, before step 6 | Redeploy the previous version in Vercel. The database is unchanged, so the old code works. Caveat: anyone whose password was upgraded to a hash can't sign in on the old code (see 5.3) |
| A problem after step 6 | Fix forward if you can. To reopen temporarily, re-create the old policies from `supabase/sql/01_schema.sql` and `supabase/sql/02_customers_and_tracking.sql`, but that reopens the security hole |

## 9. Effort

About **2–3 days** of development for section 5 and testing. Owner steps total under an hour.

## 10. After this

These are separate changes from [DATABASE_OPTIMIZATION_PLAN.md](./DATABASE_OPTIMIZATION_PLAN.md) that build on these routes:
- the `place_order` transaction (§3.3),
- unique bKash TrxIDs (§3.5),
- migrations and generated types (§4.1),
- `order_items` (§5.2),
- server-cached catalogue reads (§5.4).
