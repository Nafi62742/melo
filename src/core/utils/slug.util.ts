/**
 * URL slug helpers for product names and product types.
 */

/** Converts arbitrary text into a lowercase hyphenated URL slug. */
export function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

/** Alias for `slugify`. */
export const generateSlug = slugify;

