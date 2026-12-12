'use client';

/**
 * Category navigation for the storefront header.
 *
 * - `ShopMenu`: desktop "Shop" button that opens a panel of category tiles
 *   (picture, name, item count) plus "All products". Works for any number of
 *   product types, so adding Gadgets or Toys never overflows the header.
 * - `CategoryTiles`: the same categories as a 2-column grid for the mobile drawer.
 * - `useShopCategories`: product types from /admin → Product Types with their
 *   item counts and a cover picture (the first product of that type).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, LayoutGrid } from 'lucide-react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { productService, PRODUCTS_UPDATED_EVENT } from '@/core/services/product.service';
import { ProductType } from '@/core/models/product-type.model';
import { Product } from '@/core/models/product.model';
import { useI18n } from '@/core/i18n/i18n.context';
import { storeThemeForCategory } from '@/core/utils/store-theme.util';

/** One category as shown in the menu. */
export interface ShopCategory {
  slug: string;
  label: string;
  count: number;
  imageUrl?: string;
}

const NO_PRODUCTS: Product[] = [];

// A copy of the product list, refreshed on every update event. The service edits
// products in place, so its own array can't be used as a change signal.
let productsSnapshot: Product[] | null = null;

const subscribeProducts = (callback: () => void) => {
  const onUpdate = () => {
    productsSnapshot = null;
    callback();
  };
  window.addEventListener(PRODUCTS_UPDATED_EVENT, onUpdate);
  return () => window.removeEventListener(PRODUCTS_UPDATED_EVENT, onUpdate);
};

const getProductsSnapshot = () => {
  if (!productsSnapshot) productsSnapshot = [...productService.getAllProducts()];
  return productsSnapshot;
};

/** Product types with item counts and cover pictures, in the admin's order. */
export function useShopCategories(
  productTypes: ProductType[],
  labelFor: (slug: string, fallbackName: string) => string
) {
  const products = useSyncExternalStore(
    subscribeProducts,
    getProductsSnapshot,
    () => NO_PRODUCTS
  );

  const categories: ShopCategory[] = useMemo(
    () =>
      productTypes.map((pt) => {
        const ofType = products.filter((p) => p.category === pt.slug);
        return {
          slug: pt.slug,
          label: labelFor(pt.slug, pt.name),
          count: ofType.length,
          imageUrl: ofType.find((p) => p.imageUrl)?.imageUrl,
        };
      }),
    [productTypes, products, labelFor]
  );

  return { categories, total: products.length };
}

function CategoryThumb({ category, sizes }: { category: ShopCategory; sizes: string }) {
  return (
    <span className="relative block aspect-square w-full overflow-hidden rounded-lg bg-muted">
      {category.imageUrl && (
        <SafeImage
          src={category.imageUrl}
          alt=""
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      )}
    </span>
  );
}

interface ShopMenuProps {
  categories: ShopCategory[];
  total: number;
  activeSlug: string | null;
  /** True on /shop, so the button shows as the current section. */
  isActive: boolean;
}

/** Desktop "Shop" button and its category panel. */
export function ShopMenu({ categories, total, activeSlug, isActive }: ShopMenuProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPointer = useRef<string>('');

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const close = useCallback(() => {
    cancelClose();
    setOpen(false);
  }, []);

  // Mouse users get hover-to-open; touch and keyboard use the button.
  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    cancelClose();
    setOpen(true);
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  useEffect(() => cancelClose, []);

  const highlighted = isActive || open;

  return (
    <div ref={rootRef} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button
        type="button"
        onPointerDown={(e) => (lastPointer.current = e.pointerType)}
        onClick={(e) => {
          // A mouse has already opened it by hovering, so a click keeps it open.
          // Touch and keyboard (detail 0) toggle it.
          if (lastPointer.current === 'mouse' && e.detail > 0) setOpen(true);
          else setOpen((v) => !v);
          lastPointer.current = '';
        }}
        aria-expanded={open}
        aria-controls="shop-menu-panel"
        className={`group relative flex items-center gap-1 px-2.5 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap transition-colors cursor-pointer ${
          highlighted ? 'text-ink' : 'text-ink-muted hover:text-ink'
        }`}
      >
        {t.nav.shopMenu}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        <span
          className={`absolute left-1/2 bottom-0.5 h-px -translate-x-1/2 bg-accent transition-all duration-300 ${
            isActive ? 'w-[calc(100%-1.25rem)]' : 'w-0 group-hover:w-[calc(100%-1.25rem)]'
          }`}
        />
      </button>

      {open && (
        <div
          id="shop-menu-panel"
          className="absolute inset-x-0 top-full z-50 border-t border-line bg-canvas shadow-[0_24px_40px_-24px_color-mix(in_srgb,var(--store-ink)_35%,transparent)] animate-fadeIn"
        >
          <div className="mx-auto max-w-7xl px-8 py-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <span className="eyebrow">{t.nav.shopByCategory}</span>
              <Link
                href="/shop"
                onClick={close}
                className={`group inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${
                  isActive && !activeSlug ? 'text-accent-strong' : 'text-ink hover:text-accent-strong'
                }`}
              >
                {t.nav.allProducts}
                <span className="text-ink-subtle">({total})</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
              {categories.map((cat) => {
                const current = isActive && activeSlug === cat.slug;
                return (
                  <li key={cat.slug}>
                    <Link
                      href={`/shop?category=${cat.slug}`}
                      data-theme-scope={storeThemeForCategory(cat.slug)}
                      onClick={close}
                      aria-current={current ? 'page' : undefined}
                      className={`group block rounded-xl p-2 transition-colors ${
                        current ? 'bg-muted ring-1 ring-accent/40' : 'hover:bg-muted'
                      }`}
                    >
                      <CategoryThumb category={cat} sizes="180px" />
                      <span className="mt-2 block text-sm font-semibold text-ink wrap-anywhere">{cat.label}</span>
                      <span className="block text-xs text-ink-muted">
                        {cat.count} {t.nav.items}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

interface CategoryTilesProps {
  categories: ShopCategory[];
  total: number;
  activeSlug: string | null;
  isActive: boolean;
  onNavigate: () => void;
}

/** Category grid for the mobile drawer: "All products" first, then one tile per type. */
export function CategoryTiles({ categories, total, activeSlug, isActive, onNavigate }: CategoryTilesProps) {
  const { t } = useI18n();
  const allCurrent = isActive && !activeSlug;

  return (
    <ul className="grid grid-cols-2 gap-2.5">
      <li className="col-span-2">
        <Link
          href="/shop"
          onClick={onNavigate}
          aria-current={allCurrent ? 'page' : undefined}
          className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm font-semibold transition ${
            allCurrent ? 'border-accent/50 bg-muted text-accent-strong' : 'border-line bg-white text-ink hover:border-accent'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <LayoutGrid className="h-4 w-4 text-accent-strong" />
            {t.nav.allProducts}
          </span>
          <span className="text-xs font-medium text-ink-muted">
            {total} {t.nav.items}
          </span>
        </Link>
      </li>
      {categories.map((cat) => {
        const current = isActive && activeSlug === cat.slug;
        return (
          <li key={cat.slug}>
            <Link
              href={`/shop?category=${cat.slug}`}
                      data-theme-scope={storeThemeForCategory(cat.slug)}
              onClick={onNavigate}
              aria-current={current ? 'page' : undefined}
              className={`group block rounded-xl border p-2 transition ${
                current ? 'border-accent/50 bg-muted' : 'border-line bg-white hover:border-accent'
              }`}
            >
              <CategoryThumb category={cat} sizes="45vw" />
              <span className="mt-2 block px-0.5 text-sm font-semibold text-ink wrap-anywhere">{cat.label}</span>
              <span className="block px-0.5 text-xs text-ink-muted">
                {cat.count} {t.nav.items}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
