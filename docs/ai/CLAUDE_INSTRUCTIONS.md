# MELO — AI Assistant & Claude Instructions

This document outlines mandatory operational and development rules for any AI agent or assistant (including Claude) working on the MELO codebase.

---

## 1. Git & Version Control Rules

1. **NO Autonomous Commits or Pushes:**
   * **NEVER** run `git commit`, `git push`, or alter remote repository state.
   * Committing and pushing code to GitHub/remote is reserved strictly for the repository owner.
   * You may inspect git status (`git status`, `git diff`) to confirm file changes, but never commit them.

---

## 2. Testing Execution Rules

1. **Test Only Related Features:**
   * When developing or refactoring a feature, **ONLY run the specific test file** for that feature or service.
   * Example:
     ```bash
     npx jest src/core/services/product.service.test.ts
     ```
2. **Do NOT Run All Tests Arbitrarily:**
   * **Do NOT execute the full test suite (`npm test` or `npx jest`)** unless the user explicitly commands it (e.g. "run all tests").
   * Keep test feedback fast, targeted, and focused only on the files currently being modified.

---

## 3. Architecture & Code Quality Standards

1. **Maintain 3-Tier Layering** (full details in [`ARCHITECTURE.md`](../reference/ARCHITECTURE.md)):
   * `src/core/`: Models, offline seed data, repositories, services, i18n dictionaries, email templates, and utilities.
     * `core/repositories/` is the **only** place that calls Supabase (`fetch` to PostgREST) or touches `localStorage`.
     * `core/services/` holds domain logic and React contexts, and delegates all I/O to repositories.
   * `src/shared/`: Reusable, presentation-only UI components (Navbar, Footer, ProductCard, CartDrawer, ChatWidget, …).
   * `src/features/`: Feature modules (Home, Catalog, ProductDetail, Checkout, Account, Admin).
   * `src/app/`: Next.js App Router routes that only mount the corresponding feature, plus the `api/` route handlers.
2. **Strict TypeScript (No `any`):**
   * Never use `any`. Always declare explicit interfaces under `src/core/models/`.
3. **Zero Lint Warnings:**
   * Always verify that changes pass `npm run lint` with 0 errors and 0 warnings.
4. **Image Handling:**
   * Do not use raw iPhone `IMG_*` photos for production catalogue items.
   * Use web-optimized `.webp` images located in `public/products/`.
   * When adding new products, convert images using `npm run convert-images` (located in `scripts/convert-to-webp.mjs`).
   * Render images with `SafeImage` from `src/shared/safe-image/safe-image.component.tsx`, not `next/image` directly. It falls back to `public/images/fallback-product.svg` when an image is missing or broken.
5. **Storefront colours:**
   * Never write hex colours in storefront components. Use the theme tokens (`bg-canvas`, `text-ink`, `border-line`, `bg-brand`, `text-accent`, `bg-night` …) from `src/app/globals.css`; ESLint fails on hex. Category palettes (jewelry, gadgets, toys) switch by overriding those tokens. See ARCHITECTURE.md §8, "Storefront colours and category themes".
6. **Bilingual UI:**
   * User-facing storefront text goes in both `src/core/i18n/en.ts` and `src/core/i18n/bn.ts`; read it through `useI18n()`.
7. **Next.js Version:**
   * This project uses Next.js 16. Read [`AGENTS.md`](./AGENTS.md) and the guides in `node_modules/next/dist/docs/` before changing routing, caching, or config.

---

## 4. Documentation

1. When you change behaviour that a doc in `docs/` describes (business rules, env vars, SQL, admin tabs, commands), update that doc in the same change.
   * Docs are grouped into `reference/`, `setup/`, `plans/`, `archive/` and `ai/`. Put new docs in the matching folder (see [`docs/README.md`](../README.md)).
2. [`ARCHITECTURE.md`](../reference/ARCHITECTURE.md) is the source of truth for how the code works. The planning documents are historical.

