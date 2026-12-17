'use client';

/**
 * Product detail page (`/product/[slug]`) with image gallery, lightbox, stock-capped cart actions,
 * direct WhatsApp ordering, social sharing, and related pieces. Syncs live stock from Supabase on mount.
 */

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { useRouter } from 'next/navigation';
import { Product } from '@/core/models/product.model';
import { productService } from '@/core/services/product.service';
import { storeLinkService } from '@/core/services/store-link.service';
import { orderService } from '@/core/services/order.service';
import { formatBDT } from '@/core/utils/currency.util';
import { storeThemeForCategory } from '@/core/utils/store-theme.util';
import { useCart } from '@/core/services/cart.context';
import { useWishlist } from '@/core/services/wishlist.context';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { useDeliverySettings, useDeliveryText } from '@/core/services/delivery-settings.service';
import { ProductCard } from '@/shared/product-card/product-card.component';
import { ProductLightbox } from './components/product-lightbox.component';
import {
  ShoppingBag,
  ShieldCheck,
  Truck,
  Plus,
  Minus,
  CheckCircle,
  Sparkles,
  Lock,
  AlertCircle,
  Maximize2,
  Copy,
  Check,
  Share2,
  Heart,
  ChevronRight,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';

interface ProductDetailFeatureProps {
  product: Product;
}

// During hydration, render the product the server sent. After that, use this
// browser's saved copy, which can differ after admin edits.
const emptySubscribe = () => () => {};

/** Renders a single product's details, purchase controls, category theme scope, and related products. */
export function ProductDetailFeature({ product: initialProduct }: ProductDetailFeatureProps) {
  const router = useRouter();
  const { t } = useI18n();
  const delivery = useDeliverySettings();
  const dt = useDeliveryText();
  const { addItem, getItemQuantity } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [storedProduct, setProduct] = useState<Product>(
    () => productService.getProductById(initialProduct.id) || initialProduct
  );
  const product = isHydrated ? storedProduct : initialProduct;
  const isFavorite = isInWishlist(product.id);
  const [selectedImage, setSelectedImage] = useState<string>(initialProduct.imageUrl);
  const [quantity, setQuantity] = useState<number>(1);
  const [addedNotice, setAddedNotice] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);

  // Sync live stock from Supabase on mount
  useEffect(() => {
    void productService.syncFromDatabase().then(() => {
      const updated = productService.getProductById(initialProduct.id);
      if (updated) {
        setProduct({ ...updated });
        setSelectedImage(updated.imageUrl);
      }
    });
  }, [initialProduct.id]);

  const maxStock = Math.max(0, Number(product.stock ?? 0));
  const isOutOfStock = maxStock <= 0;
  const inBagQty = getItemQuantity(product.id);
  const remainingAvailable = Math.max(0, maxStock - inBagQty);
  const isBagAtMax = !isOutOfStock && remainingAvailable <= 0;
  const maxSelectableQty = Math.max(1, remainingAvailable);
  const isPlusLocked = isOutOfStock || isBagAtMax || quantity >= maxSelectableQty;

  const extraImages = Array.isArray(product.images)
    ? product.images.filter((img) => typeof img === 'string' && img && img !== product.imageUrl)
    : [];
  const galleryImages = [
    product.imageUrl,
    ...extraImages,
  ].filter(Boolean);

  // The browser's product list (cached from the database) is ordered differently from the
  // server's, so pick related pieces only after hydration to keep the first render identical.
  const relatedProducts = isHydrated
    ? productService
        .getProductsByCategory(product.category)
        .filter((p) => p.id !== product.id)
        .slice(0, 4)
    : [];

  const handleDecrease = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const handleIncrease = () => {
    if (isPlusLocked) return;
    setQuantity((prev) => Math.min(maxSelectableQty, prev + 1));
  };

  const handleAddToCart = () => {
    if (isOutOfStock || isBagAtMax) return;
    const toAdd = Math.min(remainingAvailable, Math.max(1, quantity));
    addItem(product, toAdd);
    setQuantity(1);
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 2500);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    if (!isBagAtMax) {
      const toAdd = Math.min(remainingAvailable, Math.max(1, quantity));
      addItem(product, toAdd);
    }
    router.push('/checkout');
  };

  // 1. Direct "Order via WhatsApp" Handler
  const handleWhatsAppOrder = () => {
    const rawLink = storeLinkService.getLinkByKey('whatsapp')?.url || '';
    // Normalize phone number (digits only or wa.me)
    let cleanPhone = '';
    if (rawLink) {
      const match = rawLink.match(/\d+/g);
      if (match) {
        const digits = match.join('');
        if (digits && digits !== '8801700000000' && digits !== '01700000000') {
          cleanPhone = digits.startsWith('01') ? `88${digits}` : digits;
        }
      }
    }
    // Fallback to active store phone / bKash contact if WhatsApp link not configured
    if (!cleanPhone) {
      const storePhone = orderService.getBkashNumber();
      const match = storePhone.match(/\d+/g);
      if (match) {
        const digits = match.join('');
        cleanPhone = digits.startsWith('01') ? `88${digits}` : digits;
      }
    }
    if (!cleanPhone) {
      cleanPhone = '8801522111036';
    }

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    const message = fill(t.productDetail.waOrderMessage, {
      name: product.name,
      price: `৳${product.priceBDT.toLocaleString()}`,
      qty: quantity,
      url: currentUrl,
    });

    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // 2. Social Sharing Handlers
  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      void navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleShareWhatsApp = () => {
    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    const text = fill(t.productDetail.waShareText, {
      name: product.name,
      price: `৳${product.priceBDT.toLocaleString()}`,
      url: currentUrl,
    });
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleShareFacebook = () => {
    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(currentUrl)}`,
      '_blank',
      'width=600,height=400'
    );
  };

  const handleNativeShare = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: fill(t.productDetail.nativeShareTitle, { name: product.name }),
          text: fill(t.productDetail.nativeShareText, { name: product.name }),
          url: window.location.href,
        })
        .catch(() => {});
    } else {
      handleCopyLink();
    }
  };

  const openLightboxWithImage = (imgUrl: string) => {
    const idx = galleryImages.indexOf(imgUrl);
    setLightboxIndex(idx >= 0 ? idx : 0);
    setIsLightboxOpen(true);
  };

  const hasDiscount = Boolean(product.originalPriceBDT && product.originalPriceBDT > product.priceBDT);
  const isJewelry = storeThemeForCategory(product.category) === 'jewelry';
  const shareButton =
    'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink transition hover:border-brand cursor-pointer';

  return (
    <div
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 md:py-8"
      data-store-theme={storeThemeForCategory(product.category)}
    >
      {/* Breadcrumb (the one way back) */}
      <nav aria-label={t.common.breadcrumb} className="mb-4 md:mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
        <Link href="/" className="hover:text-ink">
          {t.nav.home}
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <Link href={`/shop?category=${product.category}`} className="hover:text-ink">
          {product.categoryName}
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <span className="text-ink" aria-current="page">
          {product.name}
        </span>
      </nav>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:gap-10 lg:gap-14">
        {/* Gallery: stays in view on desktop while the details scroll */}
        <div className="md:col-span-6 lg:col-span-7">
          <div className="md:sticky md:top-28 space-y-3">
            <div
              role="button"
              tabIndex={0}
              onClick={() => openLightboxWithImage(selectedImage || product.imageUrl)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openLightboxWithImage(selectedImage || product.imageUrl);
                }
              }}
              className="group relative block aspect-[4/5] w-full cursor-zoom-in select-none overflow-hidden rounded-xl bg-muted text-left lg:aspect-square"
              aria-label={fill(t.productDetail.enlargeImage, { name: product.name })}
            >
              <SafeImage
                src={selectedImage || product.imageUrl}
                alt={product.name}
                fill
                loading="eager"
                fetchPriority="high"
                unoptimized
                sizes="(max-width: 768px) 100vw, 55vw"
                className={`object-cover transition-transform duration-500 group-hover:scale-105 ${
                  isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''
                }`}
              />

              <div className="pointer-events-none absolute left-3 top-3 flex gap-2 sm:left-4 sm:top-4">
                {isOutOfStock ? (
                  <span className="rounded-full bg-night px-3 py-1 text-[11px] font-semibold text-canvas">{t.common.outOfStock}</span>
                ) : product.isNew ? (
                  <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-ink">{t.common.newBadge}</span>
                ) : null}
                {hasDiscount && !isOutOfStock && (
                  <span className="rounded-full bg-brand px-3 py-1 text-[11px] font-bold tabular-nums text-canvas">
                    −{Math.round((1 - product.priceBDT / (product.originalPriceBDT ?? product.priceBDT)) * 100)}%
                  </span>
                )}
              </div>

              <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-night/75 px-3 py-1.5 text-[11px] font-medium text-canvas backdrop-blur-xs sm:bottom-4 sm:right-4">
                <Maximize2 className="h-3.5 w-3.5 text-accent" />
                <span className="hidden sm:inline">{t.productDetail.clickToZoom}</span>
                <span className="sm:hidden">{t.productDetail.tapToZoom}</span>
              </div>
            </div>

            {galleryImages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImage(img)}
                    aria-pressed={selectedImage === img}
                    className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition cursor-pointer sm:h-20 sm:w-20 ${
                      selectedImage === img ? 'border-brand' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    aria-label={fill(t.productDetail.showPhoto, { n: idx + 1 })}
                  >
                    <SafeImage src={img} alt="" fill unoptimized className="object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="md:col-span-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="eyebrow block">{product.categoryName}</span>
              <h1 className="mt-2 font-serif-display text-[1.9rem] leading-[1.1] text-ink first-letter:uppercase sm:text-4xl">
                {product.name}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? t.productDetail.removeSaved : t.productDetail.savePiece}
              title={isFavorite ? t.productDetail.removeSaved : t.productDetail.savePiece}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                isFavorite ? 'border-accent bg-accent/10 text-accent-strong' : 'border-line-strong bg-white text-ink hover:border-brand'
              }`}
            >
              <Heart className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Price and stock */}
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-bold tabular-nums tracking-tight text-ink">{formatBDT(product.priceBDT)}</span>
            {hasDiscount && (
              <span className="text-base tabular-nums text-ink-subtle line-through">
                {formatBDT(product.originalPriceBDT ?? 0)}
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            {isOutOfStock ? (
              <span className="flex items-center gap-1.5 font-semibold text-red-700">
                <AlertCircle className="h-3.5 w-3.5" />
                {t.common.outOfStock}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle className="h-3.5 w-3.5" />
                {t.common.inStock}
                {inBagQty > 0 ? ` • ${inBagQty} in your bag` : ''}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-ink-muted">
              <Truck className="h-3.5 w-3.5" />
              {t.checkout.codTitle}
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-ink-muted">{product.description}</p>

          {product.tags && product.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-ink-muted">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Buy box */}
          <div className="mt-6 rounded-xl border border-line bg-white p-4 sm:p-5">
            {!isOutOfStock && !isBagAtMax && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">{t.productDetail.qty}</span>
                <div className="flex items-center gap-3">
                  {isPlusLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                      <Lock className="h-3 w-3" />
                      {t.common.maxLimit}
                    </span>
                  )}
                  <div className="flex items-center overflow-hidden rounded-md border border-line-strong">
                    <button
                      type="button"
                      disabled={quantity <= 1}
                      onClick={handleDecrease}
                      className={`p-2.5 transition ${quantity <= 1 ? 'cursor-not-allowed text-ink-subtle opacity-50' : 'text-ink-muted hover:text-ink cursor-pointer'}`}
                      aria-label={t.common.decreaseQty}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-10 text-center text-sm font-bold tabular-nums text-ink" aria-live="polite">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isPlusLocked}
                      onClick={handleIncrease}
                      title={isPlusLocked ? t.common.maxLimit : undefined}
                      className={`p-2.5 transition ${isPlusLocked ? 'cursor-not-allowed text-ink-subtle opacity-50' : 'text-ink-muted hover:text-ink cursor-pointer'}`}
                      aria-label={t.common.increaseQty}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isOutOfStock ? (
              <button
                type="button"
                disabled
                className="flex w-full items-center justify-center rounded-md bg-line-strong px-6 py-3.5 text-sm font-semibold text-ink-muted cursor-not-allowed"
              >
                {t.common.outOfStock}
              </button>
            ) : isBagAtMax ? (
              <button
                type="button"
                disabled
                className="flex w-full items-center justify-center gap-2.5 rounded-md bg-night-raised px-6 py-3.5 text-sm font-semibold text-accent-soft cursor-not-allowed"
              >
                <Lock className="h-4 w-4" />
                {t.common.maxLimit}
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="flex items-center justify-center gap-2 boutique-btn-outline px-4 py-3.5 cursor-pointer"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {t.common.addToBag}
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="flex items-center justify-center gap-2 boutique-btn-primary px-4 py-3.5 cursor-pointer"
                >
                  {t.productDetail.buyNow}
                </button>
              </div>
            )}

            {addedNotice && (
              <div className="mt-3 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm font-medium text-ink" role="status">
                <CheckCircle className="h-4 w-4 text-accent-strong" />
                {t.productDetail.addedToBagNotice}
              </div>
            )}

            {!isOutOfStock && (
              <button
                type="button"
                onClick={handleWhatsAppOrder}
                className="mt-3 flex w-full items-center justify-center gap-2.5 rounded-md border border-[#25D366]/50 bg-[#25D366]/10 px-6 py-3 text-sm font-semibold text-[#0F5A47] transition hover:bg-[#25D366]/20 cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-[#25D366]" aria-hidden="true">
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.669-.699c.969.54 1.771.82 2.791.82 3.182 0 5.768-2.587 5.768-5.766.001-3.181-2.585-5.766-5.768-5.766zm9.969 5.766c0 5.505-4.495 10-10 10-1.745 0-3.376-.454-4.799-1.246l-5.201 1.362 1.39-5.078c-.902-1.488-1.39-3.208-1.39-5.038 0-5.505 4.495-10 10-10s10 4.495 10 10z" />
                </svg>
                {t.productDetail.orderViaWhatsApp}
              </button>
            )}
          </div>

          {/* Details, one row each; the first is open */}
          <div className="mt-6 divide-y divide-line rounded-xl border border-line bg-white">
            {isJewelry && (
              <details open className="group px-4 py-3.5 sm:px-5">
                <summary className="flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden justify-between gap-3 text-sm font-semibold text-ink">
                  <span className="flex items-center gap-2.5">
                    <Sparkles className="h-4 w-4 text-accent-strong" />
                    {t.productDetail.comfortTitle}
                  </span>
                  <ChevronDown className="h-4 w-4 text-ink-subtle transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 pl-[26px] text-[13px] leading-relaxed text-ink-muted">
                  {product.category === 'earrings'
                    ? t.productDetail.comfortEarrings
                    : t.productDetail.comfortOther}
                </p>
              </details>
            )}
            <details open={!isJewelry} className="group px-4 py-3.5 sm:px-5">
              <summary className="flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden justify-between gap-3 text-sm font-semibold text-ink">
                <span className="flex items-center gap-2.5">
                  <Truck className="h-4 w-4 text-accent-strong" />
                  {t.productDetail.deliveryRatesTitle}
                </span>
                <ChevronDown className="h-4 w-4 text-ink-subtle transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 pl-[26px] text-[13px] leading-relaxed text-ink-muted">
                {dt(t.checkout.insideDhaka)} · {delivery.zones.inside_dhaka.days}
                <br />
                {dt(t.checkout.outsideDhaka)} · {delivery.zones.outside_dhaka.days}
              </p>
            </details>
            <details className="group px-4 py-3.5 sm:px-5">
              <summary className="flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden justify-between gap-3 text-sm font-semibold text-ink">
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-accent-strong" />
                  {t.productDetail.inspectionTitle}
                </span>
                <ChevronDown className="h-4 w-4 text-ink-subtle transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 pl-[26px] text-[13px] leading-relaxed text-ink-muted">
                {t.productDetail.inspectionDesc}
              </p>
            </details>
          </div>

          {/* Share */}
          <div className="mt-5 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink-muted">{t.productDetail.share}</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleShareWhatsApp} className={shareButton} aria-label={fill(t.productDetail.shareOn, { name: t.productDetail.shareWhatsApp })} title={t.productDetail.shareWhatsApp}>
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-[#25D366]" aria-hidden="true">
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.669-.699c.969.54 1.771.82 2.791.82 3.182 0 5.768-2.587 5.768-5.766.001-3.181-2.585-5.766-5.768-5.766zm9.969 5.766c0 5.505-4.495 10-10 10-1.745 0-3.376-.454-4.799-1.246l-5.201 1.362 1.39-5.078c-.902-1.488-1.39-3.208-1.39-5.038 0-5.505 4.495-10 10-10s10 4.495 10 10z" />
                </svg>
              </button>
              <button type="button" onClick={handleShareFacebook} className={shareButton} aria-label={fill(t.productDetail.shareOn, { name: t.productDetail.shareFacebook })} title={t.productDetail.shareFacebook}>
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-[#1877F2]" aria-hidden="true">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className={`${shareButton} ${copiedLink ? 'border-accent-strong text-accent-strong' : ''}`}
                aria-label={copiedLink ? t.productDetail.linkCopied : t.productDetail.copyLink}
                title={copiedLink ? t.productDetail.linkCopied : t.productDetail.copyLink}
              >
                {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-ink-muted" />}
              </button>
              <button type="button" onClick={handleNativeShare} className={`${shareButton} sm:hidden`} aria-label={t.productDetail.moreShare} title={t.productDetail.moreShare}>
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Related products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 border-t border-line pt-10 md:mt-20 md:pt-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
            <div>
              <span className="eyebrow mb-1.5 block">{t.productDetail.relatedSubtitle}</span>
              <h2 className="font-serif-display text-3xl text-ink sm:text-4xl">{t.productDetail.relatedTitle}</h2>
            </div>
            <Link
              href={`/shop?category=${product.category}`}
              className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-ink hover:text-accent-strong"
            >
              {fill(t.productDetail.viewAllCategory, { category: product.categoryName })}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:gap-6">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} className="w-[46%] shrink-0 snap-start sm:w-auto" />
            ))}
          </div>
        </section>
      )}

      <ProductLightbox
        images={galleryImages}
        initialIndex={lightboxIndex}
        productName={product.name}
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
      />
    </div>
  );
}
