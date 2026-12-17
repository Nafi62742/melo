# MELO — Architecture & Codebase Reference

The technical reference for the MELO storefront and admin dashboard as it exists in the code today. Setup guides live in the other files in this folder (see [`README.md`](../README.md)).

_Last reviewed against the code: 2026-12-06._

---

## 1. Stack

| Layer | Choice |
| :--- | :--- |
| Framework | **Next.js 16.4** (App Router, Turbopack) + **React 19.3** |
| Language | TypeScript 5 (strict, no `any`) |
| Styling | Tailwind CSS v4 (via `@tailwindcss/turbopack` loader in [`next.config.ts`](../../next.config.ts)) + custom utilities in [`globals.css`](../../src/app/globals.css) |
| Fonts | `Plus Jakarta Sans` for text (`--font-sans`) and headings (`--font-serif`, used by `.font-serif-display`: bold, tight letter-spacing), loaded in [`layout.tsx`](../../src/app/layout.tsx) |
| Shapes | Small corners only: 6px buttons, inputs and chips (`rounded-md`), 8px cards (`rounded-lg`), 12px large images and panels (`rounded-xl`). Buttons use `.boutique-btn-primary` / `.boutique-btn-outline` (normal case); section labels use `.eyebrow` |
| Icons | `lucide-react` |
| Database | Supabase (PostgreSQL), called directly over the **PostgREST REST API** with `fetch` — there is no `@supabase/supabase-js` dependency |
| Email | `nodemailer` over Gmail SMTP (`core/server/mailer.ts`): order invoices (off by default) and password-reset links |
| Analytics | `@vercel/analytics` |
| Images | `sharp` (dev-only) via [`scripts/convert-to-webp.mjs`](../../scripts/convert-to-webp.mjs) |
| Tests | Jest 30 (`next/jest`, `node` environment) |
| Hosting | Vercel (production deploys from the `live` branch) |

> [!IMPORTANT]
> This Next.js version has breaking changes from older releases. Read [`AGENTS.md`](../ai/AGENTS.md) and the bundled guides in `node_modules/next/dist/docs/` before changing routing, caching, or config.

---

## 2. Folder Layout

```
melo/
├── src/
│   ├── app/            # App Router routes — thin wrappers that mount a feature
│   ├── core/           # Models, data, repositories, services, i18n, utils, email templates
│   ├── features/       # Page-level feature modules (home, catalog, checkout, admin, …)
│   └── shared/         # Reusable UI components (navbar, footer, cart drawer, …)
├── supabase/           # SQL scripts + CSV import files
├── scripts/            # convert-to-webp.mjs (image pipeline)
├── Products/           # Raw source photos (JPG + iPhone HEIC) — input to the image script
├── public/             # Served assets: products/*.webp, slideshow/*.webp, icons, manifest
├── melo_icons_png/     # Master copies of the brand icons
├── scratch/            # One-off codemod scripts used during refactors (not part of the app)
└── docs/               # Documentation: reference/, setup/, plans/, archive/, ai/ (see docs/README.md)
```

### Layering rules

```
src/app  ──mounts──▶  src/features  ──uses──▶  src/shared
                            │                      │
                            └──────────┬───────────┘
                                       ▼
                   src/core/services  (domain logic, React contexts)
                                       ▼
                   src/core/repositories  (all I/O: Supabase REST + localStorage)
                                       ▼
                   src/core/models  +  src/core/data  (types + offline seed data)
```

- **Routes never contain logic.** Each `page.tsx` renders one `*Feature` component (and sets `metadata`).
- **Services never touch storage or the network directly.** They delegate to a repository.
- **Repositories** are the only place that calls `fetch` against Supabase or reads/writes `localStorage`.
- Barrel files (`index.ts`) exist for `models`, `services`, `repositories`, `data`, and `utils`.

---

## 3. Routes

| Route | Page file | Feature | Notes |
| :--- | :--- | :--- | :--- |
| `/` | [`app/page.tsx`](../../src/app/page.tsx) | `HomeFeature` | Hero copy and showcase pieces come from `storeContentService` |
| `/shop` | [`app/shop/page.tsx`](../../src/app/shop/page.tsx) | `CatalogFeature` | Supports `?category=<slug>` filtering |
| `/product/[slug]` | [`app/product/[slug]/page.tsx`](../../src/app/product/[slug]/page.tsx) | `ProductDetailFeature` | Server component: tries Supabase first, then falls back to the local catalogue. `generateStaticParams` pre-renders every slug |
| `/checkout` | [`app/checkout/page.tsx`](../../src/app/checkout/page.tsx) | `CheckoutFeature` | |
| `/account` | [`app/account/page.tsx`](../../src/app/account/page.tsx) | `AccountFeature` | Customer login/register + order tracking. Signed in: profile card (initials, mobile, address, order counts), order lookup, and "My orders". Each order card shows a 4-step tracker, courier link, items with total, and a bKash TrxID box that is hidden once payment is verified or the order is cancelled |
| `/admin` | [`app/admin/page.tsx`](../../src/app/admin/page.tsx) | `AdminClient` → `AdminFeature` | Opens on **Catalogue → Products → Stock** |
| `/admin/orders` | [`app/admin/orders/page.tsx`](../../src/app/admin/orders/page.tsx) | `AdminClient initialSection="orders"` | Opens on **Orders & bKash** |
| `POST /api/orders` | [`app/api/orders/route.ts`](../../src/app/api/orders/route.ts) | — | Customer checkout: recalculates prices and totals, takes stock and saves the order (`core/server/place-order.ts`) |
| `POST /api/customer/register` | [`app/api/customer/register/route.ts`](../../src/app/api/customer/register/route.ts) | — | Validates every field, hashes the password, refuses to take over an existing account. Returns the profile without the password |
| `POST /api/customer/login` | [`app/api/customer/login/route.ts`](../../src/app/api/customer/login/route.ts) | — | Phone or email + password, checked on the server. Upgrades an old plain-text password to a hash on success |
| `POST /api/admin/login` | [`app/api/admin/login/route.ts`](../../src/app/api/admin/login/route.ts) | — | Admin email + password, checked on the server against `public.admins` (`core/server/admin-auth.ts`). Upgrades an old plain-text password to a hash on success. The built-in `melo@gmail.com` login works only when no database is configured. On success sets the httpOnly `melo_admin_session` cookie and clears any customer session |
| `POST /api/admin/logout` | [`app/api/admin/logout/route.ts`](../../src/app/api/admin/logout/route.ts) | — | Expires the admin cookie |
| `GET /api/admin/session` | [`app/api/admin/session/route.ts`](../../src/app/api/admin/session/route.ts) | admin cookie | `{ admin: { email } }` or 401. The dashboard asks this on load |
| `POST /api/customer/password/forgot` | [`app/api/customer/password/forgot/route.ts`](../../src/app/api/customer/password/forgot/route.ts) | — | Email or phone → emails a reset link to the account's email (`core/server/password-reset.ts`). Same `{ sent: true }` answer whether or not an account matched; 429 within a minute of the last link. Needs `GMAIL_USER` + `GMAIL_APP_PASSWORD` (503 without them); in `npm run dev` without them the link is returned as `devLink` and logged instead |
| `POST /api/customer/password/reset` | [`app/api/customer/password/reset/route.ts`](../../src/app/api/customer/password/reset/route.ts) | reset token | `{ token, password }` → sets the new password and signs in. The token is signed (key derived from the session secret), lasts 30 minutes, and holds a fingerprint of the old password hash, so it works once and dies when the password changes. Page: `/account/reset-password?token=…` |
| `POST /api/customer/logout` | [`app/api/customer/logout/route.ts`](../../src/app/api/customer/logout/route.ts) | — | Expires the customer cookie |
| `POST /api/admin/products` | [`app/api/admin/products/route.ts`](../../src/app/api/admin/products/route.ts) | admin cookie | Insert or replace products by `id` (`{ products }`). Rows without `stock` keep the stored stock |
| `PATCH, DELETE /api/admin/products/[id]` | [`app/api/admin/products/[id]/route.ts`](../../src/app/api/admin/products/[id]/route.ts) | admin cookie | Change only the given columns (`{ fields }`), or delete |
| `POST /api/admin/products/[id]/stock` | [`app/api/admin/products/[id]/stock/route.ts`](../../src/app/api/admin/products/[id]/stock/route.ts) | admin cookie | Change stock by `{ delta }` with compare-and-set; never below 0 |
| `POST /api/admin/product-types` | [`app/api/admin/product-types/route.ts`](../../src/app/api/admin/product-types/route.ts) | admin cookie | Insert or replace product types by `slug`. `DELETE /api/admin/product-types/[slug]` removes one |
| `POST /api/admin/store-links` | [`app/api/admin/store-links/route.ts`](../../src/app/api/admin/store-links/route.ts) | admin cookie | Insert or replace Chat & URLs links by `key` (script and data URLs refused). `DELETE /api/admin/store-links/[key]` removes one |
| `PUT /api/admin/store-content` | [`app/api/admin/store-content/route.ts`](../../src/app/api/admin/store-content/route.ts) | admin cookie | Save the homepage content (`home_content`) |
| `PUT /api/admin/delivery-settings` | [`app/api/admin/delivery-settings/route.ts`](../../src/app/api/admin/delivery-settings/route.ts) | admin cookie | Save delivery prices and courier rates (`delivery_settings`) |
| `GET /api/admin/orders` | [`app/api/admin/orders/route.ts`](../../src/app/api/admin/orders/route.ts) | admin cookie | Every order, newest first, read page by page (no 1,000-row cap) |
| `POST /api/admin/orders` | [`app/api/admin/orders/route.ts`](../../src/app/api/admin/orders/route.ts) | admin cookie | Save a manual WhatsApp / Messenger order (`insertAdminOrder`) |
| `PATCH /api/admin/orders/[id]` | [`app/api/admin/orders/[id]/route.ts`](../../src/app/api/admin/orders/[id]/route.ts) | admin cookie | Status, payment status, courier tracking, dispatch/delivery times and linked customer only |
| `GET /api/admin/customers` | [`app/api/admin/customers/route.ts`](../../src/app/api/admin/customers/route.ts) | admin cookie | Every customer, newest first, never the password |
| `GET /api/customer/me` | [`app/api/customer/me/route.ts`](../../src/app/api/customer/me/route.ts) | customer cookie | The signed-in customer's profile (never the password), or 401 |
| `GET /api/customer/orders` | [`app/api/customer/orders/route.ts`](../../src/app/api/customer/orders/route.ts) | customer cookie | The signed-in customer's own orders (by account link or phone) |
| `POST /api/orders/track` | [`app/api/orders/track/route.ts`](../../src/app/api/orders/track/route.ts) | — | Track one order by order number or courier tracking ID; first name only, masked phone and TrxID, no address |
| `POST /api/orders/payment` | [`app/api/orders/payment/route.ts`](../../src/app/api/orders/payment/route.ts) | — (owner via customer cookie) | Add a bKash TrxID to an unpaid bKash order. The signed-in owner may change it; anyone else may only add the first one |

The root layout wraps every page in `I18nProvider → CartProvider → WishlistProvider` and mounts `Navbar`, `Footer`, `CartDrawer`, `WishlistDrawer`, `ChatWidget`, and Vercel `Analytics`.

---

## 4. Data Strategy: Local-First with Supabase Sync

The store works **with or without** a database:

1. **Offline seed data** in `src/core/data/` (54 products, 3 product types, 4 store links, default hero content) is used on first load.
2. Everything the browser changes is cached in **`localStorage`** so the site keeps working with no Supabase keys.
3. When `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set, repositories also read from and write to Supabase. The UI updates from local state immediately and the database write runs in the background. Product types, store links and customers still use fire-and-forget writes (`void repo.xxxInDb(...)`).
4. In the admin, **Sync to DB** pushes the local product types, products, and store links up to Supabase (`adminService.pushAllToDatabase`). On load the admin pulls everything down (`adminService.syncAllFromDatabase`).

### Reading saved data without hydration errors

The server always renders the built-in data (`src/core/data/`), but the browser may have a different saved copy (for example after an admin edit). A component must not show the saved copy in its first render, or React reports "Hydration failed" and redraws the page. Use the pattern from the navbar, cart, home, shop and product pages:

```tsx
const emptySubscribe = () => () => {};
const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
const [storedProducts, setAllProducts] = useState(() => productService.getAllProducts());
const allProducts = isHydrated ? storedProducts : INITIAL_PRODUCTS; // what the server rendered
```

### Product writes

`productService` never sends a whole product row to update it, so a save cannot put back stock or prices that changed elsewhere since this browser loaded the catalogue (for example, a customer order placed while the admin edit popup was open). No database change was needed for this.

| Change | What is sent (`productRepository`) |
| :--- | :--- |
| Edit in the product popup, price, featured, CSV import of an existing product | `patchInDb`: a `PATCH` with only the fields that changed (`changedProductFields`). The popup sends stock only if the admin typed a new number. |
| Stock `+`/`−`, checkout, manual orders, cancel/un-cancel | `adjustStockInDb(id, delta)`: reads stock, then `PATCH …?id=eq.X&stock=eq.<read value>`. If no row matched, someone else changed stock in between, so it reads again (up to 5 tries). Never below 0. The browser then uses the stock the database returned. |
| "Sold out" / exact stock | `patchInDb` with `{ stock }` |
| New product, or a patch whose row is missing | `upsertInDb` with the whole product |
| **Sync to DB** | Products already in the database are upserted **without `stock`** (`withoutStock`), so live stock is kept; new ones are inserted with stock. |

If a write fails, it is queued in `localStorage` (`melo_product_sync_queue`, merged per product) and `PRODUCT_SYNC_FAILED_EVENT` fires. The admin shows a red notice naming the product with **Retry now**. Queued writes are retried when the admin page opens and at the start of **Sync to DB**. With no Supabase keys, writes are skipped and nothing is reported.

### `localStorage` keys

| Key | Owner | Contents |
| :--- | :--- | :--- |
| `melo_products_catalogue_v3` | `productRepository` | Product catalogue |
| `melo_product_sync_queue` | `productService` | Product changes that failed to save to the database, waiting for a retry |
| `melo_product_types_v1` | `productTypeRepository` | Product types |
| `melo_orders` | `orderRepository` | Orders |
| `melo_bkash_number` | `orderRepository` | bKash collection number set in admin |
| `melo_store_links` | `storeLinkRepository` | Chat/social URLs |
| `melo_store_content_v1` | `storeContentRepository` | Homepage hero content |
| `melo_delivery_settings_v1` | `deliverySettingsRepository` | Delivery prices, free-delivery limit, COD fee, courier rates |
| `melo_customers_list`, `melo_current_customer` | `customerRepository` | Customer profiles + signed-in customer |
| `melo_admin_authenticated` | `adminRepository` | Hint for drawing the admin UI (also in `sessionStorage`). Not trusted: the dashboard checks the `melo_admin_session` cookie with `/api/admin/session` on load |
| `melo_cart`, `melo_wishlist` | `CartProvider`, `WishlistProvider` | Bag and wishlist |
| `melo_lang` | `I18nProvider` | `en` or `bn` |
| `melo_business_sourcing`, `_expenses`, `_tasks`, `_notes` | Admin **Operations** page | Local-only, never synced |
| `melo_admin_sidebar_collapsed`, `melo_admin_nav_closed_groups` | `AdminShell` | Admin sidebar collapsed state and which nav sections are closed |

> Bumping a `_vN` suffix is how a stale cached catalogue gets discarded after a data change.

---

## 5. Core Modules (`src/core/`)

### Models (`models/`)
`Product`, `ProductType`, `Category`, `CartItem`/`CartSummary`, `Order` (+ `OrderStatus`, `PaymentStatus`, `PaymentMethod`, `DeliveryZone`, `OrderSource`), `CustomerProfile`, `StoreLink`, `StoreContent`/`HeroContent`.

Key enums:

| Type | Values |
| :--- | :--- |
| `OrderStatus` | `pending` → `confirmed` → `dispatched` → `delivered` (or `cancelled`) |
| `PaymentStatus` | `pending`, `verified`, `failed` |
| `PaymentMethod` | `bkash`, `cod`, `card` (card is hidden at checkout) |
| `DeliveryZone` | `inside_dhaka`, `outside_dhaka` |
| `OrderSource` | `website`, `whatsapp`, `messenger` |

### Repositories (`repositories/`)
`supabase.client.ts` holds the shared REST client (`baseUrl`, `getHeaders()`, `isConfigured()`, `checkConnection()`). Domain repositories: `product`, `product-type`, `order`, `customer`, `store-link`, `store-content`, `admin`. Each exposes `loadLocal`/`saveLocal` plus `fetch…FromDb`/`upsert…InDb`/`delete…FromDb` style methods.

### Services (`services/`)
| Service | Responsibility |
| :--- | :--- |
| `productService` | Catalogue queries (by slug/category/featured/new/search), stock changes, CRUD, CSV import diff, DB sync |
| `productTypeService` | Product type CRUD + sync |
| `orderService` | Save orders, track by phone / order number / tracking number / TrxID, update status, payment status, tracking and TrxID |
| `customerService` | Register/login through `/api/customer/*` (returns `AuthResult`: the customer, or field errors), auto-create customers from orders, saved TrxIDs |
| `storeLinkService` | WhatsApp/Messenger/social URLs; normalises `017…` numbers into `https://wa.me/88017…` |
| `storeContentService` | Editable hero content for the homepage |
| `deliverySettingsService` | Delivery settings; `useDeliverySettings()` / `useDeliveryText()` feed the bag, checkout, footer and admin |
| `adminService` | Admin login/logout, DB health check, push/pull all data |
| `supabaseService` | Legacy facade over the repositories |
| `CartProvider` / `useCart` | Bag state, delivery zone, delivery fee, totals |
| `WishlistProvider` | Wishlist IDs |

### Other
- `i18n/` — `en.ts` and `bn.ts` dictionaries + `I18nProvider` / `useI18n` (English and বাংলা).
  - `fill(template, values)` puts values into a phrase; `fillNodes(template, values)` does the same with elements
    (a bold name or phone inside a sentence), so each language keeps its own word order.
  - `EN.messages` holds the customer-facing messages built by shared code: the validators in
    `customer-validation.util.ts`, `customer.service.ts`, `server/customer-auth.ts` and `/api/customer/*`. That code
    returns the English text (the server and tests stay English); `localizeMessage(message, t)` shows it in the
    chosen language. `FieldMessage` and the sign-in form already call it. Add new messages there, not as literals.
  - The language choice lives in the browser only, so pages are always server-rendered (and indexed by Google) in
    English. To be found in Bangla, metadata and structured data carry Bangla words: the root layout's
    title/description and Organization + WebSite JSON-LD (`app/layout.tsx`), the shop description, and on each
    product page a Bangla category phrase plus Product JSON-LD with price and stock (`utils/site.util.ts` holds
    `SITE_URL`, the logo path and the Bangla phrases). `app/robots.ts` and `app/sitemap.ts` (hourly, every product)
    serve `/robots.txt` and `/sitemap.xml`.
- `emails/invoice-template.ts` — `generateInvoiceHtml(order)`. `emails/password-reset-template.ts` — the reset email,
  in the language the customer used.
- `utils/product-search.util.ts` — `matchesSearch(product, query)`, used by the shop page and
  `productService.searchProducts`. Matches word starts in any order, and maps Bangla and Banglish words (আংটি, কানের
  দুল, angti) and common misspellings to the English catalogue terms. Add new words to its list.
- `utils/` — `formatBDT`, `slugify`, CSV parse/export/merge, `reveal` (scroll animations), courier tracking-URL builders (`tracking.util.ts`: Steadfast, Pathao, Paperfly, RedX, Sundarban).

---

## 6. Business Rules (as coded)

| Rule | Value | Where |
| :--- | :--- | :--- |
| Delivery fee — Inside Dhaka | **৳60** | `cart.context.tsx` |
| Delivery fee — Outside Dhaka | **৳120** | `cart.context.tsx` |
| Free delivery threshold | Subtotal **≥ ৳1,500** (`FREE_DELIVERY_THRESHOLD` in `cart.context.tsx`; checkout and the manual-order modal still have their own copy). On mobile the cart drawer shows how much more is needed | `cart.context.tsx`, `admin.feature.tsx` |
| COD handling fee | **+৳10** added to the order total | `checkout.feature.tsx`, `admin.feature.tsx` |
| Estimated delivery | Inside Dhaka 24–48 hours; Outside Dhaka 3–4 business days | checkout + admin |
| Order number | `MELO-YYMMDD-XXXXX` (5 random characters, no look-alikes); ID is `ord-<timestamp>` | `core/utils/order-number.util.ts`, used by checkout and admin manual orders |
| Payment at checkout | **bKash** (manual TrxID, max 15 chars, required) and **COD**. Card is behind `SHOW_CARD_PAYMENT = false` | `checkout.feature.tsx` |
| Stock | Decremented in the browser when an order is placed; cart quantity is capped at stock | checkout, `cart.context.tsx` |
| New orders | Always start as `status: 'pending'`, `paymentStatus: 'pending'` | checkout |

> [!NOTE]
> For COD orders, `order.total = subtotal + deliveryFee + 10`, so `subtotal + deliveryFee` does not equal `total`. Reports that recompute totals need to account for the COD fee.

### Checkout flow

1. Validate the form (BD phone format, email up to 100 characters, bKash TrxID and sender number).
2. Load the current price and stock of the products in the bag from the database (`productService.refreshProductsFromDb()`, one uncached request for just those ids; a product the database no longer has is removed). Then check the bag against them with `syncWithCatalogue()` (`cart.context.tsx`). The same check also runs when the checkout page opens, so the totals are right before the form is filled in. If the database cannot be reached, the last loaded copy is used. The submit button is disabled while this runs, so a double tap cannot place two orders. If a piece is gone or sold out, its quantity exceeds stock, or its price changed, the bag is updated, a notice explains what changed, and the order is **not** placed until the customer submits again.
3. Build the `Order` and call `await orderService.placeOrder()`. It posts to `/api/orders`, which ignores the browser's prices: it reads the products and delivery settings from the database, recalculates subtotal, delivery, COD fee and total, and refuses the order (409 `total_changed`) if the total the customer saw differs. It then takes the stock and saves the order in one locked step. On a 409 the bag or delivery prices are reloaded and a notice asks the customer to check and submit again; nothing is saved. On success the **server's** order is kept locally and the customer record is linked.
4. Update the local stock from the server's answer; save the TrxID on the customer profile. (Offline copy: the server answers `{ offline: true }` and the order and stock change stay on the device.)
5. The server links the order to the customer (creating a guest profile if needed), recounts their order count and money spent from the orders (cancelled ones excluded), and sends the invoice email when `ENABLE_EMAIL_INVOICES=true` (`core/server/order-invoice.ts`).
6. Show the confirmation screen and clear the cart.

The **Demo sign in** button on the checkout sign-in card is shown only when `NODE_ENV !== 'production'`.

### Customer accounts and passwords

- **One form, one set of rules.** The account page and checkout both use `CustomerAuthForm` (`src/shared/customer-auth-form/`). The rules live in `core/utils/customer-validation.util.ts` and run in the form (when a field loses focus and on submit) and again in the API routes. Name 2–30 letters; mobile a valid Bangladeshi number, stored as `01XXXXXXXXX` (`+880…` is accepted); email optional, stored in lowercase; address 10–250 characters; new passwords 8–64 characters with a letter and a number. Sign-in does not apply the new-password rules, so older accounts still work.
- **Hashing.** `core/server/passwords.ts` hashes with scrypt (Node's built-in `crypto`, salted, format `scrypt$N$r$p$salt$hash`). Accounts created before this store plain text; the first successful sign-in replaces it with a hash, so nobody has to reset a password.
- **The browser never sends or reads `customers.password`.** `customer.repository.ts` selects named columns only, and its profile upsert (used for order stats and saved TrxIDs) leaves the password column out. Plain-text passwords saved in the browser by older versions are removed on the first page load.
- **Registering never takes over an account.** A phone number that already has a password gets "already exists, please sign in". A phone number from a guest order (no password yet) can be claimed. An email already used by another account is refused.
- **Demo account:** `customer@melo.com` (or `01700000000`) / `melo1234`. Checked in `core/server/customer-auth.ts`. If the database has that row, its normal password check is used; otherwise a built-in demo profile signs in.
- **Without a database** (local development) the routes answer `{ offline: true }` and the account is kept in the browser with a PBKDF2 hash (`core/utils/local-password.util.ts`).
- The routes use `SUPABASE_SERVICE_ROLE_KEY`, falling back to the public key while the table policies are still open.

### `/api/orders`
`core/server/place-order.ts`. Checks the customer details (name, BD phone, address, zone, bKash or COD), then prices the bag with `priceOrder()` (`core/server/order-pricing.ts`) from database prices, stock and `delivery_settings`. Saves through the `place_order()` database function (`supabase/sql/06_secure_orders.sql`): inside one transaction it locks each product row, re-checks price and stock, lowers the stock, and writes the order, `order_items` (price and cost at the time of sale) and `stock_movements`. Until that script has run, it falls back to a compare-and-set stock change per product (undone if anything fails) and a plain insert. With no Supabase env vars it returns `{ success: true, offline: true }`.

---

## 7. Admin Dashboard (`src/features/admin/`)

Login goes through `POST /api/admin/login`, which reads `public.admins` on the server with `SUPABASE_SERVICE_ROLE_KEY` and checks the password with scrypt. No admin password is in the browser bundle. Sign-in sets a signed, httpOnly `melo_admin_session` cookie (`core/server/session.ts`, HMAC-SHA256 with `SESSION_SECRET`, 7 days). On load the dashboard calls `GET /api/admin/session` and signs out if the cookie is missing or invalid; signing out calls `POST /api/admin/logout`. Customer sign-in and registration set `melo_customer_session` the same way. Admin and customer sessions clear each other. Routes protect themselves with `requireAdmin()` / `requireCustomer()` from `core/server/guards.ts`.

The dashboard is client-only (`app/admin/admin-client.tsx` loads it with `ssr: false`) and is wrapped in `AdminShell` (`components/admin-shell.tsx`):
- A grouped sidebar on the left with a coloured icon for each page.
  - Each section header (Sales, Catalogue, …) opens and closes its section like a dropdown. A closed section shows a red dot when it holds an alert.
  - On desktop the top-bar button collapses the sidebar to a 76px icon rail.
  - Both choices are saved in `localStorage`.
  - Below `lg` the sidebar becomes a slide-out drawer that closes on Escape or a backdrop click.
- A sticky top bar showing the page title and description, the actions for the current page, **Sync to DB** and the notification bell.

| Sidebar group | Page | Contents |
| :--- | :--- | :--- |
| **Sales** | Orders & bKash | Order list with status tabs and search, manual bKash verification, status changes, courier + tracking number, bKash collection number setting (`orders-tab.tsx`). Top bar: **Manual Order (WA/FB)** |
| | Delivery | **Shipments**: confirmed orders to ship (oldest first), parcels on the way, delivered; one action per row (Book courier → Mark delivered → Edit). Book courier (`modals/dispatch-modal.tsx`, also used by Orders) records courier, tracking ID, delivery time and the real courier charge, prefilled from the rates. Top cards: to ship, on the way, delivered and delivery profit for 30 days. **Rates & couriers**: customer delivery prices, delivery times, free-delivery limit, COD fee, and each courier's merchant rates and COD % (`delivery-tab.tsx`). No courier API is connected. |
| | Customers | Customer directory with order history and totals (`customers-tab.tsx`). Top bar: **Manual Order (WA/FB)** |
| **Catalogue** | Products → **Pricing** | Products is a dropdown in the sidebar with two pages that share one list (`products-tab.tsx` with `mode`, `admin-metrics.tsx`), search, category and stock filters. Pricing has inline fields for cost (¥), price and crossed-out price, with live profit. Changed fields turn amber; save a row with its **Save** button or Enter (Escape undoes it), or use **Save all** in the bar at the bottom. Only the changed price fields are saved (`handleSavePrices`). Stock is shown **read-only**. Unsaved prices are kept while switching to Stock. A scroll over a price field does not change it. |
| | Products → **Stock** | Stock stepper and quick stock actions. Cost and price are shown **read-only**. The table shows from 1360px wide on both pages; narrower screens get a card list. Top bar on both: **Import CSV**, **Export CSV**, **Add New Piece** |
| | Product Types | Add or remove categories (`product-types-tab.tsx`) |
| **Storefront** | Homepage & Hero | Hero showcase pieces, headline copy, trust metrics, announcement ticker (`homepage-tab.tsx`) |
| | Chat & URLs | WhatsApp/Messenger chat links and custom social or footer URLs (`links-tab.tsx`) |
| **Insights** | Profit & Analytics | Landed cost, expected and realized profit, breakdown by product type (`analytics-tab.tsx`) |
| **Business** | Operations | Sourcing, expenses, tasks and notes. Stored in `localStorage` only (`operations-tab.tsx`) |

The Orders sidebar item shows a red badge with the number of pending orders.

The notification bell (`components/admin-notices.tsx`) lists pending orders, unverified bKash payments, overdue shipments (2+ days), sold-out or low-stock items, and DB connection problems.

All pages except Products, and all modals, are loaded on demand with `next/dynamic`. Modals mount only while they are open.

Modals: `product-modal`, `delete-product-modal`, `manual-order-modal`, `image-zoom-modal`.

The product popup's `lock` prop follows the page it was opened from: from Pricing the stock field is read-only, from Stock the three price fields are. `handleSaveProduct` also keeps the saved values of locked fields, whatever the form holds. **Add New Piece** has no lock.

A sidebar item can be a dropdown (`AdminNavParent` in `admin-shell.tsx`, with `children`). Its open state is saved with the section states. On the collapsed rail, the children show as plain icons.

The manual order modal is a three-step form:
1. Customer: channel, returning-customer autofill, name, phone, address.
2. Delivery & payment: selectable cards.
3. Pieces: a searchable picker with inline quantity steppers.

The footer, with the running total, stays visible. On phones the modal opens as a bottom sheet.

Admin colours and the shared button and input classes live in `admin.palette.ts` (`adminTheme`). The admin uses a neutral slate palette with sentence-case labels. The storefront palette appears only in the Homepage tab previews and the login screen.

The admin has a light/dark switch in the top bar (`components/admin-color-mode.tsx`). It saves the choice in localStorage (`melo_admin_color_mode`) and sets `data-admin-mode="dark"` on `<html>` while the admin is open. `globals.css` then swaps the Tailwind colour variables inside `.admin-theme`: slate is flipped, colour tints become dark tints, `bg-white` becomes the dark surface, and dark slate buttons become blue. Components need no `dark:` classes, but new admin code should keep to Tailwind colour classes (not hex) so it switches too.

Admin layout rules (ERP style):
- From `lg` the browser window never scrolls. `AdminShell` fills the screen; normal pages scroll inside the content area. Table pages (Pricing, Stock, Orders, Customers) pass `fill` and only the table area scrolls, down and sideways. Column headings are `sticky top-0` and the right-hand action column is `sticky right-0`, so row actions are always visible.
- Text is never clipped (no `truncate` or `line-clamp`); long values wrap with `wrap-anywhere`.
- Each action has one button per screen. For example, CSV import/export and Add product live only in the top bar, and Homepage has one Save/Reset bar that stays visible.
- Products show as a table from 1024px and as cards below that.

---

## 8. Shared Components (`src/shared/`)

| Component | Used by |
| :--- | :--- |
| `navbar`, `footer`, `cart-drawer`, `wishlist-drawer`, `chat-widget` | Root layout |
| `product-card` | Home, catalog, product detail |
| `quick-view-modal` | Home, catalog |
| `form-field` | Checkout and account. `fieldInputClass(hasError)`, `FieldLabel` (drops a trailing `*` from translated labels and adds its own), `FieldMessage` (error or hint), `SegmentedTabs` (sign in / create account) and `ChoiceCard` (delivery zone). Inputs use 16px text on phones so iOS does not zoom in when a field is tapped |
| `safe-image` | **Every product image.** Drop-in wrapper for `next/image` that shows `public/images/fallback-product.svg` when the URL is empty or fails to load |
| `floating-chat`, `hero-slideshow` | **Not currently imported anywhere** (kept for reuse) |

### Storefront colours and category themes

- **No hex colours in storefront components.** Use the token utilities defined with `@theme inline` in `src/app/globals.css`: `bg-canvas`, `bg-muted`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-muted`, `text-ink-subtle`, `bg-brand` (primary buttons, active chips), `text-accent`, `text-accent-strong`, `text-accent-deep`, `bg-accent-soft`, `text-accent-muted`, and the dark scale `bg-night`, `bg-night-raised`, `hover:bg-night-hover`, `border-night-line`, `border-night-line-strong`, `bg-night-deep`. Opacity modifiers work (`bg-accent/25`). `eslint.config.mjs` enforces this. Only WhatsApp, Messenger and Facebook brand colours are allowed.
- **Palettes:** each token reads a `--store-*` variable. `globals.css` sets those variables three times: **jewelry** (default, on `:root`), **gadgets** and **toys**.
- **Which palette applies:** `storeThemeForCategory(slug)` in `src/core/utils/store-theme.util.ts` checks the explicit `THEME_BY_CATEGORY` list, then keywords, and otherwise returns jewelry.
  - `data-store-theme` on a page root (catalog uses the selected category; product detail uses `product.category`) switches the whole document through `html:has([data-store-theme=…])`, navbar, footer and drawers included.
  - `data-theme-scope` on an element switches only that subtree. Every `ProductCard` sets it from its product's category.
  - Home, "All pieces", checkout and account have no marker, so they use jewelry.
- The admin does not use these tokens. It has its own slate palette (`admin.palette.ts`).

---

## 9. Database (Supabase)

| Table | Created by | Purpose |
| :--- | :--- | :--- |
| `admins` | `sql/01_schema.sql` | Admin logins |
| `product_types` | `sql/01_schema.sql` / `sql/legacy/product_types.sql` | Categories; `products.category` is a foreign key to `product_types.slug` |
| `products` | `sql/01_schema.sql` | Catalogue (camelCase quoted columns, e.g. `"priceBDT"`) |
| `orders` | `sql/01_schema.sql` (base) + `sql/02_customers_and_tracking.sql` (tracking columns) | Orders; `customer` and `items` are JSONB |
| `customers` | `sql/02_customers_and_tracking.sql` | Customer accounts (snake_case columns) |
| `store_links` | `sql/01_schema.sql` / `sql/legacy/store_links.sql` | Chat/social URLs |
| `store_content` | `sql/03_store_content.sql` | Homepage hero JSON (`key = 'home_content'`) |

The run order is in [`DATABASE_AND_CHAT_SETUP.md`](../setup/infra/DATABASE_AND_CHAT_SETUP.md) (and [`supabase/README.md`](../../supabase/README.md)). Proposed security and performance improvements are in [`plans/DATABASE_OPTIMIZATION_PLAN.md`](../plans/backend/DATABASE_OPTIMIZATION_PLAN.md). Ready-to-import CSVs live in `supabase/csv/imports/`; raw tracking sheets are in `supabase/csv/source/`.

---

## 10. Environment Variables

| Variable | Side | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | for DB | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | for DB | Supabase anon key |
| `SUPABASE_URL` | server | optional | Overrides the URL in `/api/orders` |
| `SUPABASE_SERVICE_ROLE_KEY` | server | optional (required for admin sign-in once `04_lock_admins.sql` is run) | Used by `/api/orders`, `/api/customer/*` and `/api/admin/*` instead of the anon key. **Never prefix with `NEXT_PUBLIC_`** |
| `SESSION_SECRET` | server | optional | Signs the session cookies. At least 16 characters. When unset, a key derived from `SUPABASE_SERVICE_ROLE_KEY` is used, so production needs only that key; with neither, production refuses sign-in and local development uses a built-in development secret. Changing either key signs everyone out. **Never prefix with `NEXT_PUBLIC_`** |
| `NEXT_PUBLIC_SITE_URL` | client + server | optional | The live address (default `https://melo-bd.vercel.app`): `metadataBase`, canonical links, `robots.txt`, `sitemap.xml`, structured data and password-reset links |
| `NEXT_PUBLIC_BKASH_NUMBER` | client | optional | Default bKash collection number |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | client | optional | Default WhatsApp link (`88017…`) |
| `NEXT_PUBLIC_MESSENGER_USERNAME` | client | optional | Default Messenger link |
| `ENABLE_EMAIL_INVOICES` | server | optional | `true` turns on invoice emails |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | server | for invoices and password reset | Gmail SMTP login. Password-reset emails need these but not `ENABLE_EMAIL_INVOICES` |
| `STORE_NOTIFICATION_EMAIL` | server | optional | BCC copy of every invoice |

Values from the database (bKash number in admin, store links) override the `NEXT_PUBLIC_*` defaults.

---

## 11. Testing

Four unit-test files, all for `core/`:

```
src/core/services/product.service.test.ts
src/core/services/order.service.test.ts
src/core/utils/currency.util.test.ts
src/core/utils/slug.util.test.ts
```

Run only the file you are working on (`npx jest <path>`). There are no component or end-to-end tests. See [`COMMANDS.md`](./COMMANDS.md).

---

## 12. Known Issues & Security Notes

These are facts about the current code, listed so they are not missed before scaling up:

1. ~~The database is open to the public key.~~ After `06_secure_orders.sql` and `07_private_customers.sql`, the browser only reads products, product types, links and store content with it. Every order and customer read or write goes through the server (`core/server/customer-orders.ts`, `/api/customer/*`, `/api/orders/*`, `/api/admin/*`).
2. **Locking needs the two scripts.** Until `06_secure_orders.sql` and `07_private_customers.sql` have run, the old open policies are still in place, so the public key can still read and write those tables directly even though the site no longer does. `public.admins` is locked by `04_lock_admins.sql`.
3. **Admin passwords are hashed at the next sign-in.** Seeded or hand-entered admin passwords start as plain text and are replaced with a scrypt hash the first time that admin signs in through `/api/admin/login`. Customer passwords are now hashed on the server (see "Customer accounts and passwords" in §6); old plain-text ones are replaced at the next sign-in. Until the table policies are locked (item 2), anyone with the public key can still read the hashes or write to `customers.password` directly.
4. **Stock is taken on the server.** Once `06_secure_orders.sql` has run, `place_order()` locks the products, so two customers can no longer buy the last unit. Before that, the server's compare-and-set fallback still never oversells, but it is not one transaction.
5. `images.unoptimized: true` in `next.config.ts` means the `formats` (AVIF/WebP) setting has no effect; product images are already pre-converted WebP files.
6. **`costPriceCNY` is used as taka.** Profit & Analytics computes `priceBDT − (costPriceCNY + shipping per piece)` with no currency conversion, so the field effectively holds the per-piece cost in BDT despite its name.
7. **The invoice email's WhatsApp link is hardcoded** in `invoice-template.ts` and ignores the Chat & URLs setting.
8. `schema.sql` uses `CREATE POLICY` without `DROP POLICY IF EXISTS`, so running it a second time fails on the policy statements. The other SQL files are safe to re-run.
9. ~~The account page downloads every order.~~ Fixed: "My orders" uses `/api/customer/orders` and tracking uses `/api/orders/track` (order number or courier tracking ID only; searching by phone number now needs sign-in).
10. ~~Order prices and totals come from the browser.~~ Fixed: `/api/orders` recalculates them (see §6). After `06_secure_orders.sql` the public key can no longer insert orders or write products, product types or links; on `orders` it may only update `trxId`, `bkashSenderNumber` and `customerId`. Still open: `customers` and reading `orders` (items 2, 3 and 9).
11. **Admin lists are no longer capped at 1,000 rows.** `/api/admin/orders` and `/api/admin/customers` read page by page (up to 50,000 rows). A customer's own list (`/api/customer/orders`) shows the latest 200.
12. **The quick demo customer** (`01700000000` / `melo1234`) is seeded into the database by `customers_and_tracking.sql`.
13. **The footer advertises Visa / Mastercard** and the default meta description says "Card, bKash & Cash on Delivery", but card payment is hidden at checkout.

Fixes for 1–3 and 9–12 are planned in [`plans/DATABASE_OPTIMIZATION_PLAN.md`](../plans/backend/DATABASE_OPTIMIZATION_PLAN.md). The fix for 13 is in Phase 0 of [`plans/STOREFRONT_DESIGN_UPGRADE_PLAN.md`](../plans/design/STOREFRONT_DESIGN_UPGRADE_PLAN.md).
