# MELO — Storefront Design Upgrade Plan

> [!NOTE]
> **Status (2026-12-09): in progress.** Done: font fix (finding A), Phase 1 (colour tokens with a palette per category), the header and footer design, and the Phase 2 visual refresh of the home, shop, product, checkout and account pages (see decisions 2–3). Checkout and account were redone mobile first on 2026-12-09: rounded panels and inputs, normal-case labels, shared form pieces in `src/shared/form-field/`, and on phones a total bar at the top of checkout that jumps to the order summary. **2026-12-12, new multi-category look:** the colour theme system and every palette value stay exactly as they were (owner's rule). The **jewelry palette** (ivory, espresso, champagne gold) stays the default for the home page, "All products" and search while the store sells only jewellery (a cobalt/teal "brand" default was tried and dropped). Category pages, product pages and the home category tabs switch to the gadgets (cobalt) or toys (teal) palette once those types exist. Each product card still carries its own category accent. Headings now use Plus Jakarta Sans in bold (Fraunces was removed). The tagline is "Jewelry • Gadgets • Curated Finds" (EN and BN) in the navbar and footer. The footer and page descriptions show only bKash and Cash on Delivery (finding C). The default hero text in `store-content.data.ts` is multi-category; the live text is still whatever was saved in /admin → Homepage. **2026-12-12, category menu (Phase 3 navigation):** the header shows Home plus a **Shop** menu (`src/shared/navbar/shop-menu.component.tsx`) instead of one link per type, so any number of types fits. The panel shows "All products" and one tile per type with its first product picture and item count; each tile uses its category colours. Hover opens it for a mouse; click, tap and keyboard toggle it; Escape or a click outside closes it. The mobile drawer shows the same tiles. Picking a category tab on the home page now switches the whole page to that category's colours, the same as a category page. **2026-12-12, home and product card layout:** the home page is now a split hero (text panel with trust metrics, plus the featured product and a second pick), one line of store promises, category tiles (a swipe row on phones, a full-width grid from tablets), the curated collection with a segmented category switcher (the hero trust-metric boxes were removed at the owner's request, together with their admin fields), the ear clip story, and new arrivals (a swipe row on phones). The dark guarantee banner was removed because the footer already shows the same promises, and the "Browse all new" link went because it only led to /shop. Product cards have no border and exactly **one bag control** ("Add to Bag", which becomes a "− 1 in bag +" stepper); the hover add button and the duplicate eye link are gone, and a discount shows as a "−20%" chip on the image. Corners follow decision 3. Colours and the theme system are unchanged. **Product page (2026-12-12):** breadcrumb is the only way back; photo on the left (square on desktop); on the right the category, name with a round save (heart) button, price, stock and COD line, description, tags, then one buy box (quantity, Add to Bag, Buy Now, Order via WhatsApp). Comfort & Material, Delivery Rates and Doorstep Inspection fold open and closed; **Comfort & Material now shows only for jewellery** (finding D). Share is a row of small icons. Related products swipe on phones. **Checkout:** before sign-in the order summary no longer repeats a sign-in button (the form has the only one); the title and "Continue Shopping" share one row. **Shop and account (2026-12-12):** /shop has a left-aligned header whose title is the selected category, a segmented category switcher, and one filter panel (search; then price, sort and In Stock, laid out so nothing is cut off on phones). The result count and the single Reset sit under the panel; when nothing matches, only the empty state offers Reset. **Account (signed in):** profile card and order lookup on the left, My Orders on the right; on phones profile, then orders, then lookup. **Footer (2026-12-12):** cut to four short promises (title + 3–4 words), then logo with one line about MELO, a Shop column and a Help column (Track order, delivery rates). Removed the motto, the payment cards (already in the promises), the jewellery-only care lines, the big outlined MELO and the duplicate catalogue link. Social links and copyright sit on the left of the bottom bar so the chat buttons never cover them. Still open: Phase 0 item J, the rest of Phases 3–4.
> It lines the storefront up with the rebrand that is already partly shipped (commit `197ba8d`: new icon, banner, `site.webmanifest` and page metadata) and with [SOCIAL_MEDIA_UPGRADE_PLAN.md](../marketing/SOCIAL_MEDIA_UPGRADE_PLAN.md).
> The admin is out of scope: it already uses the slate palette in `admin.palette.ts`.

**Who this is for:** the store owner, who makes the design decisions in section 3, and the developer who builds the phases.

---

## 1. Where things stand

The brand and the storefront now disagree.

| Piece | Current state |
| :--- | :--- |
| **Logo and banner** (`public/melo_icon_*.png`, `public/melo-banner.*`) | **New.** Geometric "M" ribbon running Royal Cobalt `#1E3A8A` → Bright Blue `#1D63D6` → Emerald Teal `#0D9488`, a heavy geometric sans wordmark, the line "Jewelry • Gadgets • Curated Finds", on cool white |
| **Manifest and metadata** | **New.** `theme_color #1E3A8A` and white background. Open Graph and Twitter use the banner and the multi-category text |
| **Storefront** (`globals.css` plus every storefront component) | **Old.** "Fine & Light Luxury" jewellery boutique: warm ivory `#FAF7F2`, espresso `#1C1917`, champagne gold `#C5A059` / `#9A7B3E`, arch-shaped image frames, square-cornered buttons in uppercase |
| **Copy** | **Mostly old.** The navbar tagline reads "Fine & Light Luxury • Dhaka". The hero talks about "French-style light luxury earrings". The default `<meta description>` still mentions French ear clips and card payment |

So a visitor who taps a cobalt-and-emerald Facebook post lands on a gold-and-espresso jewellery shop. Once Gadgets and Toys arrive, the gap gets worse.

### 1.1 Things found while auditing (2026-12-07)

| # | Finding | Where | Severity |
| :--- | :--- | :--- | :--- |
| A | ~~**The brand fonts never loaded.**~~ **Fixed 2026-12-07.** `globals.css` defined `--font-sans`/`--font-serif` in terms of themselves, so everything fell back to the system font. next/font now writes `--font-jakarta`/`--font-cormorant`, and the theme variables point to those. `.font-serif-display` also sets `font-variant-numeric: lining-nums`, because Cormorant's default old-style figures made "J008" read as "Joo8" | `src/app/globals.css`, `src/app/layout.tsx` | Done |
| B | ~~**939 hard-coded colour values** in 17 storefront files.~~ **Fixed 2026-12-07** (Phase 1 below): 1,005 class values and the shared CSS classes now use theme tokens, and a lint rule blocks new hex colours | `src/app/globals.css`, `eslint.config.mjs` | Done |
| C | The footer shows **"Visa / Mastercard — Preferred"**, and the default meta description says "Card, bKash & Cash on Delivery", but **card payment is turned off** at checkout | `footer.component.tsx:216-234`, `layout.tsx:34` | Misleading to customers |
| D | ~~**"Comfort & Material"**~~ **Fixed 2026-12-12: shown only for jewellery.** on the product page shows the ear-clip text for earrings, and *"tarnish-resistant finish for everyday stacking"* for **every other category**. A gadget or toy would get jewellery text | `product-detail.feature.tsx:589-594` | Wrong once new categories launch |
| E | ~~The invoice email still said "Fine & Light Luxury" and asked about "ear clip sizing".~~ **Fixed 2026-12-07:** the tagline is now "Jewelry • Gadgets • Curated Finds" and the help line is generic | `src/core/emails/invoice-template.ts` | Done |
| F | ~~Three floating buttons cover content on mobile.~~ **Fixed on mobile 2026-12-07:** below `lg` there is one chat button that opens the contact card (WhatsApp, Messenger, custom links); a tap outside closes it. Desktop keeps all three buttons, and hover opens the card for a mouse only | `chat-widget.component.tsx` | Done (mobile) |
| G | ~~On mobile, no product was visible until the visitor scrolled.~~ **Fixed 2026-12-07:** below `lg` the hero image comes first (`order-first`, max 19rem wide) with tighter spacing, so the featured product, its name and price are on the first screen. Desktop layout unchanged | `home.feature.tsx` hero | Done (mobile) |
| H | ~~Product cards stacked two badges.~~ **Fixed on mobile 2026-12-07:** below `lg` a new ear clip shows only "New". Desktop still shows both. The ear-clip badge can still wrap to two lines on narrow cards | `product-card.component.tsx` | Done (mobile) |
| I | ~~No free-delivery nudge in the cart.~~ **Fixed on mobile 2026-12-07:** below `lg` the cart drawer shows "Add ৳X more for FREE delivery" with a progress bar, then "You have unlocked FREE delivery" (EN and BN). Shares `FREE_DELIVERY_THRESHOLD` from `cart.context.tsx`. Not yet on desktop or at checkout | `cart-drawer.component.tsx` | Done (mobile) |
| J | LCP warning on `/shop`: the first row of product images loads lazily | `catalog.feature.tsx` / `product-card` | Performance |

**What already works and should stay:**
- The navbar and the home "Curated Collection" tabs are built from `product_types`. Adding **Gadgets** and **Toys** in **/admin → Product Types** puts them in the menu automatically.
- All hero text, buttons, trust metrics, ticker items and featured products can be edited in **/admin → Homepage**, so copy changes need no deploy.
- Mobile layout: no horizontal overflow on home, shop, product or checkout at 390 px (checked with mobile emulation).

---

## 2. Goals

1. **One identity.** The storefront looks like the logo, the banner and the social profiles.
2. **Multi-category ready.** Jewellery, gadgets and toys sit together without jewellery-only words, shapes or text leaking into the other categories.
3. **Recolour in one file.** Colours and fonts come from design tokens, so the next brand tweak is a one-file change.
4. **Fix what's broken first:** the fonts, the payment claims and the category-specific text.

---

## 3. Decisions for the owner

| # | Decision | Recommended | Alternatives |
| :--- | :--- | :--- | :--- |
| 1 | **Palette** | **Decided (2026-12-07): a palette per category.** Jewelry keeps ivory, espresso and gold. Gadgets use cool white and Royal Cobalt. Toys use soft mint and Emerald Teal. The home page and "All pieces" use the jewelry palette. Built in Phase 1. The gadgets and toys colours are first drafts that can be tuned in `globals.css` | — |
| 2 | **Typography** | **Changed 2026-12-12:** headings use Plus Jakarta Sans, bold, tight letter-spacing (one font family for the whole store). **Earlier (2026-12-08):** the owner left the choice open. Headings now use **Fraunces** (a modern serif, readable on phones, suits jewellery, gadgets and toys); text stays Plus Jakarta Sans. Cormorant Garamond was removed | — |
| 3 | **Shapes** | **Decided (2026-12-08): slightly rounded, not too much.** 6 px buttons, inputs and chips; 8 px cards; 12 px large images and panels. The arch frames are gone | — |
| 4 | **Navbar tagline** | "Jewelry • Gadgets • Curated Finds", the same as the banner | Drop the tagline and use the icon plus wordmark only |

Decisions 2–4 affect only Phase 2.

---

## 4. Phases

### Phase 0 — Fixes (about half a day, no visual redesign)

| Task | Change |
| :--- | :--- |
| Payment claims (C) | Footer: show only **bKash** and **Cash on Delivery** while card is off (read the same flag checkout uses). Rewrite the default `metadata.description` in `layout.tsx` to match the Open Graph text |
| Comfort & Material (D) | Show it only for jewellery types, or better, store the text per product type (`product_types.care_note`, editable in admin). Gadgets might show "Warranty & Battery" and toys "Age & Safety" |
| ~~Invoice (E)~~ ✅ Done | Tagline becomes "Jewelry • Gadgets • Curated Finds". The help line becomes generic ("Questions about your order?") |
| LCP (J) | Pass `priority` (eager loading plus `fetchPriority="high"`) to the first 4 product cards on `/shop`, and to the first 4 on the home grid |
| Dead code | `hero-slideshow` and `floating-chat` are not imported anywhere. Delete them, or keep them on purpose and say so in ARCHITECTURE §8 |

### Phase 1 — Design tokens and category palettes ✅ Done 2026-12-07

**What was built**
- `src/app/globals.css` defines token utilities with `@theme inline`: `canvas`, `muted`, `line`, `line-strong`, `ink`, `ink-muted`, `ink-subtle`, `brand`, `accent`, `accent-strong`, `accent-deep`, `accent-soft`, `accent-muted`, plus a dark `night` scale (`night`, `night-raised`, `night-hover`, `night-line`, `night-line-strong`, `night-deep`). Each reads a `--store-*` variable.
- Three palettes set those variables: **jewelry** (the default, exactly today's colours), **gadgets** and **toys**.
- `src/core/utils/store-theme.util.ts` maps a product-type slug to a palette: an explicit list first, then keywords (`gadget`, `tech` … / `toy`, `plush` …), then jewelry. Tested in `store-theme.util.test.ts`.
- `/shop?category=…` and the product page add `data-store-theme` to their root, and CSS `html:has(...)` then switches the **whole page**: navbar, footer, cart and wishlist drawers. Every product card carries `data-theme-scope`, so a gadget card keeps gadget colours inside a mixed "All pieces" grid or a jewelry page's related items.
- 1,005 hex classes in 16 files were replaced. `.glass-*`, `.aurora-*` and `.boutique-btn-*` were rebuilt on the tokens. The `stone-*` classes in live components went too. Only the unused `floating-chat` and `hero-slideshow` still have them.
- `eslint.config.mjs` rejects hex colours in storefront `.tsx` files. WhatsApp, Messenger and Facebook brand colours are allowed.

**Verified:** before and after screenshots of home, shop, a category, a product, checkout, account, footer, the mobile home and menu, and the cart drawer show no colour change on the jewelry palette. A few near-identical dark shades in the image lightbox were merged, so differences there are invisible. `tsc`, `eslint src`, the util tests and `next build` pass.

**Adding a category later**
1. Create the product type in **/admin → Product Types**. A slug such as `gadgets`, `smart-gadgets`, `toys` or `plush-toys` is picked up automatically.
2. Any other slug: add one line to `THEME_BY_CATEGORY` in `store-theme.util.ts`.
3. For a brand-new palette: add a block in `globals.css` (copy the gadgets block), and add the name to `StoreTheme`.

*Later option:* store the palette on the product type (a `theme` column, chosen in admin). That needs a database migration and the admin form, so it was left out for now.

### Phase 2 — Rebrand to Cobalt → Emerald (1–2 days, after decisions 1–4)

| Area | Change |
| :--- | :--- |
| **Tokens** | Already done in Phase 1. Tune the gadgets and toys palettes in `globals.css` if needed. Jewelry stays as it is |
| **Gradient** | One utility: `.brand-gradient { background: linear-gradient(90deg, #1E3A8A, #1D63D6 45%, #0D9488); }` (and a text version). Use it on the announcement-bar hairline, the hero highlight word, and the active nav underline. Nowhere else |
| **Header** | ✅ **Design done 2026-12-07:** wordmark only (the "M" icon was tried and removed at the owner's request; it stays in the footer), a 3-column grid that keeps the logo centred, round icon buttons, a pill bag button with a count bubble, a shadow once the page scrolls, an accent hairline under the announcement bar, centred hover underlines, a rounded search panel, and a redesigned mobile drawer with chevron rows and a segmented language switch. **Still to do:** the new tagline. Text was deliberately left unchanged |
| **Buttons** | Primary: cobalt fill, white text, 12 px corners, title case or lighter letter-spacing. Hover: bright blue. Outline: slate border that turns cobalt on hover. **WhatsApp stays WhatsApp green** (their brand rule) |
| **Hero** | Replace the arch frame with a rounded image card (optional ribbon cut, decision 3). Use the banner's soft circles and diagonal strokes as subtle background shapes |
| **Product cards** | White card, `border-line`, 12 px corners. Category eyebrow in `text-accent`. **One badge at most** (H): "Sold out" beats "New", and "New" beats the product badge. The rest goes to the product page |
| **Footer** | ✅ **Design done 2026-12-07:** guarantee cards (2×2 on mobile), icon plus wordmark, motto as a pull quote, rounded social pills, accent column headings, two link columns side by side on mobile, payment chips, an outlined oversized "MELO" wordmark, and extra bottom space on mobile for the chat button. All colours come from tokens, so the footer follows the category palette. **Still to do:** limit the payment badges to the methods actually turned on (Phase 0, finding C). The text is unchanged, so "Visa / Mastercard — Preferred" is still shown |
| **Typography** | As decided in decision 2. If the serif is dropped, change `--font-serif` in `globals.css` (or remove Cormorant from `layout.tsx`) |
| **Status colours** | Success and "in stock": emerald. Errors: rose. Warnings: amber. Only these, so they don't compete with the brand colours |
| **Check** | Contrast: cobalt `#1E3A8A` on white is about 10:1 and emerald `#0D9488` on white is about 3.7:1. **Use emerald for icons, borders and large text only**, and `#0F766E` (about 5.5:1) for small emerald text |

### Phase 3 — Multi-category storefront (1–2 days, before announcing Gadgets and Toys)

| Area | Change |
| :--- | :--- |
| **Navigation** | With 5 or more types, the inline desktop links overflow. Replace them with **Shop ▾**, a small mega-menu with one column per type, each with its image and item count. Keep "New" and "Sale" as plain links. On mobile, the drawer shows category tiles |
| **Home: Explore by Category** | Today it is a 3-column portrait grid (5 types lay out 3 + 2). Use a responsive grid that fits 3–6 types evenly (`grid-cols-2 md:grid-cols-3 xl:grid-cols-6`, square tiles), or one large tile plus smaller ones |
| **Home: hero copy** (owner, in /admin → Homepage, no deploy) | Badge "Jewelry • Gadgets • Curated Finds". Subtitle about curated finds rather than French ear clips. Second button "Shop Gadgets" once that type exists. Trust metrics, for example `54+ Curated Pieces` · `bKash & COD` · `Inspect Before You Pay`. Ticker: one line per category plus the COD line |
| **Product page** | Category-specific info block (Phase 0, D). Tags shown as chips stay, but filter out internal tags such as "Light Luxury" for non-jewellery items |
| **Shop filters** | Category chips already come from types. Add a "Category" facet to search results once there are more than 3 types |
| **Photography guide** (owner) | Jewellery shots today mix dark plates, beige, pink and in-hand. Pick **one** neutral background per category (light grey or white for gadgets and toys) so mixed grids look consistent. A one-page guide for whoever shoots the products |
| **Product data** | `csv-products.util.ts` adds the "Light Luxury" tag and the "Exquisite light luxury …" description to **every** imported product. Make that default depend on the type |

### Phase 4 — Conversion polish (1–2 days, any time after Phase 2)

| Item | Why |
| :--- | :--- |
| **Free-delivery progress bar** in the cart drawer and at checkout: "Add ৳320 more for FREE delivery" (I) | Supports the "৳1,500 bundle" idea in the social plan. Usually the cheapest way to raise order value |
| **Single floating contact button** that opens into Call / WhatsApp / Messenger / Chat (F) | Frees the bottom of the screen on mobile |
| **Mobile hero** (G): show the featured product image above the headline, or shrink it to one line with buttons side by side | A product visible on the first screen |
| **Sticky "Add to bag" bar** on mobile product pages | The main button scrolls out of view under the description |
| **Reviews / "Delivered to" strip** on home, from `store_content` (owner adds customer screenshots in admin) | Social proof. Same content as pillar 3 of the social plan |
| **Meta Pixel and UTM tags** | Already listed in the social plan §5.2. Do them at the same time so campaigns can be measured from launch |

---

## 5. Order and effort

| Phase | Effort | Depends on | Visible change |
| :--- | :--- | :--- | :--- |
| 0 — Fixes | ~½ day | — | Small (fonts, footer badges) |
| 1 — Tokens and category palettes | ✅ Done | — | None on jewelry; gadgets and toys pages switch palette |
| 2 — Rebrand | 1–2 days | Decisions 2–4 | Header, buttons, hero, cards |
| 3 — Multi-category | 1–2 days | Phase 2 (can overlap) | Navigation, home, product page |
| 4 — Conversion | 1–2 days | Phase 2 | Cart, mobile, home |

**Total: about 5–7 days of development.** Owner work (decisions, hero copy, photography guide) is a few hours.

Suggested timing: Phases 0–2 before the social rebrand posts go out (SOCIAL plan Phase 1), so the profiles and the site match on day one. Phase 3 before the "Gadgets — Drop 01" announcement.

This plan is independent of [API_LAYER_PLAN.md](../backend/API_LAYER_PLAN.md). Both touch `account.feature.tsx` and `checkout.feature.tsx`, so **don't run Phase 1 (token replacement) and the API work on those two files at the same time**. Finish one, then rebase the other.

## 6. How to check each phase

- `npx tsc --noEmit`, `npx eslint src` (zero warnings), and targeted tests for any util that changes.
- Before and after screenshots at 1440 px and 390 px (mobile emulation): home, `/shop`, a product page, `/checkout`, `/account`. Phase 1 must show **no** differences.
- DevTools: the `h1` and body computed fonts are the intended web fonts. Lighthouse shows no LCP lazy-load warning on `/shop`.
- Never place a real order to test checkout on the live database. Stop before **Place order**, or use a separate Supabase project (see API_LAYER_PLAN §4, prerequisite 5).

## 7. When done

Move this file to `docs/archive/` with a status note. Update `docs/reference/ARCHITECTURE.md` (§8 Shared Components, and a short "Design tokens" note). Mark [`archive/DESIGN_REDESIGN_PLAN.md`](../../archive/melo/DESIGN_REDESIGN_PLAN.md) as superseded by this plan.
