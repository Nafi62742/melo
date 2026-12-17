'use client';

/**
 * Portal product quick-view modal triggered from `ProductCard` on Home and Catalog pages.
 * Locks body scroll and closes on Escape or backdrop click; supports gallery switching, wishlist, and bag actions.
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Product } from '@/core/models/product.model';
import { formatBDT } from '@/core/utils/currency.util';
import { useCart } from '@/core/services/cart.context';
import { useWishlist } from '@/core/services/wishlist.context';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { useDeliveryText } from '@/core/services/delivery-settings.service';
import {
  X,
  ShoppingBag,
  Zap,
  ArrowRight,
  Plus,
  Minus,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  Truck,
  Lock,
  Heart,
} from 'lucide-react';

interface QuickViewModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
}

/** Portals the product quick-view dialog into `document.body` while `isOpen` and `product` are set. */
export function QuickViewModal({ product, isOpen, onClose }: QuickViewModalProps) {
  // Lock background scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (typeof document === 'undefined' || !isOpen || !product) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-title"
      className="fixed inset-0 flex items-center justify-center p-4 sm:p-6 bg-night/75 backdrop-blur-xs transition-opacity duration-300"
      style={{ zIndex: 99999 }}
      onClick={onClose}
    >
      <QuickViewModalContent
        key={product.id}
        product={product}
        onClose={onClose}
      />
    </div>,
    document.body
  );
}

interface QuickViewModalContentProps {
  product: Product;
  onClose: () => void;
}

function QuickViewModalContent({ product, onClose }: QuickViewModalContentProps) {
  const router = useRouter();
  const { t } = useI18n();
  const dt = useDeliveryText();
  const { addItem, getItemQuantity, setIsCartDrawerOpen } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const [selectedImage, setSelectedImage] = useState<string>(product.imageUrl);
  const [quantity, setQuantity] = useState<number>(1);
  const [addedMessage, setAddedMessage] = useState<boolean>(false);

  const isFavorite = isInWishlist(product.id);

  const maxStock = Math.max(0, Number(product.stock ?? 0));
  const isOutOfStock = maxStock <= 0;
  const inBagQty = getItemQuantity(product.id);
  const maxSelectableQty = Math.max(0, maxStock - inBagQty);
  const isBagAtMax = !isOutOfStock && inBagQty >= maxStock;
  const isPlusLocked =
    isOutOfStock ||
    isBagAtMax ||
    quantity >= maxSelectableQty;

  const handleDecrease = () => {
    if (quantity > 1) {
      setQuantity((prev) => prev - 1);
    }
  };

  const handleIncrease = () => {
    if (!isPlusLocked) {
      setQuantity((prev) => prev + 1);
    }
  };

  const handleAddToCart = () => {
    if (isOutOfStock || isBagAtMax) return;
    addItem(product, quantity);
    setAddedMessage(true);
    setTimeout(() => {
      setAddedMessage(false);
      onClose();
      setIsCartDrawerOpen(true);
    }, 500);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    if (inBagQty === 0) {
      addItem(product, quantity);
    }
    onClose();
    router.push('/checkout');
  };

  const galleryImages = [
    product.imageUrl,
    ...(product.images || []).filter((img) => img !== product.imageUrl),
  ];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative w-full max-w-3xl overflow-hidden rounded-xl bg-white border border-line shadow-2xl transition-all max-h-[90vh] flex flex-col md:flex-row"
    >
      {/* Top Action Buttons: Wishlist & Close */}
      <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isFavorite ? t.common.removeFromWishlist : t.common.saveToWishlist}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition shadow-xs cursor-pointer ${
            isFavorite
              ? 'bg-brand text-canvas'
              : 'bg-white/90 text-ink-muted hover:text-ink hover:bg-white'
          }`}
        >
          <Heart
            className={`w-4 h-4 ${isFavorite ? 'fill-accent text-accent' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-ink hover:bg-brand hover:text-white transition shadow-xs cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Left Column: Image & Thumbnails */}
      <div className="w-full md:w-1/2 bg-muted/50 p-4 sm:p-6 flex flex-col justify-between">
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-white">
          <SafeImage
            src={selectedImage || product.imageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 100vw, 400px"
            className={`object-cover ${isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''}`}
            loading="eager"
          />

          {/* Out of Stock Ribbon */}
          {isOutOfStock && (
            <div className="absolute top-3 left-3 rounded bg-night px-2.5 py-1 text-[11px] font-semibold text-canvas shadow-xs">
              {t.common.outOfStock}
            </div>
          )}
        </div>

        {/* Thumbnail Gallery (if more than 1 image) */}
        {galleryImages.length > 1 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            {galleryImages.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setSelectedImage(img)}
                className={`relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-md border transition ${
                  selectedImage === img
                    ? 'border-accent-strong ring-1 ring-accent-strong'
                    : 'border-line opacity-70 hover:opacity-100'
                }`}
              >
                <SafeImage src={img} alt={fill(t.quickView.viewImage, { n: idx + 1 })} fill className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Column: Product Info & Actions */}
      <div className="w-full md:w-1/2 p-6 flex flex-col justify-between overflow-y-auto max-h-[85vh] md:max-h-[90vh]">
        <div>
          {/* Category & Stock Badges */}
          <div className="flex items-center gap-3 pr-20 mb-2.5">
            <span className="eyebrow">
              {product.categoryName}
            </span>
            {isOutOfStock ? (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-red-700">
                <AlertCircle className="w-3 h-3" />
                <span>{t.common.outOfStock}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <CheckCircle className="w-3 h-3" />
                <span>{t.common.inStock}</span>
              </span>
            )}
          </div>

          {/* Title */}
          <h2
            id="quick-view-title"
            className="font-serif-display text-2xl sm:text-3xl font-normal text-ink leading-snug first-letter:uppercase"
          >
            {product.name}
          </h2>

          {/* Price Row */}
          <div className="mt-3 flex items-baseline gap-2.5 pb-4 border-b border-muted">
            <span className="text-2xl font-bold tabular-nums text-ink">
              {formatBDT(product.priceBDT)}
            </span>
            {product.originalPriceBDT && product.originalPriceBDT > product.priceBDT && (
              <span className="text-sm text-ink-subtle line-through">
                {formatBDT(product.originalPriceBDT)}
              </span>
            )}
            <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              {t.common.codAvailable}
            </span>
          </div>

          {/* Description Excerpt */}
          <p className="mt-3.5 text-[13px] text-ink-muted leading-relaxed line-clamp-3">
            {product.description}
          </p>

          {/* Guarantees Mini Strip */}
          <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-ink-muted border-y border-muted py-2.5">
            <div className="flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-accent-strong" />
              <span>{dt(t.nav.dhakaIn)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-accent-strong" />
              <span>{t.common.inspectBeforePay}</span>
            </div>
          </div>

          {/* Quantity Selector */}
          {!isOutOfStock && (
            <div className="mt-4 flex items-center gap-3">
              <span className="text-sm font-semibold text-ink">
                {t.common.quantity}
              </span>
              <div className="flex items-center overflow-hidden rounded-md border border-line-strong bg-white">
                <button
                  type="button"
                  disabled={quantity <= 1}
                  onClick={handleDecrease}
                  className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                  aria-label={t.common.decreaseQty}
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-8 text-center text-xs font-bold text-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={isPlusLocked}
                  onClick={handleIncrease}
                  title={isPlusLocked ? t.common.maxReached : t.common.increaseQty}
                  className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                  aria-label={t.common.increaseQty}
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
              {isPlusLocked && !isBagAtMax && (
                <span className="text-[10px] text-amber-700 font-medium">{t.common.maxLimitShort}</span>
              )}
            </div>
          )}
        </div>

        {/* Action CTAs */}
        <div className="mt-6 pt-4 border-t border-muted space-y-2.5">
          {isOutOfStock ? (
            <button
              type="button"
              disabled
              className="w-full rounded-md bg-line-strong text-ink-muted py-3 text-sm font-semibold cursor-not-allowed"
            >
              {t.common.outOfStock}
            </button>
          ) : isBagAtMax ? (
            <button
              type="button"
              disabled
              className="w-full flex items-center justify-center gap-2 rounded-md bg-night-raised text-accent-soft py-3 text-sm font-semibold cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t.common.maxLimit}</span>
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleAddToCart}
                className="w-full flex items-center justify-center gap-2 boutique-btn-primary py-3 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{addedMessage ? t.productDetail.addedToBagNotice : t.common.addToBag}</span>
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                className="w-full flex items-center justify-center gap-2 rounded-md bg-accent-strong hover:bg-accent-deep text-white py-3 text-sm font-semibold transition cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{t.productDetail.buyNow}</span>
              </button>
            </div>
          )}

          {/* View Full Page Link */}
          <div className="text-center pt-2">
            <Link
              href={`/product/${product.slug}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:text-accent-strong transition"
            >
              <span>{t.quickView.viewFullDetails}</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
