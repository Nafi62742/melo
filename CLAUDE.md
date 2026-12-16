# CLAUDE.md

Guidance for Claude Code in this repo. The detailed, code-accurate reference is
[docs/reference/ARCHITECTURE.md](docs/reference/ARCHITECTURE.md). Read it before non-trivial work. Commands are in
[docs/reference/COMMANDS.md](docs/reference/COMMANDS.md). The docs index is [docs/README.md](docs/README.md).

@AGENTS.md

## What MELO is

MELO is an online store for Bangladesh: **"Jewelry • Gadgets • Curated Finds"**. It is a **multi-category** store, not a
jewellery boutique. Jewellery is the current stock, and gadgets and toys are being added. The root `README.md` and the seed data
still read like a jewellery brand, so don't rely on them for brand or positioning. Use `docs/plans/` instead
(`design/STOREFRONT_DESIGN_UPGRADE_PLAN.md`, `marketing/SOCIAL_MEDIA_UPGRADE_PLAN.md`).

It has two apps in one Next.js project:
- **Storefront**: `/`, `/shop`, `/product/[slug]`, `/checkout`, `/account`. Bilingual (English and বাংলা). Prices are in BDT (৳).
  Payment is bKash (a manual TrxID) or cash on delivery.
- **Admin**: `/admin`, `/admin/orders`. A client-only, ERP-style dashboard (orders, delivery, customers, products, pricing,
  stock, homepage, links, analytics, operations), with a light/dark mode.

## Stack

Next.js **16.4** (App Router, Turbopack), React 19.3, TypeScript 5 strict, Tailwind CSS v4, `lucide-react`, Supabase
(PostgreSQL), nodemailer (Gmail SMTP invoices, off by default), Jest 30 and Vercel.

- **Next.js 16 has breaking changes.** Before you touch routing, caching, config or route handlers, read the bundled guides
  in `node_modules/next/dist/docs/` (`01-app/`, `03-architecture/`, …).
- **The `@supabase/supabase-js` package is not used.** Supabase is called through its PostgREST REST API with plain `fetch`.

## Commands

```bash
npm run dev                 # http://localhost:3000 (admin at /admin)
npm run lint                # must be 0 errors, 0 warnings
npx tsc --noEmit            # type-check
npx jest <path/to/file.test.ts>   # run ONLY the test file for what you changed
npm run build               # production build
npm run convert-images      # Products/ photos → public/products/*.webp (sharp)
```

- **Do not run the whole test suite** (`npm test` / `npx jest`) unless the user asks for it.
- Tests are unit tests only (Jest, `node` environment, `@/` maps to `src/`). They sit next to the code as `*.test.ts`, in
  `core/services`, `core/utils`, `core/repositories` and `core/server`. There are no component or end-to-end tests.
- **Running with no database:** the store works without Supabase. You can run a second copy with the database off, on port
  3100, next to the normal dev server. The PowerShell command is in COMMANDS.md and sets `NEXT_DIST_DIR=.next-offline`.
- **Windows:** this machine runs Windows. A few commands in COMMANDS.md are for macOS (`lsof`, `ipconfig getifaddr`, the HEIC
  step that uses `sips`). Use the Windows equivalents instead.
- `next dev` rewrites `AGENTS.md`. If it shows up as changed, that is expected.

## Git

- **Never commit or push** unless the user asks you to in that moment. When a task is done, run the checks, leave the changes
  uncommitted, and summarise what changed.
- Branches: work happens on `dev`, which is merged into `main` and then into `live`. **Only `live` deploys to Vercel production.**

## Architecture

```
src/app       routes: thin page.tsx wrappers that render one *Feature, plus api/ route handlers
src/features  page-level modules: home, catalog, product-detail, checkout, account, admin
src/shared    reusable UI: navbar, footer, cart/wishlist drawers, product-card, form-field, safe-image, …
src/core
  models/        types and interfaces (put new types here; never use `any`)
  data/          offline seed data (products, product types, links, store content, delivery defaults)
  repositories/  the ONLY layer that does I/O in the browser: Supabase REST (supabase.client.ts) and localStorage
  services/      domain logic and React contexts (CartProvider, WishlistProvider); hands all I/O to repositories
  server/        server-only code for the API routes: sessions, guards, auth, pricing, place-order, admin data
  i18n/          en.ts (defines TranslationType), bn.ts, I18nProvider / useI18n, fill() for {placeholders}
  utils/         currency, slug, CSV, delivery, order numbers, tracking URLs, store theme
  emails/        invoice HTML template
```

Layering: `app → features → shared → core/services → core/repositories → core/models + core/data`. Routes contain no
logic. Services never call `fetch` or `localStorage` themselves.

### Local-first data
- The site works **with or without Supabase.** Seed data in `core/data/` is used first, and browser changes are cached in
  `localStorage` (keys start with `melo_`). When the Supabase env vars are set, repositories also read from and write to
  the database, usually in the background. Bumping a `_vN` key suffix throws away stale cached data.
- **Avoiding hydration errors:** the server renders the seed data, but the browser may hold a different saved copy. Never
  render the saved copy on the first render. Use the `useSyncExternalStore` "isHydrated" pattern described in
  ARCHITECTURE.md §4.
- **Product writes send only the changed fields** (`patchInDb`). Stock changes use `adjustStockInDb(id, delta)`, a
  compare-and-set update. Never send a whole product row to update it: that would overwrite live stock and prices.

### Server, security and money
- Orders, customers and admin data go through API routes in `src/app/api/`, which use the code in `src/core/server/`.
  `/api/orders` **ignores the prices the browser sends**. It recalculates prices from the database (`order-pricing.ts`) and
  saves through the `place_order()` SQL function (`supabase/sql/06_secure_orders.sql`).
- Sessions are signed httpOnly cookies (`melo_admin_session`, `melo_customer_session`; see `core/server/session.ts`).
  Protect a route with `requireAdmin()` / `requireCustomer()` from `core/server/guards.ts`. Admin data routes are wrapped
  in `adminRoute()` (`core/server/admin-route.ts`).
- Passwords are hashed with scrypt (`core/server/passwords.ts`). The browser never reads or sends `customers.password`.
- `SUPABASE_SERVICE_ROLE_KEY` and `SESSION_SECRET` are server-only. **Never give them the `NEXT_PUBLIC_` prefix.** The env
  vars are listed in `.env.example` and ARCHITECTURE.md §10.
- Delivery prices, the free-delivery limit and the COD fee come from the admin-editable `delivery_settings`. The defaults
  are in `core/data/delivery.data.ts`: ৳60 inside Dhaka, ৳120 outside, free from ৳1,500, and a ৳10 COD fee. A COD order's
  total is `subtotal + deliveryFee + codFee`.
- Database scripts live in `supabase/sql/` and run in numbered order (`01`–`07`; see `supabase/README.md`). The
  `products` table has camelCase quoted columns (`"priceBDT"`) and `customers` has snake_case columns.

## UI rules

- **Storefront colours:** never write hex colours in storefront components. Use the theme tokens from
  `src/app/globals.css`, such as `bg-canvas`, `text-ink`, `border-line`, `bg-brand`, `text-accent` and `bg-night`. ESLint
  fails on hex values. Only the WhatsApp, Messenger and Facebook brand colours are allowed.
- **Never change the colour theme system or any palette value in `globals.css`.** There are three category palettes:
  jewelry (the default), gadgets and toys. A page picks one with `data-store-theme` or `data-theme-scope`, via
  `storeThemeForCategory()`. Layout, typography and components may be redesigned freely.
- **Text:** all user-facing text goes in **both** `core/i18n/en.ts` and `bn.ts`. Read it with `useI18n()`. `bn.ts` is typed
  as `TranslationType`, so a missing key fails the type-check. This applies to the admin too.
- **Images:** render product images with `SafeImage` (`src/shared/safe-image/`), not `next/image` directly. Use the WebP
  files in `public/products/`, never raw `IMG_*` iPhone photos.
- **Admin styling:** the admin has its own slate palette and shared classes in `src/features/admin/admin.palette.ts`
  (`adminTheme`). Use Tailwind colour classes, not hex, so dark mode (`data-admin-mode="dark"` swapping variables inside
  `.admin-theme`) keeps working. No `dark:` classes are needed.
- **Admin layout (ERP style):**
  - From `lg` up, the window never scrolls; only the content or table area does.
  - Table headers are sticky, and the right-hand action column is `sticky right-0`.
  - Never clip text: no `truncate`, `line-clamp` or ellipsis. Let long text wrap (`wrap-anywhere`).
- **One button per action per screen,** in both the storefront and the admin. Check mobile too, where hidden and shown
  variants can end up doubling a button. User experience comes first.
- **Phones and local dev:** every page must work at phone width, and every feature must work under `npm run dev`. To test
  on a phone over Wi-Fi, use the `allowedDevOrigins` setting in `next.config.ts`.

## Docs

- When you change behaviour that a doc in `docs/` describes (business rules, env vars, SQL, admin pages, commands), update
  that doc in the same change. ARCHITECTURE.md is the source of truth for how the code works now.
- Some parts of ARCHITECTURE.md are out of date. §6 says delivery fees are set in `cart.context.tsx`, but they now come
  from `delivery_settings`. §11 lists 4 test files, but there are now about 16. When you work in those areas, check the
  code and fix the doc.
- New docs go in `reference/` (how it works now), `setup/` (how to configure something) or `plans/` (proposed work).
  `docs/archive/external/ANGULAR_PROJECT_GUIDELINES.md` is about another project and **does not apply here**.
- `scratch/` holds one-off codemod scripts that are not part of the app and are not linted.
