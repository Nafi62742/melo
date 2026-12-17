'use client';

/**
 * Slide-over shopping bag drawer mounted in the root layout.
 * Reads bag state and delivery-zone fees from `CartProvider`, enforces per-item stock caps,
 * and shows free-delivery progress on mobile.
 */

import React, { useEffect } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { useCart } from '@/core/services/cart.context';
import { useDeliverySettings, useDeliveryText } from '@/core/services/delivery-settings.service';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { formatBDT } from '@/core/utils/currency.util';
import { X, Trash2, Plus, Minus, ArrowRight, ShoppingBag, Truck } from 'lucide-react';

/** Renders the slide-over cart drawer with quantity controls, delivery zone toggle, and checkout link. */
export function CartDrawer() {
  const {
    items,
    removeItem,
    updateQuantity,
    totalQuantity,
    subtotal,
    deliveryFee,
    total,
    deliveryZone,
    setDeliveryZone,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
  } = useCart();
  const { t } = useI18n();
  const dt = useDeliveryText();
  const { freeDeliveryFrom } = useDeliverySettings();
  const freeDeliveryRemaining = Math.max(0, freeDeliveryFrom - subtotal);
  const freeDeliveryProgress = freeDeliveryFrom > 0 ? Math.min(100, Math.round((subtotal / freeDeliveryFrom) * 100)) : 0;

  useEffect(() => {
    if (!isCartDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCartDrawerOpen, setIsCartDrawerOpen]);

  if (!isCartDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-night/50 backdrop-blur-xs transition-opacity"
        onClick={() => setIsCartDrawerOpen(false)}
      />

      {/* Drawer */}
      <div className="relative z-50 flex h-full w-full max-w-md flex-col bg-canvas shadow-2xl transition-transform border-l border-line">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-white px-6 py-5">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-accent-strong" />
            <h2 className="font-serif-display text-xl font-semibold tracking-wide text-ink">
              {t.cart.title} <span className="text-sm font-sans text-ink-muted">({totalQuantity})</span>
            </h2>
          </div>
          <button
            onClick={() => setIsCartDrawerOpen(false)}
            className="-mr-2 flex h-10 w-10 cursor-pointer items-center justify-center text-ink-muted transition hover:bg-muted hover:text-ink"
            aria-label={t.cart.closeBag}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-6">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-accent-soft bg-white text-accent-strong mb-4">
                <ShoppingBag className="w-7 h-7 stroke-[1.25]" />
              </div>
              <h3 className="font-serif-display text-2xl font-medium text-ink">
                {t.cart.empty}
              </h3>
              <p className="mt-1.5 text-xs text-ink-muted max-w-xs leading-relaxed">
                {t.cart.emptyDesc}
              </p>
              <button
                onClick={() => setIsCartDrawerOpen(false)}
                className="mt-6 boutique-btn-primary px-7 py-3"
              >
                {t.cart.startShopping}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {items.map(({ product, quantity }) => (
                <div key={product.id} className="flex gap-4 py-4 first:pt-0">
                  <div className="relative h-24 w-20 flex-shrink-0 overflow-hidden bg-white border border-line">
                    <SafeImage
                      src={product.imageUrl}
                      alt={product.name}
                      fill
                      className="object-cover"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={() => setIsCartDrawerOpen(false)}
                          className="font-serif-display text-base font-medium leading-snug text-ink wrap-anywhere hover:text-accent-strong"
                        >
                          {product.name}
                        </Link>
                        <button
                          onClick={() => removeItem(product.id)}
                          className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-ink-subtle transition hover:text-red-600"
                          aria-label={fill(t.common.removeNamed, { name: product.name })}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.16em] text-accent-strong mt-0.5">
                        {product.category}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center border border-line bg-white">
                          <button
                            type="button"
                            onClick={() => updateQuantity(product.id, quantity - 1)}
                            className="flex h-9 w-9 cursor-pointer items-center justify-center text-ink-muted hover:text-ink"
                            aria-label={t.common.decreaseQty}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold text-ink">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={quantity >= Math.max(1, Number(product.stock ?? 1))}
                            onClick={() => updateQuantity(product.id, quantity + 1)}
                            title={
                              quantity >= Math.max(1, Number(product.stock ?? 1))
                                ? t.common.maxReached
                                : t.common.increaseQty
                            }
                            className={`flex h-9 w-9 items-center justify-center transition ${
                              quantity >= Math.max(1, Number(product.stock ?? 1))
                                ? 'text-ink-subtle bg-muted cursor-not-allowed opacity-50'
                                : 'text-ink-muted hover:text-ink cursor-pointer'
                            }`}
                            aria-label={t.common.increaseQty}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {quantity >= Math.max(1, Number(product.stock ?? 1)) && (
                          <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5">
                            {t.common.maxLimitShort}
                          </span>
                        )}
                      </div>

                      <span className="text-sm font-semibold text-ink">
                        {formatBDT(product.priceBDT * quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer / Summary */}
        {items.length > 0 && (
          <div className="border-t border-line bg-white p-6">
            {/* Free-delivery progress (mobile only) */}
            <div className="lg:hidden mb-4" role="status" aria-live="polite">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Truck
                  className={`w-4 h-4 flex-shrink-0 ${
                    freeDeliveryRemaining > 0 ? 'text-accent-strong' : 'text-emerald-700'
                  }`}
                />
                <span>
                  {freeDeliveryRemaining > 0
                    ? t.cart.freeDeliveryRemaining.replace('{amount}', formatBDT(freeDeliveryRemaining))
                    : t.cart.freeDeliveryUnlocked}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden bg-muted">
                <div
                  className={`h-full transition-all duration-500 ${
                    freeDeliveryRemaining > 0 ? 'bg-accent' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${freeDeliveryProgress}%` }}
                />
              </div>
            </div>

            {/* Delivery zone selector */}
            <div className="mb-4 border border-line bg-canvas p-3.5 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mb-2">
                {t.cart.deliveryRegion}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label
                  className={`flex items-center gap-2 border px-2.5 py-2 cursor-pointer transition ${
                    deliveryZone === 'inside_dhaka'
                      ? 'border-accent bg-white text-ink font-semibold'
                      : 'border-line text-ink-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="zone"
                    checked={deliveryZone === 'inside_dhaka'}
                    onChange={() => setDeliveryZone('inside_dhaka')}
                    className="accent-brand"
                  />
                  <span>{dt(t.checkout.insideDhaka)}</span>
                </label>
                <label
                  className={`flex items-center gap-2 border px-2.5 py-2 cursor-pointer transition ${
                    deliveryZone === 'outside_dhaka'
                      ? 'border-accent bg-white text-ink font-semibold'
                      : 'border-line text-ink-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="zone"
                    checked={deliveryZone === 'outside_dhaka'}
                    onChange={() => setDeliveryZone('outside_dhaka')}
                    className="accent-brand"
                  />
                  <span>{dt(t.checkout.outsideDhaka)}</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 text-xs text-ink-muted">
              <div className="flex justify-between">
                <span>{t.cart.subtotal}</span>
                <span className="font-medium text-ink">{formatBDT(subtotal)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>{t.cart.estimatedDelivery}</span>
                <span className="font-medium text-ink">
                  {subtotal >= freeDeliveryFrom ? (
                    <span className="text-emerald-700 font-semibold uppercase tracking-wider text-[11px]">
                      {dt(t.cart.complimentary)}
                    </span>
                  ) : (
                    formatBDT(deliveryFee)
                  )}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-line text-sm font-semibold text-ink">
                <span className="uppercase tracking-wider text-xs">{t.common.total}</span>
                <span className="font-serif-display text-xl font-bold text-ink">
                  {formatBDT(total)}
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={() => setIsCartDrawerOpen(false)}
              className="mt-5 flex w-full items-center justify-center gap-2 boutique-btn-primary py-3.5"
            >
              <span>{t.cart.checkout}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
