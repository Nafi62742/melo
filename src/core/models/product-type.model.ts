/**
 * Product category taxonomy model backed by Supabase `product_types` (`products.category` references `slug`).
 */

/** Editable product category definition managed in admin and used for catalogue filtering. */
export interface ProductType {
  slug: string;
  name: string;
  description: string;
  createdAt?: string;
}

