/**
 * Store-link repository: persists chat and social URLs in `public.store_links` and `localStorage`,
 * broadcasting `STORE_LINKS_UPDATED_EVENT` on local saves. Writes go through `/api/admin/store-links`.
 */

import { StoreLink, StoreLinkCategory } from '../models/store-link.model';
import { adminApi, adminPath } from './admin-api.client';
import { supabaseClient } from './supabase.client';

const STORE_LINKS_STORAGE_KEY = 'melo_store_links';
export const STORE_LINKS_UPDATED_EVENT = 'melo-links-updated';

interface StoreLinkRow {
  key: string;
  label: string;
  url: string;
  category: StoreLinkCategory;
  is_active: boolean;
  updated_at?: string;
}

/**
 * StoreLinkRepository — Handles all database (`public.store_links`) and local storage
 * persistence for storefront chat and social links.
 */
export class StoreLinkRepository {
  /** Reads cached store links from `localStorage`, returning `null` if empty or unavailable. */
  loadLocal(): StoreLink[] | null {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem(STORE_LINKS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as StoreLink[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  /** Writes store links to `localStorage` and dispatches `STORE_LINKS_UPDATED_EVENT`. */
  saveLocal(links: StoreLink[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORE_LINKS_STORAGE_KEY, JSON.stringify(links));
      window.dispatchEvent(new CustomEvent(STORE_LINKS_UPDATED_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  /** Fetches all store links from Supabase ordered by `key`, or `null` if unavailable. */
  async fetchAllFromDb(): Promise<StoreLink[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/store_links?select=*&order=key.asc`,
        {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as StoreLinkRow[];
      return rows.map((r) => ({
        key: r.key,
        label: r.label,
        url: r.url,
        category: r.category,
        isActive: r.is_active,
        updatedAt: r.updated_at,
      }));
    } catch {
      return null;
    }
  }

  /** Upserts a single store link by `key` through `/api/admin/store-links`. */
  async upsertInDb(link: StoreLink): Promise<boolean> {
    return this.upsertBatchInDb([link]);
  }

  /** Batch-upserts store links by `key` through `/api/admin/store-links` (the server stamps `updated_at`). */
  async upsertBatchInDb(links: StoreLink[]): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    if (links.length === 0) return true;
    const payload: StoreLinkRow[] = links.map((l) => ({
      key: l.key,
      label: l.label,
      url: l.url,
      category: l.category,
      is_active: l.isActive,
    }));
    return (await adminApi('/api/admin/store-links', 'POST', { links: payload })).ok;
  }

  /** Deletes a store link by `key` through `/api/admin/store-links/[key]`. */
  async deleteFromDb(key: string): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    return (await adminApi(adminPath('store-links', key), 'DELETE')).ok;
  }
}

export const storeLinkRepository = new StoreLinkRepository();

