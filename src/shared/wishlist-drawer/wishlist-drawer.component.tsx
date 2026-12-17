'use client';

/**
 * Slide-over wishlist drawer mounted in the root layout.
 * Resolves saved IDs from `WishlistProvider` against `productService`, syncing from Supabase when opened.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { useWishlist } from '@/core/services/wishlist.context';
import { useCart } from '@/core/services/cart.context';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { productService, PRODUCTS_UPDATED_EVENT } from '@/core/services/product.service';
import { formatBDT } from '@/core/utils/currency.util';
import {
  Heart,
  X,
  Trash2,
  ShoppingBag,
} from 'lucide-react';

/** Renders the slide-over saved-pieces drawer with move-to-bag and remove/clear actions. */
export function WishlistDrawer() {
  const {
    wishlistIds,
    isWishlistDrawerOpen,
    setIsWishlistDrawerOpen,
    removeFromWishlist,
    clearWishlist,
    totalWishlist,
  } = useWishlist();

  const { t } = useI18n();
  const { addItem, setIsCartDrawerOpen } = useCart();
  const [allProducts, setAllProducts] = useState<Product[]>(() =>
    productService.getAllProducts()
  );

  // Products live only in Supabase — load them when the drawer opens and stay in sync.
  useEffect(() => {
    if (!isWishlistDrawerOpen) return;
    const refresh = () => setAllProducts([...productService.getAllProducts()]);
    window.addEventListener(PRODUCTS_UPDATED_EVENT, refresh);
    void productService.syncFromDatabase().then(refresh);
    return () => window.removeEventListener(PRODUCTS_UPDATED_EVENT, refresh);
  }, [isWishlistDrawerOpen]);

  useEffect(() => {
    if (!isWishlistDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsWishlistDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isWishlistDrawerOpen, setIsWishlistDrawerOpen]);

  if (!isWishlistDrawerOpen) return null;

  // Retrieve full product objects for wishlisted IDs
  const wishlistedProducts = wishlistIds
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const handleMoveToBag = (product: (typeof wishlistedProducts)[0]) => {
    addItem(product, 1);
    setIsWishlistDrawerOpen(false);
    setIsCartDrawerOpen(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-night/60 backdrop-blur-xs transition-opacity"
        onClick={() => setIsWishlistDrawerOpen(false)}
      />

      {/* Drawer Panel */}
      <div className="relative z-50 flex h-full w-full max-w-md flex-col bg-canvas shadow-2xl transition-transform border-l border-line">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-line bg-white px-6 py-5">
          <div className="flex items-center gap-2.5">
            <Heart className="w-5 h-5 text-accent-strong fill-accent-strong/20" />
            <h2 className="font-serif-display text-xl font-semibold tracking-wide text-ink">
              {t.wishlist.title} <span className="text-sm font-sans text-ink-muted">({totalWishlist})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsWishlistDrawerOpen(false)}
            className="-mr-2 flex h-10 w-10 cursor-pointer items-center justify-center text-ink-muted transition hover:bg-muted hover:text-ink"
            aria-label={t.wishlist.closeWishlist}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wishlist Items List */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {wishlistedProducts.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-accent-soft bg-white text-accent-strong mb-4">
                <Heart className="w-7 h-7 stroke-[1.25]" />
              </div>
              <h3 className="font-serif-display text-2xl font-medium text-ink">
                {t.wishlist.empty}
              </h3>
              <p className="mt-2 text-xs text-ink-muted max-w-xs leading-relaxed">
                {t.wishlist.emptyDesc}
              </p>
              <button
                type="button"
                onClick={() => setIsWishlistDrawerOpen(false)}
                className="mt-6 boutique-btn-primary px-6 py-2.5 text-xs uppercase tracking-wider cursor-pointer"
              >
                {t.wishlist.exploreCollection}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {wishlistedProducts.map((product) => {
                const maxStock = Math.max(0, Number(product.stock ?? 0));
                const isOutOfStock = maxStock <= 0;

                return (
                  <div
                    key={product.id}
                    className="flex gap-4 border border-line bg-white p-3.5 transition hover:border-accent"
                  >
                    {/* Thumbnail Frame */}
                    <Link
                      href={`/product/${product.slug}`}
                      onClick={() => setIsWishlistDrawerOpen(false)}
                      className="relative h-24 w-20 flex-shrink-0 overflow-hidden bg-muted border border-line"
                    >
                      <SafeImage
                        src={product.imageUrl}
                        alt={product.name}
                        fill
                        className={`object-cover ${isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''}`}
                      />
                      {isOutOfStock && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <span className="text-[9px] font-bold text-white uppercase tracking-wider bg-red-900/90 px-1 py-0.5">
                            {t.common.soldOut}
                          </span>
                        </div>
                      )}
                    </Link>

                    {/* Details & Actions */}
                    <div className="flex flex-1 flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-accent-strong block">
                              {product.categoryName}
                            </span>
                            <Link
                              href={`/product/${product.slug}`}
                              onClick={() => setIsWishlistDrawerOpen(false)}
                              className="font-serif-display text-base font-medium leading-snug text-ink wrap-anywhere transition hover:text-accent-strong"
                            >
                              {product.name}
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromWishlist(product.id)}
                            className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-ink-subtle transition hover:text-red-700"
                            aria-label={fill(t.common.removeFromWishlistNamed, { name: product.name })}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Price */}
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-ink">
                            {formatBDT(product.priceBDT)}
                          </span>
                          {product.originalPriceBDT && product.originalPriceBDT > product.priceBDT && (
                            <span className="text-xs text-ink-subtle line-through">
                              {formatBDT(product.originalPriceBDT)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Add to Bag Action */}
                      <div className="mt-3 pt-2 border-t border-muted flex items-center justify-between">
                        {isOutOfStock ? (
                          <span className="text-[10px] font-semibold text-red-700 uppercase tracking-wider">
                            {t.common.outOfStock}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMoveToBag(product)}
                            className="flex min-h-9 items-center gap-1.5 boutique-btn-primary px-3.5 py-2 text-[11px] uppercase tracking-wider cursor-pointer"
                          >
                            <ShoppingBag className="w-3 h-3" />
                            <span>{t.common.addToBag}</span>
                          </button>
                        )}

                        <Link
                          href={`/product/${product.slug}`}
                          onClick={() => setIsWishlistDrawerOpen(false)}
                          className="text-[10px] text-ink-muted hover:text-ink hover:underline"
                        >
                          {t.common.viewDetails} →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {wishlistedProducts.length > 0 && (
          <div className="border-t border-line bg-white p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>{t.wishlist.persistNote}</span>
              <button
                type="button"
                onClick={clearWishlist}
                className="text-red-700 hover:underline cursor-pointer"
              >
                {t.wishlist.clearAll}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsWishlistDrawerOpen(false)}
              className="w-full boutique-btn-outline py-3 text-xs uppercase tracking-[0.16em] cursor-pointer"
            >
              {t.wishlist.continueBrowsing}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
