/**
 * Product-type repository: persists category definitions in `public.product_types` and `localStorage`,
 * broadcasting `PRODUCT_TYPES_UPDATED_EVENT` on local saves. Writes go through `/api/admin/product-types`.
 */

import { ProductType } from '../models/product-type.model';
import { adminApi, adminPath } from './admin-api.client';
import { supabaseClient } from './supabase.client';

const PRODUCT_TYPES_STORAGE_KEY = 'melo_product_types_v1';
export const PRODUCT_TYPES_UPDATED_EVENT = 'melo-product-types-updated';

interface ProductTypeRow {
  slug: string;
  name: string;
  description: string;
  created_at?: string;
}

/**
 * ProductTypeRepository — Handles all database (`public.product_types`) and local storage
 * persistence for product categories/types.
 */
export class ProductTypeRepository {
  /** Reads cached product types from `localStorage`, returning `null` if empty or unavailable. */
  loadLocal(): ProductType[] | null {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem(PRODUCT_TYPES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as ProductType[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  /** Writes product types to `localStorage` and dispatches `PRODUCT_TYPES_UPDATED_EVENT`. */
  saveLocal(productTypes: ProductType[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(PRODUCT_TYPES_STORAGE_KEY, JSON.stringify(productTypes));
      window.dispatchEvent(new CustomEvent(PRODUCT_TYPES_UPDATED_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  /** Fetches all product types from Supabase ordered by `created_at`, or `null` if unavailable. */
  async fetchAllFromDb(): Promise<ProductType[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/product_types?select=*&order=created_at.asc`,
        {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as ProductTypeRow[];
      return rows.map((r) => ({
        slug: r.slug,
        name: r.name,
        description: r.description || '',
        createdAt: r.created_at,
      }));
    } catch {
      return null;
    }
  }

  /** Upserts a single product type by `slug` through `/api/admin/product-types`. */
  async upsertInDb(productType: ProductType): Promise<boolean> {
    return this.upsertBatchInDb([productType]);
  }

  /** Batch-upserts product types by `slug` through `/api/admin/product-types`. */
  async upsertBatchInDb(productTypes: ProductType[]): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    if (productTypes.length === 0) return true;
    const payload: ProductTypeRow[] = productTypes.map((pt) => ({
      slug: pt.slug,
      name: pt.name,
      description: pt.description || '',
    }));
    return (await adminApi('/api/admin/product-types', 'POST', { productTypes: payload })).ok;
  }

  /** Deletes a product type by `slug` through `/api/admin/product-types/[slug]`. */
  async deleteFromDb(slug: string): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    return (await adminApi(adminPath('product-types', slug), 'DELETE')).ok;
  }
}

export const productTypeRepository = new ProductTypeRepository();

