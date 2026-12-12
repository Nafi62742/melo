/**
 * Category colour themes for the storefront.
 *
 * The palettes themselves live in `src/app/globals.css` (`--store-*` variables).
 * This file only decides which palette a product type (category) uses.
 *
 * - A page that renders `data-store-theme={theme}` switches the whole page
 *   (navbar, footer, drawers) to that palette.
 * - An element with `data-theme-scope={theme}` switches only itself and its children
 *   (used by product cards, so a gadget card keeps gadget colours on a jewelry page).
 */

/** Supported storefront colour palette identifiers. */
export type StoreTheme = 'brand' | 'jewelry' | 'gadgets' | 'toys';

/** All supported storefront colour palettes. */
export const STORE_THEMES: readonly StoreTheme[] = ['brand', 'jewelry', 'gadgets', 'toys'];

/** The MELO brand palette: home page, "All products", search and any category that matches nothing below. */
export const DEFAULT_STORE_THEME: StoreTheme = 'brand';

/**
 * Explicit product-type slug → theme. Add a line here when you create a product type
 * in /admin whose slug the keyword rules below would not recognise.
 */
const THEME_BY_CATEGORY: Record<string, StoreTheme> = {
  earrings: 'jewelry',
  rings: 'jewelry',
  bracelets: 'jewelry',
  necklaces: 'jewelry',
  gadgets: 'gadgets',
  toys: 'toys',
};

/** Fallback for new slugs, e.g. "smart-gadgets" or "plush-toys". */
const THEME_KEYWORDS: ReadonlyArray<[RegExp, StoreTheme]> = [
  [/gadget|tech|electronic|device|gizmo/, 'gadgets'],
  [/toy|plush|puzzle|collectible|kids/, 'toys'],
];

/** Resolves a category slug to its storefront palette via explicit map, keyword match, or default. */
export function storeThemeForCategory(category?: string | null): StoreTheme {
  if (!category) return DEFAULT_STORE_THEME;
  const slug = category.trim().toLowerCase();
  if (!slug || slug === 'all') return DEFAULT_STORE_THEME;

  const explicit = THEME_BY_CATEGORY[slug];
  if (explicit) return explicit;

  for (const [pattern, theme] of THEME_KEYWORDS) {
    if (pattern.test(slug)) return theme;
  }
  return DEFAULT_STORE_THEME;
}
