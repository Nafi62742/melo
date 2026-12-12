/**
 * Default homepage hero content used on SSR and as fallback before Supabase `store_content` or `localStorage` overrides load.
 */
import { StoreContent } from '../models/store-content.model';

export const DEFAULT_STORE_CONTENT: StoreContent = {
  hero: {
    badge: 'Jewelry • Gadgets • Curated Finds',
    titleLine1: 'Where Little Wonders',
    titleHighlight: 'Light Up.',
    subtitle:
      'Handpicked jewelry, handy gadgets and fun little finds, delivered across Bangladesh. Check your order at the door and pay on delivery.',
    primaryCtaText: 'Shop all',
    primaryCtaLink: '/shop',
    secondaryCtaText: 'Browse categories',
    secondaryCtaLink: '/#categories',
    trustMetrics: [
      { value: '54+', label: 'Curated Pieces' },
      { value: 'bKash', label: 'Mobile payment' },
      { value: 'COD', label: 'All Bangladesh' },
    ],
    primaryProductSlug: 'earring-wreath-flowers',
    primaryProductBadge: 'Signature Piece',
    secondaryProductSlug: 'ring-j008-gold',
    secondaryProductBadge: '316L Steel',
    tickerItems: [
      'Everyday jewelry, gadgets and little finds',
      'Free delivery over ৳1,500',
      'Inspect Before You Pay (COD)',
    ],
  },
};

