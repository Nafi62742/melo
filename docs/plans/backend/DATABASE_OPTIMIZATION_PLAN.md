# MELO — Database Improvement & Optimization Plan

> [!NOTE]
> **Status (2026-12-06): proposed. Nothing in this plan has been applied to the database yet.**
> Written after reviewing `supabase/*.sql`, `src/core/repositories/*`, `src/app/api/orders/route.ts` and the pages that read from Supabase. Test every SQL change in a separate Supabase project (or a branch) before running it on production.

**Who this is for:** whoever maintains the MELO Supabase project and the Next.js code that talks to it.

---

## 1. Summary

The schema is simple and works for a small catalogue, but it has **security gaps that matter as soon as real customers use the site**, and some design choices that will slow down or break as orders grow.

The five changes that matter most, in order:

| # | Change | Why |
| :--- | :--- | :--- |
| 1 | **Lock down Row Level Security** and move every write and every private read behind server routes | Anyone holding the public anon key (it ships in the browser bundle) can read every customer's phone, address and **password**, read the admin password, change product prices and stock, and delete data |
| 2 | **Stop the account page from downloading every order** | It fetches the full `orders` table into each visitor's browser and filters by phone there. Every customer can see every other customer's orders |
| 3 | **Place orders in one database transaction** (`place_order` function) | Stock checks, price and total calculation and stock deduction currently happen in the browser, so two people can buy the last unit and a customer can submit any total |
| 4 | **Hash passwords** (or move to Supabase Auth) | Customer and admin passwords are stored and compared in plain text, via `?password=eq.…` in the URL |
| 5 | **Use migrations as the single source of truth** | `orders` is defined twice with different constraints; `store_links` allows different categories than the app sends; there is no record of what has been run |

Everything else (indexes, pagination, normalising order items, caching storefront reads) is covered in sections 4–6 and is cheap once the five above are done.

---

## 2. How the database is used today

- **Local-first.** Each browser keeps its own copy of products, orders, customers and settings in `localStorage` and pushes changes to Supabase through the PostgREST API (see [ARCHITECTURE.md §4](../../reference/ARCHITECTURE.md#4-data-strategy-local-first-with-supabase-sync)).
- **Anon key for almost everything.** Every repository calls `/rest/v1/...` from the browser with `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Only `POST /api/orders` runs on the server, with `SUPABASE_SERVICE_ROLE_KEY` when it is set.
- **Tables:** `admins`, `product_types`, `products`, `orders`, `customers`, `store_links`, `store_content`. Products and orders use quoted camelCase columns (`"priceBDT"`); customers and settings use snake_case.

| Who reads what | Query | Problem |
| :--- | :--- | :--- |
| Home, catalogue, product pages | `products?select=*` from the browser, on every visit | Every visitor downloads the full table; no shared cache |
| Account page (order tracking, "My orders") | `orders?select=*&order=createdAt.desc` then filters in the browser | Downloads **every customer's orders**. Privacy leak and gets slower with every order |
| Admin | `orders?select=*`, `customers?select=*` with no limit | Supabase returns at most 1,000 rows by default, so after 1,000 orders the admin silently stops seeing older ones |
| Customer and admin login | `customers?phone=eq.X&password=eq.Y` | Plain-text passwords in the URL and in the table |

---

## 3. Priority 0 — Security & privacy (do first)

### 3.1 Lock down Row Level Security

Today every table has `USING (true) WITH CHECK (true)` for `FOR ALL`, so the anon role can select, insert, update and delete anything, including `admins` and `customers`.

**Target:**

| Table | Anon (browser) | Server (service role) |
| :--- | :--- | :--- |
| `products`, `product_types` | Read only | Full |
| `store_links` | Read active rows only | Full |
| `store_content` | Read only | Full |
| `orders`, `customers`, `admins` | **No access** | Full |

The service role bypasses RLS, so once the browser no longer writes directly, "no policy" means "no access" for the anon key.

```sql
-- Remove the open policies (names as created by the current SQL files)
drop policy if exists "Allow admin login verification"           on public.admins;
drop policy if exists "Admin can manage product types"            on public.product_types;
drop policy if exists "Allow admin upsert products"               on public.products;
drop policy if exists "Allow public insert orders"                on public.orders;
drop policy if exists "Allow admin read/update orders"            on public.orders;
drop policy if exists "Allow public read and admin manage orders" on public.orders;
drop policy if exists "Allow customer registration and login"     on public.customers;
drop policy if exists "Allow insert and update store links"       on public.store_links;
drop policy if exists "Allow insert and update store content"     on public.store_content;

-- Keep (or recreate) read-only catalogue policies
drop policy if exists "Public can read store links" on public.store_links;
create policy "Public can read active store links"
  on public.store_links for select to anon, authenticated
  using (is_active);

-- products, product_types and store_content keep their existing "... read ..." SELECT policies.
-- orders, customers and admins end up with RLS enabled and no policies, which denies the anon role.
```

> [!WARNING]
> Apply this **only after** the code changes in 3.2–3.4 are deployed. Otherwise checkout, the admin and login stop working, because they currently write from the browser.

**Code changes this needs** (detailed in [API_LAYER_PLAN.md](./API_LAYER_PLAN.md)):
- Admin writes (products, stock, types, links, content, order status) go through server routes (`/api/admin/...`) that check the admin session and use the service role key.
- Order placement goes through `POST /api/orders` → `place_order` (3.3).
- Order tracking and "My orders" go through server routes (3.2).

### 3.2 Order tracking without downloading every order

Replace `orderService.syncFromDatabase()` on the account page with two server routes:

| Route | Input | Returns |
| :--- | :--- | :--- |
| `GET /api/orders/track` | `orderNumber` **and** `phone` | That one order, or 404. Requiring both stops people guessing order numbers |
| `GET /api/orders/mine` | Signed-in customer session | That customer's orders, newest first, paginated |

Both select only the columns the page shows (no cost prices, no other customers).

### 3.3 Place orders in a single transaction

Today checkout trusts the browser for prices and totals, then lowers stock with a separate request. Since 2026-12-07 that request is a compare-and-set on `stock` alone (it used to overwrite the whole product row), so lost updates are fixed in code. Overselling remains: two buyers of the last unit can both place an order, because the stock check and the order insert are not one transaction.

Move it into one Postgres function, called only by `POST /api/orders` with the service role key:

```sql
create or replace function public.place_order(p_order jsonb)
returns table (order_id text, order_number text, order_total integer)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_line      record;
  v_product   public.products%rowtype;
  v_subtotal  integer := 0;
  v_zone      text := p_order->>'deliveryZone';
  v_method    text := p_order->>'paymentMethod';
  v_delivery  integer;
  v_cod_fee   integer;
  v_id        text := 'ord-' || replace(gen_random_uuid()::text, '-', '');
  v_number    text;
begin
  if v_zone not in ('inside_dhaka', 'outside_dhaka') then raise exception 'INVALID_ZONE'; end if;
  if v_method not in ('bkash', 'cod') then raise exception 'INVALID_PAYMENT_METHOD'; end if;

  -- 1. Lock each product row, check stock, and price the order from the database
  for v_line in
    select value->>'productId' as product_id, (value->>'quantity')::int as qty
    from jsonb_array_elements(p_order->'items')
  loop
    if v_line.qty is null or v_line.qty < 1 then raise exception 'INVALID_QUANTITY'; end if;

    select * into v_product from public.products where id = v_line.product_id for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND:%', v_line.product_id; end if;
    if v_product.stock < v_line.qty then raise exception 'OUT_OF_STOCK:%', v_product.id; end if;

    v_subtotal := v_subtotal + v_product."priceBDT" * v_line.qty;
  end loop;

  -- 2. Fees: same rules as the storefront (free delivery from ৳1,500, ৳10 COD fee)
  v_delivery := case when v_subtotal >= 1500 then 0
                     when v_zone = 'inside_dhaka' then 60 else 120 end;
  v_cod_fee  := case when v_method = 'cod' then 10 else 0 end;

  -- 3. Order number, retried on the (very unlikely) chance of a clash
  loop
    v_number := 'MELO-' || to_char(now() at time zone 'Asia/Dhaka', 'YYMMDD') || '-'
                || substr(translate(upper(encode(gen_random_bytes(12), 'base64')), '+/=01OIL', ''), 1, 5);
    exit when not exists (select 1 from public.orders where "orderNumber" = v_number);
  end loop;

  -- 4. Insert the order and its lines, then lower stock (still inside the same transaction)
  insert into public.orders (id, "orderNumber", customer, items, subtotal, "deliveryFee", total,
                             "paymentMethod", "trxId", "bkashSenderNumber", "deliveryZone",
                             "customerPhone", "customerName", "deliveryAddress", "orderSource")
  -- `items` stays '[]' once the app reads order_items; during the switch-over, also write the old JSON
  values (v_id, v_number, p_order->'customer', '[]'::jsonb, v_subtotal, v_delivery,
          v_subtotal + v_delivery + v_cod_fee, v_method,
          nullif(upper(p_order->>'trxId'), ''), nullif(p_order->>'bkashSenderNumber', ''), v_zone,
          p_order->'customer'->>'phone', p_order->'customer'->>'fullName',
          p_order->'customer'->>'address', 'website');

  insert into public.order_items (order_id, product_id, product_name, image_url, unit_price, quantity)
  select v_id, p.id, p.name, p."imageUrl", p."priceBDT", (l.value->>'quantity')::int
  from jsonb_array_elements(p_order->'items') l
  join public.products p on p.id = l.value->>'productId';

  update public.products p
  set stock = p.stock - (l.value->>'quantity')::int
  from jsonb_array_elements(p_order->'items') l
  where p.id = l.value->>'productId';

  return query select v_id, v_number, v_subtotal + v_delivery + v_cod_fee;
end;
$$;

revoke all on function public.place_order(jsonb) from public, anon, authenticated;
```

This is a sketch: it assumes the `order_items` table from 5.2 and the `pgcrypto` extension (installed in the `extensions` schema by default on Supabase) for `gen_random_bytes`. The server route maps `OUT_OF_STOCK:<id>` to a friendly "sold out" message. The browser then shows what the server returned instead of its own numbers.

> The checkout already re-checks the bag against the catalogue before it submits (added 2026-12-06), and order numbers already use the `MELO-YYMMDD-XXXXX` format (`src/core/utils/order-number.util.ts`). Those are browser-side safety nets; this function is the real fix.

### 3.4 Passwords

- `admins.password` and `customers.password` are plain text and compared with `?password=eq.…` in the URL, so they also end up in request logs.
- The default admin password is committed in `schema.sql`. **Change it in the database now**, whatever else you decide.

**Option A — Supabase Auth (recommended).**
- Customers sign in with phone + password or email + password through Supabase Auth.
- Admins are Auth users listed in an `admins` table keyed by `auth.users.id`.
- RLS can then use `auth.uid()`, for example "a customer can read their own orders".

**Option B — keep custom tables, but hash.**
- Store `crypt(password, gen_salt('bf'))` with `pgcrypto`.
- Check passwords in a `security definer` function (`customer_login(phone, password)`) called from a server route.
- Never select the password column back to the browser.

Either way, existing plain-text passwords need a one-time migration. For example, hash them in place with `update ... set password = crypt(password, gen_salt('bf'))` and switch the login check at the same time.

### 3.5 One bKash transaction, one order

Nothing stops the same TrxID being entered for two orders. A unique index blocks the reuse:

```sql
-- First check for existing duplicates, which would make the index fail:
select upper("trxId"), count(*) from public.orders
where "trxId" is not null group by 1 having count(*) > 1;

create unique index if not exists idx_orders_trx_id_unique
  on public.orders (upper("trxId")) where "trxId" is not null;
```

---

## 4. Priority 1 — Correctness & integrity

### 4.1 One source of truth: migrations

**Problems today:**
- `orders` is created in both `schema.sql` (with `CHECK` constraints) and `customers_and_tracking.sql` (without them). The live table depends on which file ran first.
- `store_links` allows `chat | social | other`. The admin form used to offer a `footer` option too, so saving a footer link failed the check and the link only existed in one browser. The option was removed on 2026-12-06.
- `schema.sql` cannot be re-run, because `CREATE POLICY` has no `DROP POLICY IF EXISTS`.
- Nothing records which scripts have run on which project.

**Plan:**
1. Install the Supabase CLI and run `supabase init`, then `supabase db pull` to capture the **live** schema as the first migration (`supabase/migrations/<timestamp>_baseline.sql`).
2. From then on, every change is a new migration file, reviewed in git and applied with `supabase db push`.
3. Move seed data (demo customer, default store links, homepage content) into `supabase/seed.sql`. It runs on local and dev databases only, never on production.
4. Generate TypeScript types with `supabase gen types typescript --linked > src/core/models/database.types.ts`. Map them to the app models so a renamed column fails `tsc` instead of failing silently at runtime.
5. Keep the old `supabase/*.sql` files under `supabase/legacy/` for reference, and say so in [DATABASE_AND_CHAT_SETUP.md](../../setup/infra/DATABASE_AND_CHAT_SETUP.md).

### 4.2 Constraints the data should never break

```sql
alter table public.products
  add constraint products_stock_nonnegative check (stock >= 0) not valid,
  add constraint products_price_nonnegative check ("priceBDT" >= 0) not valid,
  add constraint products_original_price_valid
    check ("originalPriceBDT" is null or "originalPriceBDT" >= "priceBDT") not valid;

alter table public.orders
  add constraint orders_delivery_zone_valid check ("deliveryZone" in ('inside_dhaka', 'outside_dhaka')) not valid,
  add constraint orders_source_valid check ("orderSource" in ('website', 'whatsapp', 'messenger')) not valid,
  add constraint orders_amounts_valid check (subtotal >= 0 and "deliveryFee" >= 0 and total >= subtotal) not valid;

alter table public.customers
  add constraint customers_delivery_zone_valid check (delivery_zone in ('inside_dhaka', 'outside_dhaka')) not valid,
  add constraint customers_phone_format check (phone ~ '^(\+?880|0)1[3-9][0-9]{8}$') not valid;

-- Re-add the status / payment CHECKs that only schema.sql has, so both setups end up the same
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')) not valid;
```

`not valid` adds the rule for new rows without scanning old ones. Run `alter table ... validate constraint ...` after checking the existing data passes.

Also:
- **Case-insensitive emails:** `create unique index on public.customers (lower(email)) where email is not null;`, and drop the case-sensitive `UNIQUE` on `email`. Today `A@x.com` and `a@x.com` can both register.
- **Fill in `orders."customerId"`** for old orders by matching `"customerPhone"`, so customer history no longer depends on phone-number matching.

### 4.3 `updated_at` that updates itself

`customers.updated_at` and `store_*.updated_at` are only changed when the app remembers to. `products` and `orders` have no `updated_at` at all, which makes "what changed since…" questions and incremental syncs impossible.

```sql
create extension if not exists moddatetime schema extensions;

alter table public.products add column if not exists updated_at timestamptz not null default now();
alter table public.orders   add column if not exists updated_at timestamptz not null default now();

create trigger set_updated_at before update on public.products
  for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.orders
  for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.customers
  for each row execute function extensions.moddatetime(updated_at);
```

### 4.4 Customer totals the browser keeps in sync

`customers.total_orders`, `total_spent` and `saved_trx_ids` are updated by the browser after each order. They drift whenever an order is cancelled, edited, placed from another device, or the request fails. Work them out from `orders` instead:

```sql
create or replace view public.customer_stats as
select c.id,
       count(o.id) filter (where o.status <> 'cancelled')                   as total_orders,
       coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0)     as total_spent,
       max(o."createdAt")                                                   as last_order_at
from public.customers c
left join public.orders o on o."customerId" = c.id
group by c.id;
```

Then drop the three columns once nothing reads them. Saved TrxIDs are already on each order.

### 4.5 Never lose an order silently

If the insert fails today (network, constraint, RLS), the order exists only in the customer's browser and the admin never sees it. Once orders go through `POST /api/orders` → `place_order`:
- The confirmation screen is shown **only after** the server confirms the insert.
- On failure the customer sees an error with a "try again" button. The bag is not cleared.

---

## 5. Priority 2 — Performance & scale

### 5.1 Indexes

| Change | Reason |
| :--- | :--- |
| Drop `idx_orders_order_number` | Duplicates the index that `UNIQUE ("orderNumber")` already creates |
| Drop `idx_customers_phone_unique` | Duplicates `UNIQUE (phone)` |
| Replace `idx_orders_customer_phone` with `("customerPhone", "createdAt" desc)` | Serves "this customer's orders, newest first" in one index scan |
| Add `("createdAt" desc)` on `orders` | The admin list and every sync order by `createdAt` |
| Replace `idx_orders_status` with a partial index on open orders | `status` has five values; a full index on it is rarely chosen. The admin mostly asks for pending/confirmed orders |
| Add `(category)` on `products` | Foreign key column. Speeds up category pages and the `ON DELETE RESTRICT` check |
| Add `idx_orders_trx_id_unique` | See 3.5 |

```sql
drop index if exists public.idx_orders_order_number;
drop index if exists public.idx_customers_phone_unique;
drop index if exists public.idx_orders_customer_phone;
drop index if exists public.idx_orders_status;

create index if not exists idx_orders_created_at     on public.orders ("createdAt" desc);
create index if not exists idx_orders_phone_created  on public.orders ("customerPhone", "createdAt" desc);
create index if not exists idx_orders_open           on public.orders ("createdAt" desc)
  where status in ('pending', 'confirmed');
create index if not exists idx_products_category     on public.products (category);
```

Once the admin can search thousands of orders, add `pg_trgm` GIN indexes on `"orderNumber"`, `"customerPhone"` and `"customerName"` for fast `ILIKE '%…%'` search. Not needed yet.

### 5.2 Store order lines in their own table

`orders.items` holds the **full product object** for each line: description, all image URLs, tags, cost price and stock. That makes every order row large, copies cost prices into data customers can read today, and means sales-by-product reports must download every order.

```sql
create table if not exists public.order_items (
  id           bigint generated always as identity primary key,
  order_id     text    not null references public.orders(id) on delete cascade,
  product_id   text    references public.products(id) on delete set null,
  product_name text    not null,
  image_url    text,
  unit_price   integer not null check (unit_price >= 0),
  quantity     integer not null check (quantity > 0)
);
create index if not exists idx_order_items_order   on public.order_items (order_id);
create index if not exists idx_order_items_product on public.order_items (product_id);
```

This keeps the snapshot that matters (name, image and price at the time of sale), keeps `product_id` for reports, and lets the Profit & Analytics page use SQL (5.5).

**Migration:**
1. Backfill from `orders.items` with `jsonb_array_elements`.
2. Have the app read `order_items`.
3. Stop writing `items`.
4. Drop the column after a few weeks.

### 5.3 Paginate and select only what the screen needs

- **Admin orders and customers:** request pages with `Range: 0-49` (PostgREST) or `limit`/`offset`, newest first. For long lists use keyset pagination on (`createdAt`, `id`). This also removes the silent 1,000-row cap.
- **Column lists instead of `select=*`:** the order list needs about ten columns, not the `customer` and `items` JSON.
- **Server-side filtering:** filter status tabs and search with `status=eq.pending` and `or=(orderNumber.ilike.*x*,customerPhone.ilike.*x*)` in the query, rather than in the browser.

### 5.4 Cache storefront reads on the server

Home, catalogue and product pages each fetch the full `products` table from the browser on every visit. Read it in Server Components instead, with Next's data cache:

```ts
// e.g. src/core/repositories/product.server.ts
export async function getCatalogue() {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/products?select=id,slug,name,category,"categoryName","priceBDT","originalPriceBDT",stock,"imageUrl","isNew","isFeatured"&order=id.asc`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}` },
    next: { revalidate: 300, tags: ['products'] },
  });
  return res.json();
}
```

Admin write routes then call `revalidateTag('products')` so changes appear straight away.

**Result:**
- One database read per five minutes, shared by all visitors.
- Product HTML is rendered on the server, which is better for SEO and first paint.
- Cost prices are no longer sent to every visitor.

Check the Next 16 docs in `node_modules/next/dist/docs/` for the exact caching API before implementing; it changed in recent versions.

### 5.5 Analytics in SQL

The Profit & Analytics page downloads every order and adds them up in the browser. A view or function such as `sales_by_category(p_from timestamptz, p_to timestamptz)` over `order_items` returns a few rows instead.

### 5.6 Retire the local-first copy, gradually

`localStorage` as the main copy means each browser has its own version of the catalogue and the orders. The admin must click **Sync to DB** to push everything, and two admins on two devices overwrite each other.

**Order of retirement:**
1. Once 3.1–3.3 are in place, the database is the source of truth.
2. `localStorage` becomes a read cache: show cached data instantly, then refresh from the server.
3. **Sync to DB** becomes unnecessary for products, links and content (each edit is saved as it happens), so the button can go.

### 5.7 Naming

- `products."costPriceCNY"` holds a **taka** amount (see Known Issues in [ARCHITECTURE.md §12](../../reference/ARCHITECTURE.md#12-known-issues--security-notes)). Rename it to `cost_bdt` when you add generated types (4.1), so the name matches what it stores.
- Products and orders use quoted camelCase (`"priceBDT"`), while customers use snake_case. Pick snake_case for new columns and tables. The generated types plus a small mapper keep the app's camelCase models.

---

## 6. Priority 3 — Operations

| Item | Recommendation |
| :--- | :--- |
| **Backups** | Check what your plan includes under Dashboard → Database → Backups. The Free plan does not include point-in-time recovery or downloadable daily backups. Either way, add a weekly `pg_dump` (for example a scheduled GitHub Action using a read-only connection string) to private storage, and test a restore once |
| **Separate projects** | One Supabase project for development and testing, one for production. Seed data only goes to development |
| **Advisors** | Run Supabase's *Security Advisor* and *Performance Advisor* (Dashboard → Advisors) after each phase. They flag open RLS policies, missing indexes on foreign keys and unused indexes |
| **Monitoring** | Check *Database → Query performance* monthly for slow queries once traffic grows |
| **Secrets** | `SUPABASE_SERVICE_ROLE_KEY` must only exist in server environment variables (Vercel), never with a `NEXT_PUBLIC_` prefix |

---

## 7. Rollout

Each phase leaves the site working. Do them in order.

### Phase 0 — Today (under an hour, no code changes)
- [ ] Change the admin password in the `admins` table (the current one is in git).
- [ ] Run the duplicate-TrxID check, then create `idx_orders_trx_id_unique` (3.5).
- [ ] Apply the index changes in 5.1.
- [ ] Run the Security and Performance Advisors and note the findings.
- [ ] Take a manual backup with `pg_dump` (`supabase db dump` with the CLI) before changing anything.

### Phase 1 — Security (about 2–4 days)
Step-by-step version: [API_LAYER_PLAN.md](./API_LAYER_PLAN.md).

- [ ] Server routes: `/api/orders/track`, `/api/orders/mine`, and `/api/admin/*` for admin writes, using the service role key and an admin session check.
- [ ] Account page uses the new routes, so it no longer downloads every order.
- [ ] Hash passwords or move to Supabase Auth (3.4).
- [ ] Deploy, then apply the RLS lockdown (3.1).

### Phase 2 — Integrity (about 2–3 days)
- [ ] Supabase CLI baseline migration plus `seed.sql`; generated types (4.1).
- [ ] `order_items` table and backfill (5.2).
- [ ] `place_order` function, with checkout switched to it (3.3, 4.5).
- [ ] Constraints, `updated_at` triggers, `customer_stats` view (4.2–4.4).

### Phase 3 — Performance (about 2–3 days)
- [ ] Server-side cached catalogue reads (5.4).
- [ ] Paginated admin lists with server-side filters (5.3).
- [ ] SQL analytics (5.5).
- [ ] Start retiring the `localStorage` master copy (5.6).

### Phase 4 — Operations (ongoing)
- [ ] Weekly backups, separate dev project, periodic advisor checks (6).

---

## 8. Decisions needed from the owner

1. **Customer sign-in:** Supabase Auth with phone + password (no SMS cost), phone OTP (needs an SMS provider; costs per message in Bangladesh), or hashed passwords in the current tables?
2. **Guest checkout:** checkout currently requires an account. With server-side order tracking (order number + phone), guest checkout becomes safe to offer. Do you want it?
3. **Demo account:** the demo customer (`01700000000` / `melo1234`) is seeded into the production database by `customers_and_tracking.sql`. Remove it from production? Since 2026-12-06 the checkout only shows the quick demo sign-in in development.
4. **Admin users:** is one admin account enough, or do you need several logins with different permissions (for example, a packer who can change order status but not prices)?

---

## Appendix — Issues found during this review that are already fixed in code (2026-12-06)

| Issue | Fix |
| :--- | :--- |
| Order numbers (`MELO-` + 6 digits) could repeat, and the second order then failed the `UNIQUE` check and never reached the database | New `MELO-YYMMDD-XXXXX` generator shared by checkout and admin (`order-number.util.ts`) |
| Checkout posted every order to `/api/orders` twice | Duplicate request removed; `orderService.saveOrder()` does the insert |
| Checkout used the price and stock saved in the bag, which could be out of date | The bag is checked against the current catalogue before the order is created (`syncWithCatalogue`). Since 2026-12-07 the bag's products are reloaded from the database first (`refreshProductsFromDb`), on page open and on submit |
| Emails over 30 characters were rejected at checkout and on the account page, and truncated by `/api/orders` | Limit raised to 100 |
| Admin manual-order preview ignored free delivery from ৳1,500 | Preview now matches what is saved |
| Admin Chat & URLs offered a `footer` category the database rejects | Option removed |
| Saving a product (admin popup, price, featured, checkout stock, **Sync to DB**) sent the whole row, which put back stock and prices that had changed since the page loaded | Only changed fields are sent; stock changes use compare-and-set; Sync to DB keeps live stock (2026-12-07, no database change) |
| Failed product saves were silent while the admin showed "updated successfully" | Failed writes are queued and the admin shows a notice with **Retry now** (2026-12-07) |
