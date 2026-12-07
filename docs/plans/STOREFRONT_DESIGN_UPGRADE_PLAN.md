# MELO — Storefront Design Upgrade Plan

> [!NOTE]
> **Status (2026-12-07): proposed, not started.** No storefront code has been changed for this plan.
> It lines the storefront up with the rebrand that is already partly shipped (commit `197ba8d`: new icon, banner, `site.webmanifest` and page metadata) and with [SOCIAL_MEDIA_UPGRADE_PLAN.md](./SOCIAL_MEDIA_UPGRADE_PLAN.md).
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
| B | **939 hard-coded colour values** (`#C5A059`, `#1C1917`, `#FAF7F2`, `#E7E0D6`, …) in 17 storefront files, plus 86 `stone-`/`amber-` classes. Checkout (193), account (124) and navbar (110) have the most. **A recolour cannot be done in one place today** | `src/features/*`, `src/shared/*` | Blocks the rebrand |
| C | The footer shows **"Visa / Mastercard — Preferred"**, and the default meta description says "Card, bKash & Cash on Delivery", but **card payment is turned off** at checkout | `footer.component.tsx:216-234`, `layout.tsx:34` | Misleading to customers |
| D | **"Comfort & Material"** on the product page shows the ear-clip text for earrings, and *"tarnish-resistant finish for everyday stacking"* for **every other category**. A gadget or toy would get jewellery text | `product-detail.feature.tsx:589-594` | Wrong once new categories launch |
| E | The invoice email still says "Fine & Light Luxury" and asks about "ear clip sizing" | `src/core/emails/invoice-template.ts:57,127` | Brand mismatch |
| F | **Three floating buttons** (call, Messenger, chat) sit along the bottom-right. On mobile they cover product cards and the bottom of the hero image | `chat-widget.component.tsx` | UX |
| G | On mobile, the badge, a three-line headline, the subtitle, two stacked buttons and the stats row fill the first screen. **No product is visible until the visitor scrolls** | `home.feature.tsx` hero | Conversion |
| H | Product cards stack two badges ("NEW ARRIVAL" plus "FRENCH SILICONE EAR CLIP") over the photo, on almost every card | `product-card.component.tsx` | Visual noise |
| I | The cart shows "Complimentary" once the bag reaches ৳1,500, but gives **no nudge before that** ("Add ৳X more for free delivery"). The social plan's bundle strategy depends on that nudge | `cart-drawer.component.tsx:215` | Missed revenue |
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
| 1 | **Palette** | **Full rebrand.** Cool white canvas, slate ink, cobalt as the main action colour, emerald for success and secondary accents. Use the cobalt → emerald gradient sparingly: logo, announcement bar, one word in the hero headline | *Hybrid:* keep the warm ivory canvas and swap only the gold for cobalt and emerald. Softer on jewellery photos, but warm ivory with cool blue looks muddy next to the banner |
| 2 | **Typography** | **One geometric sans for everything** (Plus Jakarta Sans, already in the project). Headings 600–700, close to the banner wordmark. Drop Cormorant Garamond | Keep the serif only on jewellery collection pages. More work, and the two halves of the store feel like different shops |
| 3 | **Shapes** | Replace the arch frames and square buttons with **12 px rounded corners**, matching the rounded feet of the "M". Optionally, one diagonal "ribbon" cut on the hero image, echoing the logo | Keep the arches: they say "jewellery boutique", not "gadgets" |
| 4 | **Navbar tagline** | "Jewelry • Gadgets • Curated Finds", the same as the banner | Drop the tagline and use the icon plus wordmark only |

Phase 0 and Phase 1 below need **none** of these decisions and can start straight away.

---

## 4. Phases

### Phase 0 — Fixes (about half a day, no visual redesign)

| Task | Change |
| :--- | :--- |
| Payment claims (C) | Footer: show only **bKash** and **Cash on Delivery** while card is off (read the same flag checkout uses). Rewrite the default `metadata.description` in `layout.tsx` to match the Open Graph text |
| Comfort & Material (D) | Show it only for jewellery types, or better, store the text per product type (`product_types.care_note`, editable in admin). Gadgets might show "Warranty & Battery" and toys "Age & Safety" |
| Invoice (E) | Tagline becomes "Jewelry • Gadgets • Curated Finds". The help line becomes generic ("Questions about your order?") |
| LCP (J) | Pass `priority` (eager loading plus `fetchPriority="high"`) to the first 4 product cards on `/shop`, and to the first 4 on the home grid |
| Dead code | `hero-slideshow` and `floating-chat` are not imported anywhere. Delete them, or keep them on purpose and say so in ARCHITECTURE §8 |

### Phase 1 — Design tokens (about 1 day, **no visual change**)

Move every storefront colour into Tailwind v4 `@theme` tokens in `globals.css`, then replace the hard-coded hex values with them. **Nothing changes visually in this phase.** It only makes Phase 2 a one-file edit.

```css
@theme {
  --color-canvas:  #FAF7F2;  /* page background      → Phase 2: #F8FAFC */
  --color-surface: #FFFFFF;  /* cards, drawers       → #FFFFFF */
  --color-muted:   #F3EDE4;  /* section bands        → #F1F5F9 */
  --color-ink:     #1C1917;  /* main text            → #0F172A */
  --color-ink-soft:#78716C;  /* secondary text       → #475569 */
  --color-line:    #E7E0D6;  /* borders              → #E2E8F0 */
  --color-brand:   #1C1917;  /* primary buttons      → #1E3A8A (cobalt) */
  --color-brand-hover: #9A7B3E;                    /* → #1D63D6 (bright blue) */
  --color-accent:  #C5A059;  /* eyebrows, icons      → #0D9488 (emerald teal) */
  --color-accent-strong: #9A7B3E;                  /* → #0F766E */
  --color-footer:  #181512;  /* footer, top bar      → #0F172A */
}
```

This produces utilities such as `bg-canvas`, `text-ink`, `border-line`, `bg-brand`, `text-accent`.

**Steps**
1. Add the tokens with **today's** values.
2. Replace values file by file, starting with the shared components (navbar, footer, product card, drawers, quick view), then home, catalog, product detail, account, checkout. A scripted search-and-replace handles most of it (`bg-[#1C1917]` → `bg-ink`, and so on). Review the leftovers by hand.
3. Rename `.boutique-btn-primary`/`-outline` to `.btn-primary`/`.btn-outline` and build them from tokens.
4. **Check:** screenshot home, shop, a product page, checkout and account (desktop and mobile) before and after. They should look identical. `tsc`, `eslint src` and the targeted tests pass.
5. Add a lint rule, or a `grep` in CI, that rejects new `#hex` colours in `src/features` and `src/shared` outside the admin.

### Phase 2 — Rebrand to Cobalt → Emerald (1–2 days, after decisions 1–4)

| Area | Change |
| :--- | :--- |
| **Tokens** | Switch to the right-hand values in the Phase 1 block. Selection colour, focus rings and `--color-accent` follow |
| **Gradient** | One utility: `.brand-gradient { background: linear-gradient(90deg, #1E3A8A, #1D63D6 45%, #0D9488); }` (and a text version). Use it on the announcement-bar hairline, the hero highlight word, and the active nav underline. Nowhere else |
| **Header** | The `melo_icon_192x192.png` "M" next to the wordmark (the admin sidebar already does this) and the new tagline. Bag button in `bg-brand`. Announcement bar in slate `#0F172A` with the gradient hairline underneath |
| **Buttons** | Primary: cobalt fill, white text, 12 px corners, title case or lighter letter-spacing. Hover: bright blue. Outline: slate border that turns cobalt on hover. **WhatsApp stays WhatsApp green** (their brand rule) |
| **Hero** | Replace the arch frame with a rounded image card (optional ribbon cut, decision 3). Use the banner's soft circles and diagonal strokes as subtle background shapes |
| **Product cards** | White card, `border-line`, 12 px corners. Category eyebrow in `text-accent`. **One badge at most** (H): "Sold out" beats "New", and "New" beats the product badge. The rest goes to the product page |
| **Footer** | Slate `#0F172A`, icon plus wordmark, payment badges limited to the methods actually on (from Phase 0) |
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
| 1 — Tokens | ~1 day | — | None |
| 2 — Rebrand | 1–2 days | Phase 1 and decisions 1–4 | **The whole storefront** |
| 3 — Multi-category | 1–2 days | Phase 2 (can overlap) | Navigation, home, product page |
| 4 — Conversion | 1–2 days | Phase 2 | Cart, mobile, home |

**Total: about 5–7 days of development.** Owner work (decisions, hero copy, photography guide) is a few hours.

Suggested timing: Phases 0–2 before the social rebrand posts go out (SOCIAL plan Phase 1), so the profiles and the site match on day one. Phase 3 before the "Gadgets — Drop 01" announcement.

This plan is independent of [API_LAYER_PLAN.md](./API_LAYER_PLAN.md). Both touch `account.feature.tsx` and `checkout.feature.tsx`, so **don't run Phase 1 (token replacement) and the API work on those two files at the same time**. Finish one, then rebase the other.

## 6. How to check each phase

- `npx tsc --noEmit`, `npx eslint src` (zero warnings), and targeted tests for any util that changes.
- Before and after screenshots at 1440 px and 390 px (mobile emulation): home, `/shop`, a product page, `/checkout`, `/account`. Phase 1 must show **no** differences.
- DevTools: the `h1` and body computed fonts are the intended web fonts. Lighthouse shows no LCP lazy-load warning on `/shop`.
- Never place a real order to test checkout on the live database. Stop before **Place order**, or use a separate Supabase project (see API_LAYER_PLAN §4, prerequisite 5).

## 7. When done

Move this file to `docs/archive/` with a status note. Update `docs/reference/ARCHITECTURE.md` (§8 Shared Components, and a short "Design tokens" note). Mark [`archive/DESIGN_REDESIGN_PLAN.md`](../archive/DESIGN_REDESIGN_PLAN.md) as superseded by this plan.
