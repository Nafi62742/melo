/**
 * Public site address and search-engine text shared by the metadata files
 * (`app/layout.tsx`, `app/sitemap.ts`, `app/robots.ts`, page metadata).
 */

/** The deployed site address, without a trailing slash. Set `NEXT_PUBLIC_SITE_URL` per environment. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://melo-bd.vercel.app').replace(/\/+$/, '');

/** The square logo Google and social sites show for MELO. */
export const SITE_LOGO_PATH = '/melo_icon_512x512.png';

/**
 * Bangla words people search for, per category slug. Pages render in English for search
 * engines (the Bangla switch happens in the browser), so these go into page descriptions and
 * structured data to make the pages findable with Bangla searches. Unknown categories get none.
 */
const CATEGORY_KEYWORDS_BN: Record<string, string> = {
  earrings: 'কানের দুল, ইয়ার ক্লিপ',
  rings: 'আংটি',
  bracelets: 'ব্রেসলেট, চুড়ি',
  necklaces: 'নেকলেস, লকেট',
  gadgets: 'গ্যাজেট',
  toys: 'খেলনা',
};

/** Bangla search words for a category slug, or an empty string. */
export function categoryKeywordsBn(slug: string): string {
  return CATEGORY_KEYWORDS_BN[slug] ?? '';
}

/** One Bangla sentence about ordering, added to page descriptions. */
export const ORDER_LINE_BN = 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি ও বিকাশ পেমেন্ট।';
