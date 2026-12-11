/**
 * Editable homepage hero content schema persisted as JSON in Supabase `store_content` (`key = 'home_content'`).
 */

/** Single value/label stat shown in the homepage hero trust strip. */
export interface HeroTrustMetric {
  value: string;
  label: string;
}

/** Editable copy, CTAs, showcase product slugs, trust metrics, and ticker items for the homepage hero. */
export interface HeroContent {
  badge: string;
  titleLine1: string;
  titleHighlight: string;
  subtitle: string;
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
  /** Fixed 3-item tuple rendered beneath the hero CTAs. */
  trustMetrics: [HeroTrustMetric, HeroTrustMetric, HeroTrustMetric];
  /** Product slug resolved against the catalogue for the main hero showcase card. */
  primaryProductSlug: string;
  primaryProductBadge: string;
  /** Product slug resolved against the catalogue for the secondary hero showcase card. */
  secondaryProductSlug: string;
  secondaryProductBadge: string;
  tickerItems: string[];
}

/** Root container for editable storefront content sections. */
export interface StoreContent {
  hero: HeroContent;
}

