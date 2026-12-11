/**
 * Display metadata model for storefront product categories.
 */

/** Storefront category card metadata (slug, copy, and display item count). */
export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  itemCount: number;
  imageUrl?: string;
}

