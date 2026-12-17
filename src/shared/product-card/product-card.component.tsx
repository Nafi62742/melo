'use client';

/**
 * Storefront product grid card used on Home, Catalog, and Product Detail (related pieces).
 * Applies a category-scoped theme (`data-theme-scope`) and wires stock-capped cart/wishlist actions.
 * Each card has one bag control: "Add to bag", which turns into a stepper once the item is in the bag.
 */

import React from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { formatBDT } from '@/core/utils/currency.util';
import { storeThemeForCategory } from '@/core/utils/store-theme.util';
import { useCart } from '@/core/services/cart.context';
import { useWishlist } from '@/core/services/wishlist.context';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { ShoppingBag, Eye, Plus, Minus, Lock, Heart } from 'lucide-react';

interface ProductCardProps {
  product: Product;
  className?: string;
  onQuickView?: (product: Product) => void;
}

/** Renders a product card: image with badge, wishlist and quick view, then name, price and the bag control. */
export function ProductCard({ product, className = '', onQuickView }: ProductCardProps) {
  const { t } = useI18n();
  const { addItem, updateQuantity, getItemQuantity } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  const isFavorite = isInWishlist(product.id);
  const maxStock = Math.max(0, Number(product.stock ?? 0));
  const isOutOfStock = maxStock <= 0;
  const inBagQty = getItemQuantity(product.id);
  const isMaxReached = !isOutOfStock && inBagQty >= maxStock;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock || isMaxReached) return;
    addItem(product, 1);
  };

  const discountPercent =
    product.originalPriceBDT && product.originalPriceBDT > product.priceBDT
      ? Math.round((1 - product.priceBDT / product.originalPriceBDT) * 100)
      : 0;

  // One badge at most: sold out, then new, then the ear-clip note
  const badge = isOutOfStock
    ? { text: t.common.outOfStock, className: 'bg-night text-canvas' }
    : product.isNew
      ? { text: t.common.newBadge, className: 'bg-white text-ink' }
      : product.category === 'earrings'
        ? { text: t.productDetail.earClipBadge, className: 'hidden sm:block bg-white/90 text-ink-muted' }
        : null;

  const iconButton =
    'flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm ring-1 ring-black/5 transition-all cursor-pointer';

  return (
    <div
      data-theme-scope={storeThemeForCategory(product.category)}
      className={`group relative flex flex-col ${className}`}
    >
      {/* Image (4:5) */}
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted">
        <Link href={`/product/${product.slug}`} className="relative block h-full w-full" tabIndex={-1} aria-hidden="true">
          <SafeImage
            src={product.imageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className={`object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105 ${
              isOutOfStock ? 'opacity-60 grayscale-[35%]' : ''
            }`}
          />
        </Link>

        {badge && (
          <span
            className={`pointer-events-none absolute left-2.5 top-2.5 z-10 max-w-[70%] truncate rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide shadow-xs sm:left-3 sm:top-3 sm:text-[11px] ${badge.className}`}
          >
            {badge.text}
          </span>
        )}

        {discountPercent > 0 && !isOutOfStock && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold tabular-nums text-canvas sm:bottom-3 sm:left-3 sm:text-[11px]">
            −{discountPercent}%
          </span>
        )}

        {/* Wishlist and quick view */}
        <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-center gap-1.5 sm:right-3 sm:top-3">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            aria-label={
              isFavorite
                ? fill(t.common.removeFromWishlistNamed, { name: product.name })
                : fill(t.common.saveToWishlistNamed, { name: product.name })
            }
            aria-pressed={isFavorite}
            className={`${iconButton} ${isFavorite ? 'text-accent-strong' : 'text-ink-muted hover:text-ink'}`}
          >
            <Heart className={`h-3.5 w-3.5 transition-colors ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          {onQuickView && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickView(product);
              }}
              aria-label={fill(t.productCard.quickViewNamed, { name: product.name })}
              className={`${iconButton} hidden text-ink opacity-0 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-brand hover:text-canvas sm:flex`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col gap-2 px-0.5 pt-3">
        <div className="min-w-0">
          <div className="mb-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-strong sm:text-[11px]">
            {product.categoryName}
          </div>
          <Link
            href={`/product/${product.slug}`}
            className="line-clamp-2 text-[13px] font-medium leading-snug text-ink transition-colors first-letter:uppercase hover:text-accent-strong sm:text-sm"
            title={product.name}
          >
            {product.name}
          </Link>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <span className={`text-sm font-bold tabular-nums sm:text-base ${isOutOfStock ? 'text-ink-subtle' : 'text-ink'}`}>
            {formatBDT(product.priceBDT)}
          </span>
          {discountPercent > 0 && (
            <span className="text-[11px] tabular-nums text-ink-subtle line-through">
              {formatBDT(product.originalPriceBDT ?? 0)}
            </span>
          )}
        </div>

        {/* The one bag control: add, then a stepper once it is in the bag */}
        <div className="mt-auto pt-1">
          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className="flex h-9 w-full items-center justify-center rounded-md border border-line text-xs font-semibold text-ink-subtle cursor-not-allowed"
            >
              {t.common.outOfStock}
            </button>
          ) : inBagQty > 0 ? (
            <div className="flex h-9 w-full items-center justify-between overflow-hidden rounded-md border border-brand bg-white">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  updateQuantity(product.id, inBagQty - 1);
                }}
                aria-label={fill(t.productCard.removeOne, { name: product.name })}
                className="flex h-full w-10 items-center justify-center text-ink transition hover:bg-muted cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold tabular-nums text-ink" aria-live="polite">
                {inBagQty} {t.common.inBag.toLowerCase()}
              </span>
              <button
                type="button"
                disabled={isMaxReached}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isMaxReached) updateQuantity(product.id, inBagQty + 1);
                }}
                aria-label={fill(t.productCard.addOne, { name: product.name })}
                title={isMaxReached ? t.common.maxLimit : undefined}
                className={`flex h-full w-10 items-center justify-center transition ${
                  isMaxReached ? 'cursor-not-allowed text-ink-subtle' : 'text-ink hover:bg-muted cursor-pointer'
                }`}
              >
                {isMaxReached ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              aria-label={fill(t.productCard.addNamed, { name: product.name })}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-brand text-xs font-semibold text-ink transition-colors hover:bg-brand hover:text-canvas active:scale-[0.98] cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {t.common.addToBag}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
