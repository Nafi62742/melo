/**
 * Storefront chat and social link model plus fallback defaults read from `NEXT_PUBLIC_*` env vars.
 */

/** Grouping for storefront links (`chat` concierge widgets vs `social` / `other` footer links). */
export type StoreLinkCategory = 'chat' | 'social' | 'other';

/** Configurable external link managed in admin Chat & URLs and synced to Supabase `store_links`. */
export interface StoreLink {
  key: string;
  label: string;
  url: string;
  category: StoreLinkCategory;
  isActive: boolean;
  updatedAt?: string;
}

/** Fallback chat and social links used before DB or localStorage overrides are loaded. */
export const DEFAULT_STORE_LINKS: StoreLink[] = [
  {
    key: 'whatsapp',
    label: 'WhatsApp Concierge',
    url: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
      ? `https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}`
      : 'https://wa.me/8801522111036',
    category: 'chat',
    isActive: true,
  },
  {
    key: 'messenger',
    label: 'Facebook Messenger',
    url: process.env.NEXT_PUBLIC_MESSENGER_USERNAME
      ? `https://m.me/${process.env.NEXT_PUBLIC_MESSENGER_USERNAME}`
      : 'https://www.facebook.com/profile.php?id=61596527274952',
    category: 'chat',
    isActive: true,
  },
  {
    key: 'facebook',
    label: 'Facebook Page',
    url: 'https://www.facebook.com/profile.php?id=61596527274952',
    category: 'social',
    isActive: true,
  },
  {
    key: 'instagram',
    label: 'Instagram',
    url: 'https://instagram.com/melobangladesh',
    category: 'social',
    isActive: true,
  },
];
