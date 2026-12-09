'use client';

/**
 * Storefront product grid card used on Home, Catalog, and Product Detail (related pieces).
 * Applies a category-scoped theme (`data-theme-scope`) and wires stock-capped cart/wishlist actions.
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
import { ShoppingBag, Eye, Plus, Minus, Lock, Heart } from 'lucide-react';

interface ProductCardProps {
  product: Product;
  className?: string;
  onQuickView?: (product: Product) => void;
}

/** Renders a product card with image, status badge, wishlist/quick-view buttons, and inline bag stepper. */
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
      className={`group relative flex flex-col overflow-hidden rounded-lg border border-line bg-white transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_16px_32px_-14px_color-mix(in_srgb,var(--store-ink)_22%,transparent)] ${className}`}
    >
      {/* Image (4:5) */}
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-muted/60">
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
            className={`pointer-events-none absolute left-2.5 top-2.5 z-10 max-w-[70%] truncate rounded px-2 py-0.5 text-[10px] font-semibold tracking-wide shadow-xs sm:left-3 sm:top-3 sm:text-[11px] ${badge.className}`}
          >
            {badge.text}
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
                ? `Remove ${product.name} from wishlist`
                : `Save ${product.name} to wishlist`
            }
            aria-pressed={isFavorite}
            className={`${iconButton} ${isFavorite ? 'text-accent-strong' : 'text-ink-muted hover:text-ink'}`}
          >
            <Heart className={`h-3.5 w-3.5 transition-colors ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          {onQuickView ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickView(product);
              }}
              aria-label={`Quick view ${product.name}`}
              className={`${iconButton} hidden text-ink opacity-0 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 hover:bg-brand hover:text-canvas sm:flex`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Link
              href={`/product/${product.slug}`}
              aria-label={`View ${product.name}`}
              className={`${iconButton} hidden text-ink opacity-0 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 hover:bg-brand hover:text-canvas sm:flex`}
            >
              <Eye className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Add to bag on hover (desktop) */}
        <div className="absolute inset-x-0 bottom-0 z-20 hidden translate-y-full p-2.5 opacity-0 transition-all duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100 sm:block">
          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className="flex w-full items-center justify-center gap-2 rounded-md bg-night-raised/90 px-4 py-2.5 text-xs font-semibold text-line-strong cursor-not-allowed"
            >
              {t.common.outOfStock}
            </button>
          ) : isMaxReached ? (
            <button
              type="button"
              disabled
              className="flex w-full items-center justify-center gap-2 rounded-md bg-night-raised/95 px-4 py-2.5 text-xs font-semibold text-accent-soft cursor-not-allowed"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t.common.maxLimit}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              aria-label={`Add ${product.name} to bag`}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-night/95 px-4 py-2.5 text-xs font-semibold text-canvas shadow-lg backdrop-blur-xs transition-colors hover:bg-accent-strong cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{inBagQty > 0 ? `${t.common.inBag} (${inBagQty})` : t.common.addToBag}</span>
            </button>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3 sm:p-4">
        <div className="min-w-0">
          <div className="mb-1 truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-strong sm:text-[11px]">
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

        {/* Price and bag controls */}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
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
            {discountPercent > 0 && !isOutOfStock && (
              <div className="mt-0.5 text-[11px] font-semibold text-accent-deep">{discountPercent}% off</div>
            )}
          </div>

          {isOutOfStock ? null : inBagQty > 0 ? (
            <div className="flex shrink-0 items-center overflow-hidden rounded-md border border-brand bg-canvas">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  updateQuantity(product.id, inBagQty - 1);
                }}
                aria-label="Decrease quantity"
                className="p-1.5 text-ink transition hover:bg-line cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="min-w-6 px-1.5 text-center text-xs font-bold tabular-nums text-ink">{inBagQty}</span>
              <button
                type="button"
                disabled={isMaxReached}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isMaxReached) {
                    updateQuantity(product.id, inBagQty + 1);
                  }
                }}
                aria-label="Increase quantity"
                title={isMaxReached ? 'Maximum quantity reached' : 'Increase quantity'}
                className={`p-1.5 transition ${
                  isMaxReached ? 'cursor-not-allowed bg-muted text-ink-subtle opacity-50' : 'text-ink hover:bg-line cursor-pointer'
                }`}
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              aria-label={`Add ${product.name} to cart`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-ink transition-all hover:border-brand hover:bg-brand hover:text-canvas active:scale-95 cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
