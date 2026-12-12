'use client';

/**
 * Storefront site footer mounted in the root layout (hidden on `/admin` routes).
 * Subscribes to `storeLinkService` and `productTypeService` update events via `useSyncExternalStore`.
 */

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/core/i18n/i18n.context';
import { useDeliveryText } from '@/core/services/delivery-settings.service';
import {
  Truck,
  HeartHandshake,
  PhoneCall,
  CreditCard,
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

/** Renders short service promises, brand info, shop/help links and social links. */
export function Footer() {
  const pathname = usePathname();
  const { t } = useI18n();
  const dt = useDeliveryText();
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
  const columnTitle = 'mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-soft';
  const footerLink = 'transition hover:text-canvas';

  return (
    <footer className="relative bg-night text-canvas">
      <div className="h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />

      {/* Service promises: one short line each */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-5 py-7 lg:grid-cols-4 lg:py-8">
          {guarantees.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-tight text-canvas">{title}</span>
                <span className="block text-xs text-ink-subtle">{desc}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Brand and links */}
      <div className="border-t border-night-line">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-12 lg:px-8">
          <div className="col-span-2 md:col-span-6">
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
                <SafeImage
                  src="/melo_icon_192x192.png"
                  alt=""
                  width={40}
                  height={40}
                  className="h-full w-full object-contain p-1"
                />
              </span>
              <span className="font-serif-display text-2xl tracking-[0.2em] text-canvas">MELO</span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-subtle">{t.footer.brandAbout}</p>
          </div>

          <nav className="col-span-1 md:col-span-3" aria-label={t.footer.collectionsTitle}>
            <h2 className={columnTitle}>{t.footer.collectionsTitle}</h2>
            <ul className="space-y-2.5 text-sm text-ink-subtle">
              {productTypes.map((pt) => (
                <li key={pt.slug}>
                  <Link href={`/shop?category=${pt.slug}`} className={footerLink}>
                    {pt.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/shop" className={footerLink}>
                  {t.footer.allPieces}
                </Link>
              </li>
            </ul>
          </nav>

          <div className="col-span-1 md:col-span-3">
            <h2 className={columnTitle}>{t.footer.clientCareTitle}</h2>
            <ul className="space-y-2.5 text-sm text-ink-subtle">
              <li>
                <Link href="/account" className={footerLink}>
                  {t.footer.trackAccount}
                </Link>
              </li>
              <li className="text-xs leading-relaxed">{dt(t.footer.deliveryRates)}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom bar, kept to the left so the floating chat buttons never cover it */}
      <div className="border-t border-night-line">
        <div className="mx-auto flex max-w-7xl flex-col-reverse items-center gap-x-8 gap-y-3 px-4 pb-24 pt-5 text-xs text-ink-subtle sm:flex-row sm:px-6 lg:px-8 lg:pb-5">
          <div>
            © {new Date().getFullYear()} {t.footer.copyright}
          </div>
          {activeSocialAndCustomLinks.length > 0 && (
            <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              {activeSocialAndCustomLinks.map((item) => (
                <li key={item.key}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-canvas"
                  >
                    {item.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
