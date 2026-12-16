'use client';

/**
 * Three-step modal for recording manual WhatsApp/Messenger orders (customer, delivery/payment, pieces).
 * Renders as a bottom sheet on phones with a sticky running total footer; locks body scroll while open.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useDeliverySettings } from '@/core/services/delivery-settings.service';
import { deliveryFeeFor } from '@/core/utils/delivery.util';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { CartItem } from '@/core/models/cart.model';
import { CustomerProfile } from '@/core/models/customer.model';
import { DeliveryZone, OrderSource, PaymentMethod } from '@/core/models/order.model';
import {
  Banknote,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { adminTheme } from '../admin.palette';

interface AdminManualOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  customers?: CustomerProfile[];
  manualSource: OrderSource;
  onChangeManualSource: (source: OrderSource) => void;
  manualCustName: string;
  onChangeManualCustName: (val: string) => void;
  manualCustPhone: string;
  onChangeManualCustPhone: (val: string) => void;
  manualCustAddress: string;
  onChangeManualCustAddress: (val: string) => void;
  manualDeliveryZone: DeliveryZone;
  onChangeManualDeliveryZone: (zone: DeliveryZone) => void;
  manualPaymentMethod: PaymentMethod;
  onChangeManualPaymentMethod: (method: PaymentMethod) => void;
  manualTrxId: string;
  onChangeManualTrxId: (val: string) => void;
  manualSenderPhone: string;
  onChangeManualSenderPhone: (val: string) => void;
  manualSelectedProductId?: string;
  onChangeManualSelectedProductId?: (id: string) => void;
  manualSelectedQty?: number;
  onChangeManualSelectedQty?: (qty: number) => void;
  manualItems: CartItem[];
  onUpdateManualItems?: React.Dispatch<React.SetStateAction<CartItem[]>>;
  onAddManualItem?: () => void;
  onRemoveManualItem: (productId: string) => void;
  onSubmitManualOrder: (e: React.FormEvent) => void;
}

const ZONE_OPTIONS: { value: DeliveryZone; label: string }[] = [
  { value: 'inside_dhaka', label: 'Inside Dhaka' },
  { value: 'outside_dhaka', label: 'Outside Dhaka' },
];

const PAYMENT_OPTIONS: {
  value: PaymentMethod;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'cod', label: 'COD', icon: Banknote },
  { value: 'bkash', label: 'bKash', icon: Smartphone },
  { value: 'card', label: 'Card', icon: CreditCard },
];

const taka = (n: number) => `৳${n.toLocaleString()}`;

/** Numbered section heading used inside the modal. */
function SectionTitle({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
          {step}
        </span>
        {title}
      </h4>
      {hint && <span className="text-xs text-slate-400">{hint}</span>}
    </div>
  );
}

/** Label row with an optional character counter on the right. */
function FieldLabel({
  htmlFor,
  label,
  required,
  count,
  max,
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
  count?: number;
  max?: number;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between">
      <label htmlFor={htmlFor} className="text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      {max !== undefined && count !== undefined && (
        <span className={`text-[11px] tabular-nums ${count >= max ? 'text-amber-600' : 'text-slate-400'}`}>
          {count}/{max}
        </span>
      )}
    </div>
  );
}

/** Selectable card used for the delivery zone and payment method choices. */
function ChoiceCard({
  name,
  checked,
  onSelect,
  label,
  hint,
  icon: Icon,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  hint: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <label
      className={`relative flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-900/20 ${
        checked
          ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      <span
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          checked ? 'border-slate-900 bg-slate-900' : 'border-slate-300 bg-white'
        }`}
        aria-hidden="true"
      >
        {checked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-900">
          {Icon && <Icon className="h-3.5 w-3.5 text-slate-500" />}
          {label}
        </span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );
}

/** Compact − qty + control. */
function QtyStepper({
  qty,
  max,
  onStep,
  label,
}: {
  qty: number;
  max: number;
  onStep: (step: number) => void;
  label: string;
}) {
  const tmo = useI18n().t.admin.manual;
  const stepBtn =
    'flex h-7 w-7 items-center justify-center text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30';
  return (
    <div className="inline-flex shrink-0 items-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
      <button type="button" onClick={() => onStep(-1)} className={stepBtn} aria-label={fill(tmo.removeOne, { name: label })}>
        <Minus className="h-3 w-3" />
      </button>
      <span className="w-7 text-center text-sm font-medium tabular-nums text-slate-900">{qty}</span>
      <button
        type="button"
        disabled={qty >= max}
        onClick={() => onStep(1)}
        className={stepBtn}
        aria-label={fill(tmo.addOneOf, { name: label })}
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

/** Controlled manual-order dialog with returning-customer autofill, searchable piece picker, and live totals. */
export function AdminManualOrderModal({
  isOpen,
  onClose,
  products,
  customers = [],
  manualSource,
  onChangeManualSource,
  manualCustName,
  onChangeManualCustName,
  manualCustPhone,
  onChangeManualCustPhone,
  manualCustAddress,
  onChangeManualCustAddress,
  manualDeliveryZone,
  onChangeManualDeliveryZone,
  manualPaymentMethod,
  onChangeManualPaymentMethod,
  manualTrxId,
  onChangeManualTrxId,
  manualSenderPhone,
  onChangeManualSenderPhone,
  manualItems,
  onUpdateManualItems,
  onRemoveManualItem,
  onSubmitManualOrder,
}: AdminManualOrderModalProps) {
  const delivery = useDeliverySettings();
  const { t } = useI18n();
  const tmo = t.admin.manual;
  const tc = t.admin.common;
  const [pieceSearch, setPieceSearch] = useState('');
  const [pieceCategory, setPieceCategory] = useState<string>('all');

  // Stop the page behind the dialog from scrolling.
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const inStockProducts = useMemo(() => products.filter((p) => p.stock > 0), [products]);

  const categories = useMemo(() => {
    const seen = new Map<string, { label: string; count: number }>();
    for (const p of inStockProducts) {
      const entry = seen.get(p.category);
      if (entry) entry.count += 1;
      else seen.set(p.category, { label: p.categoryName || p.category, count: 1 });
    }
    return [...seen.entries()].map(([value, v]) => ({ value, ...v }));
  }, [inStockProducts]);

  const availableProducts = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    return inStockProducts.filter((p) => {
      const matchesCat = pieceCategory === 'all' || p.category === pieceCategory;
      const matchesSearch =
        !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [inStockProducts, pieceCategory, pieceSearch]);

  // Returning customers: match on what has been typed so far, otherwise show the first few.
  const customerSuggestions = useMemo(() => {
    const phone = manualCustPhone.trim();
    const name = manualCustName.trim().toLowerCase();
    if (phone.length > 0 && customers.some((c) => c.phone === phone)) return [];
    if (phone.length >= 3) return customers.filter((c) => c.phone.includes(phone)).slice(0, 6);
    if (name.length >= 2) return customers.filter((c) => c.fullName.toLowerCase().includes(name)).slice(0, 6);
    return customers.slice(0, 6);
  }, [customers, manualCustName, manualCustPhone]);

  if (!isOpen) return null;

  const handleQuickAddProduct = (prod: Product) => {
    if (prod.stock <= 0 || !onUpdateManualItems) return;
    onUpdateManualItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.product.id === prod.id);
      if (existingIdx !== -1) {
        const currentQty = prev[existingIdx].quantity;
        if (currentQty >= prod.stock) return prev;
        const next = [...prev];
        next[existingIdx] = { ...next[existingIdx], quantity: currentQty + 1 };
        return next;
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
  };

  const handleStepItemQty = (prod: Product, step: number) => {
    if (!onUpdateManualItems) return;
    onUpdateManualItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.product.id === prod.id);
      if (existingIdx === -1) return prev;
      const nextQty = prev[existingIdx].quantity + step;
      if (nextQty <= 0) return prev.filter((i) => i.product.id !== prod.id);
      if (nextQty > prod.stock) return prev;
      const next = [...prev];
      next[existingIdx] = { ...next[existingIdx], quantity: nextQty };
      return next;
    });
  };

  const handleSelectExistingCustomer = (c: CustomerProfile) => {
    onChangeManualCustName(c.fullName);
    onChangeManualCustPhone(c.phone);
    if (c.defaultAddress) onChangeManualCustAddress(c.defaultAddress);
    if (c.deliveryZone) onChangeManualDeliveryZone(c.deliveryZone);
  };

  const hasItems = manualItems.length > 0;
  const manualSubtotal = manualItems.reduce((sum, i) => sum + i.product.priceBDT * i.quantity, 0);
  // Same rule as the storefront bag and `admin.feature.tsx` when the order is saved.
  const manualFee = hasItems ? deliveryFeeFor(delivery, manualDeliveryZone, manualSubtotal) : 0;
  const isFreeDelivery = hasItems && manualFee === 0;
  const manualCodFee = hasItems && manualPaymentMethod === 'cod' ? delivery.codFee : 0;
  const zoneHint = (zone: DeliveryZone) => fill(tmo.zoneHint, { amount: taka(delivery.zones[zone].fee) });
  const paymentHint = (method: PaymentMethod) =>
    method === 'cod'
      ? fill(tmo.codHint, { amount: taka(delivery.codFee) })
      : method === 'bkash'
        ? fill(tmo.bkashHint, { amount: taka(delivery.codFee) })
        : tmo.online;
  const manualTotal = manualSubtotal + manualFee + manualCodFee;
  const totalSelectedUnits = manualItems.reduce((s, i) => s + i.quantity, 0);

  const channelBtn = (active: boolean, tone: 'whatsapp' | 'messenger') =>
    `flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition cursor-pointer ${
      active
        ? tone === 'whatsapp'
          ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200'
          : 'bg-white text-sky-700 shadow-xs ring-1 ring-sky-200'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-order-title"
    >
      <form
        onSubmit={onSubmitManualOrder}
        className="flex max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-white text-slate-900 shadow-2xl sm:max-h-[min(92dvh,880px)] sm:rounded-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 sm:flex">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 id="manual-order-title" className="text-base font-semibold text-slate-900 sm:text-lg">
                {t.admin.modals.manualModalTitle}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{t.admin.modals.manualModalSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label={t.admin.modals.cancel}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
          {/* Left: customer, delivery and payment */}
          <div className="space-y-7 px-5 py-5 sm:px-6 lg:overflow-y-auto">
            <section>
              <SectionTitle step={1} title={tmo.customer} />

              <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label={tmo.channel}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={manualSource === 'whatsapp'}
                  onClick={() => onChangeManualSource('whatsapp')}
                  className={channelBtn(manualSource === 'whatsapp', 'whatsapp')}
                >
                  <MessageCircle className="h-4 w-4" />
                  {tc.sourceWhatsapp}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={manualSource === 'messenger'}
                  onClick={() => onChangeManualSource('messenger')}
                  className={channelBtn(manualSource === 'messenger', 'messenger')}
                >
                  <MessageCircle className="h-4 w-4" />
                  {tc.sourceMessenger}
                </button>
              </div>

              {customerSuggestions.length > 0 && (
                <div className="mb-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <UserCheck className="h-3.5 w-3.5" />
                    {tmo.returning}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {customerSuggestions.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectExistingCustomer(c)}
                        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="block text-xs font-medium text-slate-900">{c.fullName}</span>
                        <span className="block text-[11px] tabular-nums text-slate-500">{c.phone}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="mo-name" label={tmo.fullName} required count={manualCustName.length} max={30} />
                  <input
                    id="mo-name"
                    type="text"
                    required
                    maxLength={30}
                    autoComplete="off"
                    value={manualCustName}
                    onChange={(e) => onChangeManualCustName(e.target.value)}
                    placeholder={tmo.namePlaceholder}
                    className={adminTheme.input.base}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="mo-phone" label={tmo.phone} required count={manualCustPhone.length} max={11} />
                  <input
                    id="mo-phone"
                    type="tel"
                    required
                    maxLength={14}
                    inputMode="tel"
                    autoComplete="off"
                    value={manualCustPhone}
                    onChange={(e) => onChangeManualCustPhone(e.target.value.replace(/[^\d+]/g, '').slice(0, 14))}
                    placeholder="017XXXXXXXX"
                    className={`${adminTheme.input.base} tabular-nums`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel
                    htmlFor="mo-address"
                    label={tmo.address}
                    required
                    count={manualCustAddress.length}
                    max={250}
                  />
                  <textarea
                    id="mo-address"
                    required
                    rows={2}
                    maxLength={250}
                    value={manualCustAddress}
                    onChange={(e) => onChangeManualCustAddress(e.target.value)}
                    placeholder={tmo.addressPlaceholder}
                    className={`${adminTheme.input.base} resize-none`}
                  />
                </div>
              </div>
            </section>

            <section>
              <SectionTitle step={2} title={tmo.deliveryPayment} />

              <fieldset>
                <legend className="mb-1.5 text-xs font-medium text-slate-700">{tmo.zone}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {ZONE_OPTIONS.map((z) => (
                    <ChoiceCard
                      key={z.value}
                      name="mo-zone"
                      checked={manualDeliveryZone === z.value}
                      onSelect={() => onChangeManualDeliveryZone(z.value)}
                      label={z.value === 'inside_dhaka' ? tc.insideDhaka : tc.outsideDhaka}
                      hint={zoneHint(z.value)}
                    />
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-4">
                <legend className="mb-1.5 text-xs font-medium text-slate-700">{tmo.payment}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_OPTIONS.map((m) => (
                    <ChoiceCard
                      key={m.value}
                      name="mo-payment"
                      checked={manualPaymentMethod === m.value}
                      onSelect={() => onChangeManualPaymentMethod(m.value)}
                      label={m.value === 'card' ? tmo.card : m.label}
                      hint={paymentHint(m.value)}
                      icon={m.icon}
                    />
                  ))}
                </div>
              </fieldset>

              {manualPaymentMethod === 'bkash' && (
                <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-pink-200 bg-pink-50/60 p-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel
                      htmlFor="mo-sender"
                      label={tmo.sender}
                      count={manualSenderPhone.length}
                      max={11}
                    />
                    <input
                      id="mo-sender"
                      type="text"
                      inputMode="tel"
                      maxLength={14}
                      value={manualSenderPhone}
                      onChange={(e) =>
                        onChangeManualSenderPhone(e.target.value.replace(/[^\d+]/g, '').slice(0, 14))
                      }
                      placeholder="01XXXXXXXXX"
                      className={`${adminTheme.input.base} tabular-nums`}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="mo-trx" label={tmo.trx} count={manualTrxId.length} max={15} />
                    <input
                      id="mo-trx"
                      type="text"
                      maxLength={15}
                      value={manualTrxId}
                      onChange={(e) =>
                        onChangeManualTrxId(
                          e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 15)
                        )
                      }
                      placeholder={tmo.trxPlaceholder}
                      className={`${adminTheme.input.base} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
                    />
                  </div>
                  <p className="text-xs text-pink-800 sm:col-span-2">
                    {tmo.trxNote}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right: piece picker and order summary */}
          <div className="flex flex-col border-t border-slate-200 bg-slate-50/70 lg:min-h-0 lg:border-l lg:border-t-0">
            <section className="flex flex-col px-5 pt-5 sm:px-6 lg:min-h-0 lg:flex-1">
              <SectionTitle step={3} title={tmo.pieces} hint={fill(tc.inStockCount, { n: inStockProducts.length })} />

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={pieceSearch}
                  onChange={(e) => setPieceSearch(e.target.value)}
                  placeholder={tmo.search}
                  aria-label={tmo.searchLabel}
                  className={`${adminTheme.input.base} pl-9`}
                />
              </div>

              <div className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1 pb-1">
                {[{ value: 'all', label: tc.all, count: inStockProducts.length }, ...categories].map((cat) => {
                  const active = pieceCategory === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setPieceCategory(cat.value)}
                      aria-pressed={active}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {cat.label}
                      <span className={`tabular-nums ${active ? 'text-white/70' : 'text-slate-400'}`}>{cat.count}</span>
                    </button>
                  );
                })}
              </div>

              <ul className="mt-2 max-h-72 min-h-[10rem] divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white lg:max-h-none lg:flex-1">
                {availableProducts.length === 0 ? (
                  <li className="px-4 py-10 text-center text-sm text-slate-500">
                    {tmo.noMatch}
                  </li>
                ) : (
                  availableProducts.map((p) => {
                    const inBagQty = manualItems.find((i) => i.product.id === p.id)?.quantity ?? 0;
                    return (
                      <li
                        key={p.id}
                        className={`flex items-center gap-3 px-3 py-2 transition ${inBagQty > 0 ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}`}
                      >
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
                          <SafeImage src={p.imageUrl} alt={p.name} fill unoptimized className="object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="wrap-anywhere text-sm font-medium text-slate-900">{p.name}</div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-medium tabular-nums text-slate-700">{taka(p.priceBDT)}</span>
                            <span aria-hidden="true">·</span>
                            <span className={p.stock <= 2 ? 'font-medium text-amber-600' : ''}>
                              {fill(tc.leftCount, { n: p.stock })}
                            </span>
                          </div>
                        </div>
                        {inBagQty > 0 ? (
                          <QtyStepper
                            qty={inBagQty}
                            max={p.stock}
                            onStep={(step) => handleStepItemQty(p, step)}
                            label={p.name}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickAddProduct(p)}
                            className={`${adminTheme.button.secondary} shrink-0 px-2.5 py-1.5 text-xs`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {tc.add}
                          </button>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>
            </section>

            <section className="shrink-0 px-5 pb-5 pt-4 sm:px-6">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShoppingBag className="h-4 w-4 text-slate-500" />
                  {tmo.order}
                </h4>
                <span className="text-xs tabular-nums text-slate-500">
                  {totalSelectedUnits === 1 ? tmo.onePiece : fill(tmo.nPieces, { n: totalSelectedUnits })}
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white">
                {!hasItems ? (
                  <div className="px-4 py-5 text-center text-sm text-slate-500">
                    {tmo.emptyBefore} <span className="font-medium text-slate-700">{tc.add}</span> {tmo.emptyAfter}
                  </div>
                ) : (
                  <ul className="max-h-36 divide-y divide-slate-100 overflow-y-auto">
                    {manualItems.map((item) => (
                      <li key={item.product.id} className="flex items-center gap-2.5 px-3 py-2">
                        <span className="w-6 shrink-0 text-xs font-medium tabular-nums text-slate-500">
                          {item.quantity}×
                        </span>
                        <span className="min-w-0 flex-1 wrap-anywhere text-sm text-slate-800">{item.product.name}</span>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-slate-900">
                          {taka(item.product.priceBDT * item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveManualItem(item.product.id)}
                          className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title={t.admin.modals.remove}
                          aria-label={`${t.admin.modals.remove} ${item.product.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <dl className="space-y-1 border-t border-slate-100 px-3 py-2.5 text-sm">
                  <div className="flex justify-between text-slate-500">
                    <dt>{tc.subtotal}</dt>
                    <dd className="tabular-nums">{taka(manualSubtotal)}</dd>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <dt>{manualDeliveryZone === 'inside_dhaka' ? tmo.deliveryInside : tmo.deliveryOutside}</dt>
                    <dd className={`tabular-nums ${isFreeDelivery ? 'font-medium text-emerald-600' : ''}`}>
                      {isFreeDelivery ? tc.free : taka(manualFee)}
                    </dd>
                  </div>
                  {manualCodFee > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <dt>{tmo.codFee}</dt>
                      <dd className="tabular-nums">{taka(manualCodFee)}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">{tc.total}</div>
            <div className="text-xl font-semibold tabular-nums leading-tight text-slate-900">{taka(manualTotal)}</div>
          </div>
          <div className="flex items-center gap-2">
            {!hasItems && (
              <span className="hidden text-xs text-slate-400 md:inline">{tmo.addOne}</span>
            )}
            <button type="button" onClick={onClose} className={`${adminTheme.button.secondary} max-sm:hidden`}>
              {t.admin.modals.cancel}
            </button>
            <button type="submit" disabled={!hasItems} className={adminTheme.button.primary}>
              {t.admin.modals.createOrderBtn}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
