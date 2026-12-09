/**
 * Product catalogue repository: persists products in `public.products` and `localStorage`
 * (`melo_products_catalogue_v3`), with partial PATCH updates and compare-and-set stock adjustments.
 */

import { Product } from '../models/product.model';
import { supabaseClient } from './supabase.client';

export const PRODUCTS_STORAGE_KEY = 'melo_products_catalogue_v3';
export const PRODUCTS_UPDATED_EVENT = 'melo-products-updated';

/** Fields of a product that can be changed with a partial update (everything except the id). */
export type ProductFields = Partial<Omit<Product, 'id'>>;

/** Result of a database write. `skipped` means Supabase is not configured (offline mode). */
export type DbWriteResult = 'ok' | 'missing' | 'failed' | 'skipped';

/** Result of a stock change: the stock the database now holds, when known. */
export interface StockWriteResult {
  status: DbWriteResult;
  stock?: number;
}

/** How many times a stock change is retried when another write got there first. */
const STOCK_RETRY_LIMIT = 5;

/** Copy of a product without `stock`, so a bulk save cannot overwrite live stock. */
export function withoutStock(product: Product): Omit<Product, 'stock'> {
  const copy: Partial<Product> = { ...product };
  delete copy.stock;
  return copy as Omit<Product, 'stock'>;
}

/**
 * ProductRepository — Handles all database (`public.products`) and local storage
 * persistence for catalogue products. Supabase is synced when configured, with
 * offline-first local storage fallback.
 */
export class ProductRepository {
  /** True when Supabase keys are set; otherwise the catalogue lives only in this browser. */
  isConfigured(): boolean {
    return supabaseClient.isConfigured();
  }

  /** Notify listeners in the current tab that the catalogue changed. */
  notifyUpdated(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(PRODUCTS_UPDATED_EVENT));
  }

  /** Reads the cached catalogue from `localStorage`, returning `null` if empty or unavailable. */
  loadLocal(): Product[] | null {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Product[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  /** Writes the catalogue to `localStorage` and dispatches `PRODUCTS_UPDATED_EVENT`. */
  saveLocal(products: Product[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
      this.notifyUpdated();
    } catch {
      // ignore storage errors
    }
  }

  /** Fetches all products from Supabase (`cache: 'no-store'`), or `null` if unavailable. */
  async fetchAllFromDb(): Promise<Product[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(`${supabaseClient.baseUrl}/rest/v1/products?select=*&order=id.asc`, {
        headers: supabaseClient.getHeaders(),
        cache: 'no-store',
      });
      if (!res.ok) return null;
      return (await res.json()) as Product[];
    } catch {
      return null;
    }
  }

  /**
   * Current rows for the given product ids, read fresh (no cache). Ids with no row are
   * simply missing from the result. Null when the database could not be read.
   */
  async fetchByIdsFromDb(ids: string[]): Promise<Product[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    if (ids.length === 0) return [];
    const list = ids.map((id) => `"${id.replace(/["\\]/g, '')}"`).join(',');
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/products?select=*&id=in.${encodeURIComponent(`(${list})`)}`,
        { headers: supabaseClient.getHeaders(), cache: 'no-store' }
      );
      if (!res.ok) return null;
      return (await res.json()) as Product[];
    } catch {
      return null;
    }
  }

  /** Fetches a single product by slug from Supabase (ISR `revalidate: 60`), used by `/product/[slug]`. */
  async fetchBySlugFromDb(slug: string): Promise<Product | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/products?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`,
        {
          headers: supabaseClient.getHeaders(),
          next: { revalidate: 60 },
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as Product[];
      return rows[0] ?? null;
    } catch {
      return null;
    }
  }

  /** Fetches all product slugs from Supabase (ISR `revalidate: 60`) for static param generation. */
  async fetchAllSlugsFromDb(): Promise<string[]> {
    if (!supabaseClient.isConfigured()) return [];
    try {
      const res = await fetch(`${supabaseClient.baseUrl}/rest/v1/products?select=slug`, {
        headers: supabaseClient.getHeaders(),
        next: { revalidate: 60 },
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as Array<{ slug: string }>;
      return rows.map((r) => r.slug).filter(Boolean);
    } catch {
      return [];
    }
  }

  /** Upserts a full product row in Supabase (overwrites all columns including `stock`). */
  async upsertInDb(product: Product): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    try {
      const res = await fetch(`${supabaseClient.baseUrl}/rest/v1/products`, {
        method: 'POST',
        headers: supabaseClient.getHeaders({
          Prefer: 'resolution=merge-duplicates,return=representation',
        }),
        body: JSON.stringify(product),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Update only the given columns of one product. Unlike `upsertInDb`, this never
   * touches columns that were not passed (in particular `stock`).
   * Returns `missing` when no row has this id.
   */
  async patchInDb(productId: string, fields: ProductFields): Promise<DbWriteResult> {
    if (!supabaseClient.isConfigured()) return 'skipped';
    if (Object.keys(fields).length === 0) return 'ok';
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/products?id=eq.${encodeURIComponent(productId)}`,
        {
          method: 'PATCH',
          headers: supabaseClient.getHeaders({ Prefer: 'return=representation' }),
          body: JSON.stringify(fields),
        }
      );
      if (!res.ok) return 'failed';
      const rows = (await res.json()) as unknown[];
      return Array.isArray(rows) && rows.length > 0 ? 'ok' : 'missing';
    } catch {
      return 'failed';
    }
  }

  /**
   * Change stock by `delta` without losing changes made elsewhere.
   * Reads the current stock, then writes the new value only if the stock is still
   * what was read ("compare and set"). If another order or admin changed it in
   * between, nothing is written and it tries again with the fresh value.
   * Stock never goes below 0.
   */
  async adjustStockInDb(productId: string, delta: number): Promise<StockWriteResult> {
    if (!supabaseClient.isConfigured()) return { status: 'skipped' };
    const idFilter = `id=eq.${encodeURIComponent(productId)}`;
    try {
      for (let attempt = 0; attempt < STOCK_RETRY_LIMIT; attempt++) {
        const readRes = await fetch(`${supabaseClient.baseUrl}/rest/v1/products?select=stock&${idFilter}`, {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        });
        if (!readRes.ok) return { status: 'failed' };
        const rows = (await readRes.json()) as Array<{ stock: number }>;
        if (!Array.isArray(rows) || rows.length === 0) return { status: 'missing' };

        const current = Number(rows[0].stock) || 0;
        const next = Math.max(0, current + delta);
        if (next === current) return { status: 'ok', stock: current };

        const writeRes = await fetch(`${supabaseClient.baseUrl}/rest/v1/products?${idFilter}&stock=eq.${current}`, {
          method: 'PATCH',
          headers: supabaseClient.getHeaders({ Prefer: 'return=representation' }),
          body: JSON.stringify({ stock: next }),
        });
        if (!writeRes.ok) return { status: 'failed' };
        const written = (await writeRes.json()) as unknown[];
        if (Array.isArray(written) && written.length > 0) return { status: 'ok', stock: next };
        // Stock changed since it was read: try again with the new value.
      }
      return { status: 'failed' };
    } catch {
      return { status: 'failed' };
    }
  }

  /** Ids of every product row in the database, or null when they could not be read. */
  async fetchAllIdsFromDb(): Promise<Set<string> | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(`${supabaseClient.baseUrl}/rest/v1/products?select=id`, {
        headers: supabaseClient.getHeaders(),
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{ id: string }>;
      return new Set(rows.map((r) => r.id));
    } catch {
      return null;
    }
  }

  /** Batch-upserts full or stock-omitted (`withoutStock`) product rows in Supabase. */
  async upsertBatchInDb(products: Array<Product | Omit<Product, 'stock'>>): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    if (products.length === 0) return true;
    try {
      const res = await fetch(`${supabaseClient.baseUrl}/rest/v1/products`, {
        method: 'POST',
        headers: supabaseClient.getHeaders({
          Prefer: 'resolution=merge-duplicates',
        }),
        body: JSON.stringify(products),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Deletes a product row by `id` from Supabase. */
  async deleteFromDb(productId: string): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/products?id=eq.${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          headers: supabaseClient.getHeaders(),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const productRepository = new ProductRepository();
