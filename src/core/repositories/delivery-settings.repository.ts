/**
 * Delivery-settings repository: the `delivery_settings` row of `public.store_content` plus a
 * `localStorage` copy. Saves go through `PUT /api/admin/delivery-settings`.
 */

import { DeliverySettings } from '../models/delivery.model';
import { adminApi } from './admin-api.client';
import { supabaseClient } from './supabase.client';

export const DELIVERY_SETTINGS_STORAGE_KEY = 'melo_delivery_settings_v1';
export const DELIVERY_SETTINGS_UPDATED_EVENT = 'melo-delivery-settings-updated';

export class DeliverySettingsRepository {
  /** Reads the cached settings, or `null` when nothing was saved on this device. */
  loadLocal(): unknown {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem(DELIVERY_SETTINGS_STORAGE_KEY);
      return stored ? (JSON.parse(stored) as unknown) : null;
    } catch {
      return null;
    }
  }

  /** Caches the settings and tells open pages to re-read them. */
  saveLocal(settings: DeliverySettings): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(DELIVERY_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(DELIVERY_SETTINGS_UPDATED_EVENT));
  }

  /** Reads the saved settings from Supabase, or `null` when missing/unavailable. */
  async fetchFromDb(): Promise<unknown> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/store_content?key=eq.delivery_settings&select=content`,
        { headers: supabaseClient.getHeaders(), cache: 'no-store' }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as Array<{ content: unknown }>;
      return Array.isArray(data) && data[0]?.content ? data[0].content : null;
    } catch {
      return null;
    }
  }

  /** Saves through the admin API; `false` when offline or the save failed. */
  async saveToDb(settings: DeliverySettings): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    return (await adminApi('/api/admin/delivery-settings', 'PUT', { settings })).ok;
  }
}

export const deliverySettingsRepository = new DeliverySettingsRepository();
