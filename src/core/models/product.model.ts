/**
 * Core catalogue product model stored in Supabase `products` (quoted camelCase columns) and `localStorage`.
 */

/** Storefront and admin product record with BDT pricing, stock count, and media paths. */
export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Foreign-key slug referencing `ProductType.slug`. */
  category: string;
  categoryName: string;
  /** Selling price in BDT (৳). */
  priceBDT: number;
  /** Optional crossed-out compare-at price in BDT (৳). */
  originalPriceBDT?: number;
  /** Legacy field name; holds per-piece cost in BDT (৳) and is subtracted directly from `priceBDT` in analytics. */
  costPriceCNY?: number;
  stock: number;
  /** Primary image URL or `/products/*.webp` path. */
  imageUrl: string;
  images?: string[];
  isNew?: boolean;
  isFeatured?: boolean;
  tags?: string[];
}

