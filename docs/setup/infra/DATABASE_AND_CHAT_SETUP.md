# MELO — Database, Manual bKash, Admin Login & Chat Setup

The store runs without a database (it uses the built-in catalogue plus browser `localStorage`). Connect Supabase when you want products, orders, and customers shared across devices. See [`ARCHITECTURE.md`](../../reference/ARCHITECTURE.md#4-data-strategy-local-first-with-supabase-sync) for how the sync works.

---

## 1. Create & Connect the Supabase Database (≈5 minutes)

1. **Create a free Supabase project** at [supabase.com](https://supabase.com) (for example `melo-store`, region **Singapore `ap-southeast-1`**).
2. **Run the SQL scripts** in **SQL Editor → New Query**, one at a time, **in this order**:

   | # | File | What it creates |
   | :--- | :--- | :--- |
   | 1 | [`supabase/sql/01_schema.sql`](../../../supabase/sql/01_schema.sql) | `admins` (+ default admin), `product_types` (+ 3 seed types), `products`, base `orders`, `store_links` (+ seed links), RLS policies |
   | 2 | [`supabase/sql/02_customers_and_tracking.sql`](../../../supabase/sql/02_customers_and_tracking.sql) | `customers` table, tracking/courier columns on `orders`, lookup indexes, a demo customer |
   | 3 | [`supabase/sql/03_store_content.sql`](../../../supabase/sql/03_store_content.sql) | `store_content` table with the default homepage hero |
   | 4 | [`supabase/sql/04_lock_admins.sql`](../../../supabase/sql/04_lock_admins.sql) | Removes public access to `admins`. Needed on databases created before this change; safe to re-run. Requires `SUPABASE_SERVICE_ROLE_KEY` on the server for admin sign-in |
   | — | [`supabase/sql/legacy/product_types.sql`](../../../supabase/sql/legacy/product_types.sql) | **Only for older databases**: adds `product_types` and swaps the old `products.category` CHECK for a foreign key. Not needed on a fresh project |
   | — | [`supabase/sql/legacy/store_links.sql`](../../../supabase/sql/legacy/store_links.sql) | **Only if** `store_links` is missing. Already included in `01_schema.sql` |

   > [!WARNING]
   > `schema.sql` is meant to be run **once**. Its `CREATE POLICY` statements fail if they already exist. The other scripts are safe to re-run.

3. **Add your keys to `.env.local`.** Copy [`.env.example`](../../../.env.example) to `.env.local` and paste the **Project URL** and **`anon` `public` key** from **Supabase → Project Settings → API**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

   # Server-only: used by /api/orders, /api/customer/* and /api/admin/*.
   # Admin sign-in needs it once the admins table is locked.
   # Never prefix this with NEXT_PUBLIC_ and never commit it.
   SUPABASE_SERVICE_ROLE_KEY=

   # Optional, server-only: signs the admin and customer session cookies. When empty, a key
   # derived from SUPABASE_SERVICE_ROLE_KEY is used, so you can leave it out.
   SESSION_SECRET=
   ```
   Restart `npm run dev` after changing env vars.
4. **Seed the products.** Sign in at **`/admin`** and click **Sync to DB** in the top bar (it is on every admin page). This pushes all 54 starter products, the product types, and the store links to Supabase.
   * Alternatively, import [`supabase/csv/imports/supabase_product_types_import.csv`](../../../supabase/csv/imports/supabase_product_types_import.csv) and then [`supabase/csv/imports/supabase_products_import.csv`](../../../supabase/csv/imports/supabase_products_import.csv) through **Supabase → Table Editor → Import data** (product types first, because of the foreign key).
5. **Manage products live** with **Add New Piece**, the **Edit** button on any product row, or **Import CSV**.

---

## 2. Admin Login (`/admin`)

`/admin` is a public URL protected by a login screen in [`AdminLogin`](../../../src/features/admin/components/admin-login.tsx). The password is checked on the server by `POST /api/admin/login` against `public.admins`, which then sets a signed, httpOnly session cookie (needs `SESSION_SECRET` in production). The default administrator is seeded by `01_schema.sql`:

* **Admin ID (Email):** `melo@gmail.com`
* **Password:** `hippo#aurora`

Extra admins can be added as rows in `public.admins` (type the password as plain text; it is replaced with a hash at that admin's first sign-in).

> [!CAUTION]
> This default password is public in the repository: **change it** in **Table Editor → `admins`** right after setup. With no database configured (local development only), the server accepts this default login so the panel can be opened offline. The signed-in state is still a browser flag, so treat the admin panel as **not fully secure** until session cookies land. Details are in [`ARCHITECTURE.md` → Known Issues](../../reference/ARCHITECTURE.md#12-known-issues--security-notes).

---

## 3. Manual bKash `TrxID` Workflow

1. **Set your bKash number.** In **`/admin` → Orders & bKash**, use the **bKash collection number** field to set the number customers pay to. (Default: `NEXT_PUBLIC_BKASH_NUMBER` in `.env.local`.) The number is stored in the admin's browser.
2. **Customer checkout ([`CheckoutFeature`](../../../src/features/checkout/checkout.feature.tsx)):**
   * The customer sees the bKash number with a **Copy Number** button and the exact total (`৳`) to send.
   * After paying in their bKash app they enter the **bKash Transaction ID (`TrxID`)** (required, max 15 characters) and, optionally, the sender's phone number.
   * The order is saved with `status: 'pending'` and `paymentStatus: 'pending'`.
   * Customers can also add or correct a TrxID later from **`/account`**.
3. **Verify in `/admin`:**
   * Unverified bKash payments appear in the notification bell and in **Orders & bKash** (`/admin/orders` opens this section directly).
   * Compare the submitted **TrxID** and sender number with your bKash app.
   * Change the payment dropdown from **Check TrxID (Pending)** to **Verified ✓** (or **Failed / Unpaid ✗**), then move the order status to `Confirmed` → `Dispatched` (add the courier and tracking number) → `Delivered`.

The other payment option at checkout is **Cash on Delivery**, which adds a ৳10 COD handling fee. Card payment exists in the code but is hidden (`SHOW_CARD_PAYMENT = false`).

---

## 4. Floating WhatsApp & Messenger Chat Widget

Implemented in [`ChatWidget`](../../../src/shared/chat-widget/chat-widget.component.tsx) and mounted in [`RootLayout`](../../../src/app/layout.tsx). Clicking the bottom-right button opens **MELO Concierge** with **WhatsApp** and **Messenger** buttons.

The URLs come from the `store_links` table, editable in **`/admin` → Storefront → Chat & URLs** (sidebar). Until those are set, the defaults come from `.env.local`:

```env
NEXT_PUBLIC_WHATSAPP_NUMBER=88017XXXXXXXX
NEXT_PUBLIC_MESSENGER_USERNAME=your_facebook_page_username
```

Full social setup: [`SOCIAL_AND_WHATSAPP_SETUP.md`](../channels/SOCIAL_AND_WHATSAPP_SETUP.md).
