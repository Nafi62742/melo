'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/core/i18n/i18n.context';
import {
  Truck,
  ShieldCheck,
  HeartHandshake,
  PhoneCall,
  Sparkles,
  CreditCard,
  ExternalLink,
} from 'lucide-react';
import { storeLinkService, STORE_LINKS_UPDATED_EVENT } from '@/core/services/store-link.service';
import {
  productTypeService,
  DEFAULT_PRODUCT_TYPES,
  PRODUCT_TYPES_UPDATED_EVENT,
} from '@/core/services/product-type.service';
import { DEFAULT_STORE_LINKS } from '@/core/models/store-link.model';

const subscribeLinks = (callback: () => void) => {
  window.addEventListener(STORE_LINKS_UPDATED_EVENT, callback);
  return () => window.removeEventListener(STORE_LINKS_UPDATED_EVENT, callback);
};

const subscribeTypes = (callback: () => void) => {
  window.addEventListener(PRODUCT_TYPES_UPDATED_EVENT, callback);
  return () => window.removeEventListener(PRODUCT_TYPES_UPDATED_EVENT, callback);
};

export function Footer() {
  const pathname = usePathname();
  const { t } = useI18n();
  const links = useSyncExternalStore(
    subscribeLinks,
    () => storeLinkService.getAllLinks(),
    () => DEFAULT_STORE_LINKS
  );
  const productTypes = useSyncExternalStore(
    subscribeTypes,
    () => productTypeService.getAllProductTypes(),
    () => DEFAULT_PRODUCT_TYPES
  );

  // Hide storefront footer on admin dashboard
  if (pathname?.startsWith('/admin')) {
    return null;
  }

  const activeSocialAndCustomLinks = links.filter((l) => l.isActive && Boolean(l.url));
  return (
    <footer className="bg-night text-canvas border-t border-night-line">
      {/* Top Boutique Service Guarantees Bar */}
      <div className="border-b border-night-line">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:divide-x lg:divide-night-line">
            <div className="flex items-start gap-4 lg:pr-6">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center border border-accent/40 bg-accent/10 text-accent">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <div className="font-serif-display text-lg font-medium text-canvas">
                  {t.footer.nationwideTitle}
                </div>
                <div className="mt-0.5 text-xs text-ink-subtle">
                  {t.footer.nationwideDesc}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-4 lg:px-6">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center border border-accent/40 bg-accent/10 text-accent">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <div className="font-serif-display text-lg font-medium text-canvas">
                  {t.footer.paymentTitle}
                </div>
                <div className="mt-0.5 text-xs text-ink-subtle">
                  {t.footer.paymentDesc}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-4 lg:px-6">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center border border-accent/40 bg-accent/10 text-accent">
                <HeartHandshake className="w-4 h-4" />
              </div>
              <div>
                <div className="font-serif-display text-lg font-medium text-canvas">
                  {t.footer.clipsTitle}
                </div>
                <div className="mt-0.5 text-xs text-ink-subtle">
                  {t.footer.clipsDesc}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-4 lg:pl-6">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center border border-accent/40 bg-accent/10 text-accent">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <div className="font-serif-display text-lg font-medium text-canvas">
                  {t.footer.supportTitle}
                </div>
                <div className="mt-0.5 text-xs text-ink-subtle">
                  {t.footer.supportDesc}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Editorial Footer Columns */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-night-line">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-block">
              <span className="font-serif-display text-3xl font-semibold tracking-[0.28em] text-canvas">
                MELO
              </span>
              <span className="block text-[9px] uppercase tracking-[0.3em] text-accent mt-1">
                {t.footer.brandTagline}
              </span>
            </Link>
            <p className="text-xs text-ink-subtle max-w-sm leading-relaxed">
              {t.footer.brandAbout}
            </p>
            <div className="inline-flex items-center gap-2 text-xs italic font-serif-display text-accent-soft">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>&ldquo;{t.footer.brandMotto}&rdquo;</span>
            </div>

            {activeSocialAndCustomLinks.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                {activeSocialAndCustomLinks.map((item) => (
                  <a
                    key={item.key}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border border-night-line bg-night-raised px-3 py-1.5 text-[11px] text-accent-soft hover:border-accent hover:text-canvas transition"
                  >
                    <span>{item.label}</span>
                    <ExternalLink className="w-3 h-3 text-accent" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Curated Collections */}
          <div className="md:col-span-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-soft mb-4">
              {t.footer.collectionsTitle}
            </div>
            <ul className="space-y-2.5 text-xs text-ink-subtle">
              {productTypes.map((pt) => (
                <li key={pt.slug}>
                  <Link
                    href={`/shop?category=${pt.slug}`}
                    className="hover:text-accent transition"
                  >
                    {pt.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/shop" className="hover:text-accent transition">
                  {t.footer.allPieces}
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-accent transition">
                  {t.footer.trackAccount}
                </Link>
              </li>
            </ul>
          </div>

          {/* Client Care */}
          <div className="md:col-span-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-soft mb-4">
              {t.footer.clientCareTitle}
            </div>
            <ul className="space-y-2.5 text-xs text-ink-subtle">
              <li>
                <span className="hover:text-canvas transition cursor-pointer">
                  {t.footer.deliveryRates}
                </span>
              </li>
              <li>
                <span className="hover:text-canvas transition cursor-pointer">
                  {t.footer.doorstepCheck}
                </span>
              </li>
              <li>
                <span className="hover:text-canvas transition cursor-pointer">
                  {t.footer.siliconeComfort}
                </span>
              </li>
              <li>
                <span className="hover:text-canvas transition cursor-pointer">
                  {t.footer.careInstructions}
                </span>
              </li>
            </ul>
          </div>

          {/* Payment Badges: Card & bKash Preferred + COD */}
          <div className="md:col-span-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-soft mb-4">
              {t.checkout.paymentMethod}
            </div>
            <div className="flex flex-col gap-2 text-[11px] font-medium">
              <div className="flex items-center justify-between border border-accent/50 bg-night-raised px-3 py-1.5 text-canvas">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                  <span>Visa / Mastercard</span>
                </span>
                <span className="text-[9px] uppercase tracking-wider text-accent font-semibold">
                  Preferred
                </span>
              </div>
              <div className="flex items-center justify-between border border-pink-900/60 bg-pink-950/40 px-3 py-1.5 text-pink-200">
                <span>bKash Payment</span>
                <span className="text-[9px] uppercase tracking-wider text-pink-300 font-semibold">
                  Preferred
                </span>
              </div>
              <div className="flex items-center justify-between border border-night-line-strong bg-brand px-3 py-1.5 text-ink-subtle">
                <span>Cash on Delivery (COD)</span>
                <span className="text-[9px] uppercase tracking-wider text-ink-muted">
                  Available
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-ink-muted gap-4">
          <div>{t.footer.copyright}</div>
          <div className="flex items-center gap-6">
            <Link href="/shop" className="hover:text-accent transition">
              {t.catalog.breadcrumb}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
