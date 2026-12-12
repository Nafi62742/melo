'use client';

/**
 * Delivery settings service and `useDeliverySettings()` hook. Pages read the cached copy at once,
 * then the database copy replaces it when it arrives. Server render uses the defaults.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { DeliverySettings } from '../models/delivery.model';
import { DEFAULT_DELIVERY_SETTINGS } from '../data/delivery.data';
import { fillDeliveryText, normalizeDeliverySettings } from '../utils/delivery.util';
import { useI18n } from '../i18n/i18n.context';
import {
  deliverySettingsRepository,
  DELIVERY_SETTINGS_STORAGE_KEY,
  DELIVERY_SETTINGS_UPDATED_EVENT,
} from '../repositories/delivery-settings.repository';

export { DELIVERY_SETTINGS_UPDATED_EVENT };

class DeliverySettingsService {
  private settings: DeliverySettings | null = null;
  private syncing: Promise<DeliverySettings> | null = null;

  /** Current settings (cached copy, or defaults before anything was saved). */
  get(): DeliverySettings {
    if (!this.settings) {
      if (typeof window === 'undefined') return DEFAULT_DELIVERY_SETTINGS;
      this.settings = normalizeDeliverySettings(deliverySettingsRepository.loadLocal());
    }
    return this.settings;
  }

  /** Forgets the cached copy so the next read picks up a save made in another tab. */
  reload(): void {
    this.settings = null;
  }

  /** Saves on this device at once and to the database in the background; resolves `false` if the database save failed. */
  async save(next: DeliverySettings): Promise<boolean> {
    this.settings = normalizeDeliverySettings(next);
    deliverySettingsRepository.saveLocal(this.settings);
    return deliverySettingsRepository.saveToDb(this.settings);
  }

  /** Loads the database copy again (e.g. after checkout was told the prices changed). */
  refresh(): Promise<DeliverySettings> {
    this.syncing = null;
    return this.syncFromDatabase();
  }

  /** Loads the database copy once per page load (later calls reuse it). */
  syncFromDatabase(): Promise<DeliverySettings> {
    if (!this.syncing) {
      this.syncing = deliverySettingsRepository.fetchFromDb().then((remote) => {
        if (remote) {
          this.settings = normalizeDeliverySettings(remote);
          deliverySettingsRepository.saveLocal(this.settings);
        }
        return this.get();
      });
    }
    return this.syncing;
  }
}

export const deliverySettingsService = new DeliverySettingsService();

const subscribe = (callback: () => void) => {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== DELIVERY_SETTINGS_STORAGE_KEY) return;
    deliverySettingsService.reload();
    callback();
  };
  window.addEventListener(DELIVERY_SETTINGS_UPDATED_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DELIVERY_SETTINGS_UPDATED_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
};

/** Returns a function that fills `{inside}`, `{outside}`, `{free}`, `{cod}` and `{days}` in translated text. */
export function useDeliveryText(): (template: string) => string {
  const settings = useDeliverySettings();
  const { language } = useI18n();
  return (template: string) => fillDeliveryText(template, settings, language === 'bn' ? 'bn' : 'en');
}

/** Live delivery settings for client components. */
export function useDeliverySettings(): DeliverySettings {
  useEffect(() => {
    void deliverySettingsService.syncFromDatabase();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => deliverySettingsService.get(),
    () => DEFAULT_DELIVERY_SETTINGS
  );
}
