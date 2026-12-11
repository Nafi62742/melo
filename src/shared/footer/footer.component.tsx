'use client';

/**
 * Storefront site footer mounted in the root layout (hidden on `/admin` routes).
 * Subscribes to `storeLinkService` and `productTypeService` update events via `useSyncExternalStore`.
 */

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
  ArrowUpRight,
} from 'lucide-react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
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

/** Renders service guarantees, brand info, dynamic collection/social links, and payment badges. */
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
  const guarantees = [
    { icon: Truck, title: t.footer.nationwideTitle, desc: t.footer.nationwideDesc },
    { icon: CreditCard, title: t.footer.paymentTitle, desc: t.footer.paymentDesc },
    { icon: HeartHandshake, title: t.footer.clipsTitle, desc: t.footer.clipsDesc },
    { icon: PhoneCall, title: t.footer.supportTitle, desc: t.footer.supportDesc },
  ];
  const columnTitle = 'flex items-center gap-2 mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-soft';
  const footerLink = 'group inline-flex items-center transition hover:text-canvas';

  return (
    <footer className="relative overflow-hidden bg-night text-canvas">
      <div className="h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />

      {/* Service guarantees */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {guarantees.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="group flex flex-col sm:flex-row items-start gap-3 sm:gap-4 rounded-2xl border border-night-line bg-night-raised/60 p-4 sm:p-5 transition hover:border-accent/50"
            >
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent ring-1 ring-accent/30 transition group-hover:bg-accent/20">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="font-serif-display text-base sm:text-lg font-medium leading-tight text-canvas">
                  {title}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs leading-relaxed text-ink-subtle">{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main columns */}
      <div className="border-t border-night-line">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-10">
          <div className="grid grid-cols-2 md:grid-cols-12 gap-x-6 gap-y-10">
            {/* Brand */}
            <div className="col-span-2 md:col-span-5 space-y-5">
              <Link href="/" className="group inline-flex items-center gap-3.5">
                <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-lg transition-transform duration-300 group-hover:-rotate-3">
                  <SafeImage
                    src="/melo_icon_192x192.png"
                    alt=""
                    width={48}
                    height={48}
                    className="h-full w-full object-contain p-1.5"
                  />
                </span>
                <span className="flex flex-col leading-none">
                  <span className="font-serif-display text-3xl font-semibold tracking-[0.26em] text-canvas">MELO</span>
                  <span className="mt-1.5 text-[9px] uppercase tracking-[0.3em] text-accent">
                    {t.footer.brandTagline}
                  </span>
                </span>
              </Link>
              <p className="text-xs text-ink-subtle max-w-sm leading-relaxed">{t.footer.brandAbout}</p>
              <div className="flex items-start gap-2.5 max-w-sm border-l-2 border-accent/60 pl-3 text-sm italic font-serif-display text-accent-soft">
                <Sparkles className="mt-0.5 w-3.5 h-3.5 shrink-0 text-accent" />
                <span>&ldquo;{t.footer.brandMotto}&rdquo;</span>
              </div>

              {activeSocialAndCustomLinks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeSocialAndCustomLinks.map((item) => (
                    <a
                      key={item.key}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-center gap-1.5 rounded-full border border-night-line bg-night-raised px-3.5 py-1.5 text-[11px] font-medium text-accent-soft transition hover:border-accent hover:bg-night-hover hover:text-canvas"
                    >
                      <span>{item.label}</span>
                      <ExternalLink className="w-3 h-3 text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Collections */}
            <div className="col-span-1 md:col-span-2">
              <div className={columnTitle}>
                <span className="h-px w-4 bg-accent" />
                {t.footer.collectionsTitle}
              </div>
              <ul className="space-y-2.5 text-xs text-ink-subtle">
                {productTypes.map((pt) => (
                  <li key={pt.slug}>
                    <Link href={`/shop?category=${pt.slug}`} className={footerLink}>
                      <span className="h-px w-0 bg-accent transition-all duration-300 group-hover:mr-1.5 group-hover:w-2.5" />
                      {pt.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/shop" className={footerLink}>
                    <span className="h-px w-0 bg-accent transition-all duration-300 group-hover:mr-1.5 group-hover:w-2.5" />
                    {t.footer.allPieces}
                  </Link>
                </li>
                <li>
                  <Link href="/account" className={footerLink}>
                    <span className="h-px w-0 bg-accent transition-all duration-300 group-hover:mr-1.5 group-hover:w-2.5" />
                    {t.footer.trackAccount}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Client care (information only) */}
            <div className="col-span-1 md:col-span-2">
              <div className={columnTitle}>
                <span className="h-px w-4 bg-accent" />
                {t.footer.clientCareTitle}
              </div>
              <ul className="space-y-2.5 text-xs text-ink-subtle">
                {[t.footer.deliveryRates, t.footer.doorstepCheck, t.footer.siliconeComfort, t.footer.careInstructions].map(
                  (item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent/70" />
                      <span>{item}</span>
                    </li>
                  )
                )}
              </ul>
            </div>

            {/* Payment methods */}
            <div className="col-span-2 md:col-span-3">
              <div className={columnTitle}>
                <span className="h-px w-4 bg-accent" />
                {t.checkout.paymentMethod}
              </div>
              <div className="grid gap-2 text-[11px] font-medium">
                <div className="flex items-center justify-between rounded-xl border border-accent/40 bg-night-raised px-3.5 py-2.5 text-canvas">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-accent" />
                    <span>Visa / Mastercard</span>
                  </span>
                  <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-accent">
                    Preferred
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-pink-900/60 bg-pink-950/40 px-3.5 py-2.5 text-pink-200">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-pink-400" />
                    <span>bKash Payment</span>
                  </span>
                  <span className="rounded-full bg-pink-400/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-pink-300">
                    Preferred
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-night-line-strong bg-night-raised px-3.5 py-2.5 text-ink-subtle">
                  <span className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-ink-subtle" />
                    <span>Cash on Delivery (COD)</span>
                  </span>
                  <span className="rounded-full bg-canvas/5 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                    Available
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Oversized wordmark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none overflow-hidden text-center font-serif-display font-semibold leading-[0.8] tracking-[0.2em] pl-[0.2em] text-[24vw] lg:text-[220px] text-transparent [-webkit-text-stroke:1px_var(--store-night-line-strong)]"
      >
        MELO
      </div>

      {/* Bottom bar (extra bottom space on mobile so the chat button never covers it) */}
      <div className="relative border-t border-night-line bg-night">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-5 text-[11px] text-ink-subtle">
          <div>{t.footer.copyright}</div>
          <Link
            href="/shop"
            className="group inline-flex items-center gap-1.5 uppercase tracking-[0.16em] font-semibold text-accent-soft hover:text-canvas transition"
          >
            {t.catalog.breadcrumb}
            <ArrowUpRight className="w-3.5 h-3.5 text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
