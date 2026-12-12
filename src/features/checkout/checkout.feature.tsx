'use client';

/**
 * Checkout flow for `/checkout`: gates ordering behind customer sign-in, refreshes bag prices and
 * stock from Supabase before submission, saves orders via `orderService` (`/api/orders`),
 * decrements stock, and fires a non-blocking invoice request (`/api/send-invoice`).
 */

import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { useCart, type CartSyncChange } from '@/core/services/cart.context';
import { deliverySettingsService, useDeliverySettings, useDeliveryText } from '@/core/services/delivery-settings.service';
import { orderService } from '@/core/services/order.service';
import { productService } from '@/core/services/product.service';
import { customerService, CUSTOMER_AUTH_CHANGED_EVENT } from '@/core/services/customer.service';
import { CustomerProfile } from '@/core/models/customer.model';
import { Order, PaymentMethod } from '@/core/models/order.model';
import { formatBDT } from '@/core/utils/currency.util';
import { generateOrderNumber } from '@/core/utils/order-number.util';
import { useI18n } from '@/core/i18n/i18n.context';
import { ChoiceCard, FieldLabel, FieldMessage, fieldInputClass } from '@/shared/form-field/form-field.component';
import { AuthMode, CustomerAuthForm } from '@/shared/customer-auth-form/customer-auth-form.component';
import {
  normalizeBdPhone,
  sanitizePhoneInput,
  validateAddress,
  validateEmail,
  validateFullName,
  validatePhone,
} from '@/core/utils/customer-validation.util';
import {
  CheckCircle2,
  Truck,
  ShoppingBag,
  ArrowLeft,
  CreditCard,
  Smartphone,
  Copy,
  Check,
  AlertCircle,
  Lock,
} from 'lucide-react';

const emptySubscribe = () => () => {};

/** The quick demo sign-in uses a shared test account, so it is only offered in development. */
const SHOW_DEMO_SIGN_IN = process.env.NODE_ENV !== 'production';
const EMAIL_MAX_LENGTH = 100;

// Some translated labels already end in "*" or a "({inside})" price; the form adds its own marker and price.
const withoutRequiredMark = (label: string) => label.replace(/\s*\*+\s*$/, '');
const withoutPrice = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** Hydration-safe wrapper for `/checkout`; waits for client mount before reading localStorage cart and auth state. */
export function CheckoutFeature() {
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  if (!isMounted) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center min-h-[40vh]">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
        <span className="text-sm text-ink-muted">Loading checkout…</span>
      </div>
    );
  }

  return <CheckoutContent />;
}

/** Customer-facing line for each change made to the bag. */
function describeCartChanges(changes: CartSyncChange[]): string[] {
  return changes.map((c) => {
    switch (c.kind) {
      case 'removed':
        return `"${c.name}" is no longer available and was removed from your bag.`;
      case 'sold_out':
        return `"${c.name}" just sold out and was removed from your bag.`;
      case 'quantity_reduced':
        return `Only ${c.value} of "${c.name}" left, so the quantity was reduced.`;
      case 'price_changed':
        return `The price of "${c.name}" is now ${formatBDT(c.value ?? 0)}.`;
    }
  });
}

function CheckoutContent() {
  const { t } = useI18n();
  const { items, subtotal, deliveryZone, setDeliveryZone, deliveryFee, total, clearCart, syncWithCatalogue } =
    useCart();
  const [cartNotice, setCartNotice] = useState<string[] | null>(null);
  const bagCheckedRef = useRef(false);

  // When the page opens with items in the bag, load their current price and stock from
  // the database, so the totals shown are right before the customer fills in the form.
  useEffect(() => {
    if (bagCheckedRef.current || items.length === 0) return;
    bagCheckedRef.current = true;
    void productService.refreshProductsFromDb(items.map((item) => item.product.id)).then(() => {
      const changes = syncWithCatalogue((id) => productService.getProductById(id));
      if (changes.length > 0) setCartNotice(describeCartChanges(changes));
    });
  }, [items, syncWithCatalogue]);

  const [loggedInCustomer, setLoggedInCustomer] = useState<CustomerProfile | null>(() =>
    customerService.getCurrentCustomer()
  );

  const [fullName, setFullName] = useState(() => customerService.getCurrentCustomer()?.fullName || '');
  const [phone, setPhone] = useState(() => customerService.getCurrentCustomer()?.phone || '');
  const [email, setEmail] = useState(() => customerService.getCurrentCustomer()?.email || '');
  const [address, setAddress] = useState(() => customerService.getCurrentCustomer()?.defaultAddress || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [bkashSenderNumber, setBkashSenderNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [copiedBkash, setCopiedBkash] = useState(false);

  // Card payment option visibility flag (can be toggled to true when gateway is integrated)
  const SHOW_CARD_PAYMENT = false;

  // Field Validation States
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [trxIdError, setTrxIdError] = useState<string | null>(null);
  const [senderPhoneError, setSenderPhoneError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  const delivery = useDeliverySettings();
  const dt = useDeliveryText();
  // Cash on delivery handling fee (set in admin → Delivery)
  const codFee = paymentMethod === 'cod' ? delivery.codFee : 0;
  const finalTotal = total + codFee;

  // Checkout Authentication Gate State (login required to order)
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  const sanitizeTrxId = (value: string): string => {
    return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 15);
  };

  // Keep customer auth state and unfilled delivery fields in sync across tabs or in-page sign-in
  useEffect(() => {
    const syncCustomer = () => {
      const current = customerService.getCurrentCustomer();
      setLoggedInCustomer(current);
      if (current) {
        setFullName((prev) => (prev ? prev : current.fullName || ''));
        setPhone((prev) => (prev ? prev : current.phone || ''));
        setEmail((prev) => (prev ? prev : current.email || ''));
        setAddress((prev) => (prev ? prev : current.defaultAddress || ''));
        if (current.deliveryZone) {
          setDeliveryZone(current.deliveryZone);
        }
      }
    };

    syncCustomer();

    window.addEventListener(CUSTOMER_AUTH_CHANGED_EVENT, syncCustomer);
    window.addEventListener('storage', syncCustomer);
    return () => {
      window.removeEventListener(CUSTOMER_AUTH_CHANGED_EVENT, syncCustomer);
      window.removeEventListener('storage', syncCustomer);
    };
  }, [setDeliveryZone]);

  const storeBkashNumber = orderService.getBkashNumber();

  const paymentMethodLabel = (method: PaymentMethod): string => {
    switch (method) {
      case 'card':
        return t.checkout.cardTitle;
      case 'bkash':
        return t.checkout.bkashTitle;
      case 'cod':
        return t.checkout.codTitle;
    }
  };

  const handleCopyBkash = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(storeBkashNumber);
      setCopiedBkash(true);
      setTimeout(() => setCopiedBkash(false), 2000);
    }
  };

  const handleAuthenticated = (signedIn: CustomerProfile) => {
    setLoggedInCustomer(signedIn);
    setFullName(signedIn.fullName);
    setPhone(signedIn.phone);
    setEmail(signedIn.email || '');
    setAddress(signedIn.defaultAddress);
    if (signedIn.deliveryZone) setDeliveryZone(signedIn.deliveryZone);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!loggedInCustomer) {
      const el = document.getElementById('checkout-auth-card');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    setNameError(null);
    setPhoneError(null);
    setEmailError(null);
    setAddressError(null);
    setTrxIdError(null);
    setSenderPhoneError(null);

    let hasError = false;

    const nameProblem = validateFullName(fullName);
    const phoneProblem = validatePhone(phone);
    const emailProblem = validateEmail(email);
    const addressProblem = validateAddress(address);
    setNameError(nameProblem);
    setPhoneError(phoneProblem);
    setEmailError(emailProblem);
    setAddressError(addressProblem);
    if (nameProblem || phoneProblem || emailProblem || addressProblem) hasError = true;

    if (paymentMethod === 'bkash') {
      if (!trxId.trim() || trxId.trim().length < 6) {
        setTrxIdError('Please enter your bKash Transaction ID (at least 6 characters).');
        hasError = true;
      } else if (trxId.trim().length > 15) {
        setTrxIdError('bKash Transaction ID cannot exceed 15 characters.');
        hasError = true;
      }
      if (bkashSenderNumber.trim()) {
        if (!normalizeBdPhone(bkashSenderNumber)) {
          setSenderPhoneError('Please enter a valid 11-digit bKash sender number (e.g. 017XXXXXXXX).');
          hasError = true;
        }
      }
    }

    if (hasError) {
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    // The bag keeps a copy of each product from when it was added. Load the current price
    // and stock of those products from the database, then check the bag against them, so
    // the order never uses an old price or more units than are in stock. (If the database
    // cannot be reached, the last loaded copy is used.)
    await productService.refreshProductsFromDb(items.map((item) => item.product.id));
    const cartChanges = syncWithCatalogue((id) => productService.getProductById(id));
    if (cartChanges.length > 0) {
      setCartNotice(describeCartChanges(cartChanges));
      setIsSubmitting(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setCartNotice(null);

    const orderNumber = generateOrderNumber();
    const activeCustomer = customerService.getCurrentCustomer();

    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      orderNumber,
      createdAt: new Date().toISOString(),
      customerId: activeCustomer ? activeCustomer.id : undefined,
      customerPhone: phone.trim(),
      customer: {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || activeCustomer?.email || undefined,
        address: address.trim(),
        deliveryZone,
        notes: notes.trim() || undefined,
        customerId: activeCustomer ? activeCustomer.id : undefined,
      },
      items: [...items],
      subtotal,
      deliveryFee,
      total: finalTotal,
      paymentMethod,
      status: 'pending',
      paymentStatus: 'pending',
      estimatedDelivery: delivery.zones[deliveryZone].days,
      trxId: paymentMethod === 'bkash' ? trxId.trim().toUpperCase() : undefined,
      bkashSenderNumber:
        paymentMethod === 'bkash' && bkashSenderNumber.trim()
          ? bkashSenderNumber.trim()
          : undefined,
    };

    // The server recalculates every price, checks the stock and takes it in one step.
    // Only what it confirms is shown to the customer.
    const result = await orderService.placeOrder(newOrder);
    if (result.status !== 'ok') {
      if (result.status === 'rejected' && result.code === 'total_changed') {
        await deliverySettingsService.refresh();
        setCartNotice([t.checkout.orderTotalChanged]);
      } else if (result.status === 'rejected') {
        await productService.refreshProductsFromDb(items.map((item) => item.product.id));
        const changes = syncWithCatalogue((id) => productService.getProductById(id));
        setCartNotice([t.checkout.orderBagChanged, ...describeCartChanges(changes)]);
      } else {
        setCartNotice([t.checkout.orderFailed]);
      }
      setIsSubmitting(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const placedOrder = result.order;

    if (placedOrder.trxId) {
      void customerService.addTrxIdToCustomer(phone, placedOrder.trxId);
    }

    // 4. Trigger automated email invoice in background (safe, inactive by default until Gmail credentials are set)
    void fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order: placedOrder }),
    }).catch(() => {
      // Background non-blocking call: checkout never fails if email is inactive or offline
    });

    setCompletedOrder(placedOrder);
    clearCart();
    setIsSubmitting(false);
  };

  // Order Confirmation State
  if (completedOrder) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center sm:py-16">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <span className="inline-flex rounded-full bg-muted px-3 py-1 font-mono text-xs font-semibold text-ink-muted">
          {t.checkout.orderNumber}: {completedOrder.orderNumber}
        </span>
        <h1 className="mt-4 font-serif-display text-3xl font-medium text-ink sm:text-4xl">
          {t.checkout.orderConfirmed}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">{t.checkout.confirmationNotice}</p>

        <dl className="mt-8 divide-y divide-line rounded-xl border border-line bg-white text-left text-sm shadow-sm">
          <div className="flex justify-between gap-4 px-5 py-3.5">
            <dt className="text-ink-muted">{t.checkout.deliveryAddress}</dt>
            <dd className="max-w-[60%] text-right font-medium text-ink">{completedOrder.customer.address}</dd>
          </div>
          <div className="flex justify-between gap-4 px-5 py-3.5">
            <dt className="text-ink-muted">{t.checkout.estimatedDelivery}</dt>
            <dd className="font-medium text-ink">
              {completedOrder.estimatedDelivery ||
                delivery.zones[completedOrder.customer.deliveryZone].days}
            </dd>
          </div>
          <div className="flex justify-between gap-4 px-5 py-3.5">
            <dt className="text-ink-muted">{t.checkout.paymentMethod}</dt>
            <dd className="text-right font-medium text-ink">{paymentMethodLabel(completedOrder.paymentMethod)}</dd>
          </div>
          {completedOrder.paymentMethod === 'cod' && completedOrder.total - completedOrder.subtotal - completedOrder.deliveryFee > 0 && (
            <div className="flex justify-between gap-4 px-5 py-3.5">
              <dt className="text-ink-muted">Cash on delivery fee</dt>
              <dd className="font-medium text-ink">
                +{formatBDT(completedOrder.total - completedOrder.subtotal - completedOrder.deliveryFee)}
              </dd>
            </div>
          )}
          {completedOrder.trxId && (
            <div className="flex justify-between gap-4 px-5 py-3.5">
              <dt className="text-ink-muted">bKash TrxID</dt>
              <dd className="font-mono font-semibold text-pink-700">{completedOrder.trxId}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4 bg-muted/40 px-5 py-4">
            <dt className="font-semibold text-ink">{t.checkout.totalAmount}</dt>
            <dd className="font-serif-display text-2xl font-semibold text-ink">{formatBDT(completedOrder.total)}</dd>
          </div>
        </dl>

        <div className="mt-8 grid gap-3 sm:flex sm:justify-center">
          <Link href={`/account?orderNumber=${completedOrder.orderNumber}`} className="boutique-btn-primary px-7 py-3.5">
            {t.checkout.trackOrderLive}
          </Link>
          <Link href="/shop" className="boutique-btn-outline px-6 py-3.5">
            {t.checkout.continueShopping}
          </Link>
        </div>
      </div>
    );
  }

  // Empty Bag State
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft/50">
          <ShoppingBag className="h-7 w-7 text-accent-strong" />
        </div>
        <h2 className="font-serif-display text-3xl font-medium text-ink">{t.checkout.emptyBagTitle}</h2>
        <p className="mt-1.5 text-sm text-ink-muted">{t.checkout.emptyBagDesc}</p>
        <Link href="/shop" className="boutique-btn-primary mt-6 inline-flex px-7 py-3.5">
          {t.hero.shopNow}
        </Link>
      </div>
    );
  }

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const freeDelivery = delivery.freeDeliveryFrom > 0 && subtotal >= delivery.freeDeliveryFrom;
  const paymentCard = (selected: boolean) =>
    `rounded-lg border transition ${
      selected ? 'border-accent bg-accent-soft/20 ring-1 ring-accent' : 'border-line bg-white hover:border-line-strong'
    }`;
  const zonePrice = (price: string) =>
    freeDelivery ? (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
        {dt(t.checkout.freeShippingBadge)}
      </span>
    ) : (
      <span className="font-semibold text-ink">{price}</span>
    );

  // Shared order summary sidebar rendered in both the sign-in gate and the checkout form
  const renderOrderSummary = (isAuthGate: boolean) => (
    <section
      id="order-summary"
      className="scroll-mt-28 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-serif-display text-xl font-medium text-ink">{t.checkout.orderSummary}</h2>
        <span className="text-sm text-ink-muted">
          {itemCount} item{itemCount === 1 ? '' : 's'}
        </span>
      </div>

      <ul className="max-h-72 divide-y divide-line overflow-y-auto pr-1">
        {items.map(({ product, quantity }) => (
          <li key={product.id} className="flex items-center gap-3.5 py-3 first:pt-0">
            <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
              <SafeImage src={product.imageUrl} alt={product.name} fill sizes="56px" className="object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-sm font-medium text-ink first-letter:uppercase">{product.name}</div>
              <div className="mt-0.5 text-xs text-ink-muted">
                {t.productDetail.qty}: {quantity} × {formatBDT(product.priceBDT)}
              </div>
            </div>
            <div className="shrink-0 text-sm font-semibold text-ink">{formatBDT(product.priceBDT * quantity)}</div>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">{t.checkout.subtotal}</dt>
          <dd className="font-medium text-ink">{formatBDT(subtotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">
            {t.checkout.delivery} ({deliveryZone === 'inside_dhaka' ? t.account.insideDhaka : t.account.outsideDhaka})
          </dt>
          <dd>{freeDelivery ? zonePrice('') : <span className="font-medium text-ink">{formatBDT(deliveryFee)}</span>}</dd>
        </div>
        {codFee > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Cash on delivery fee</dt>
            <dd className="font-medium text-ink">+{formatBDT(codFee)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="shrink-0 text-ink-muted">{t.checkout.selectedPayment}</dt>
          <dd className="text-right font-medium text-accent-deep">{paymentMethodLabel(paymentMethod)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3.5">
          <dt className="font-semibold text-ink">{t.checkout.total}</dt>
          <dd className="font-serif-display text-2xl font-semibold text-ink">{formatBDT(finalTotal)}</dd>
        </div>
      </dl>

      {isAuthGate ? (
        // The sign-in form is the only button here; this just says why.
        <p className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-center text-xs text-ink-muted">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          Sign in or create an account to complete your order.
        </p>
      ) : (
        <button
          type="submit"
          disabled={isSubmitting}
          className="boutique-btn-primary mt-6 flex w-full cursor-pointer items-center justify-center gap-2 py-4 disabled:opacity-50"
        >
          <Lock className="h-4 w-4" />
          <span>{isSubmitting ? t.checkout.processing : t.checkout.confirmOrder}</span>
        </button>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 md:mb-8">
        <h1 className="font-serif-display text-3xl text-ink sm:text-4xl">{t.checkout.title}</h1>
        <Link
          href="/shop"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.checkout.continueShopping}</span>
        </Link>
      </div>

      {/* Phones: the summary sits below the form, so show the total up front. */}
      <a
        href="#order-summary"
        className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3 text-sm shadow-sm lg:hidden"
      >
        <span className="flex items-center gap-2 text-ink-muted">
          <ShoppingBag className="h-4 w-4 text-accent-strong" />
          {itemCount} item{itemCount === 1 ? '' : 's'} · view summary
        </span>
        <span className="font-serif-display text-lg font-semibold text-ink">{formatBDT(finalTotal)}</span>
      </a>

      {cartNotice && cartNotice.length > 0 && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Your bag was updated. Please review it before placing your order.</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {cartNotice.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!loggedInCustomer ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
          {/* Sign in gate */}
          <div className="lg:col-span-7">
            <section
              id="checkout-auth-card"
              className="scroll-mt-28 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-8"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft/60 text-accent-strong">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-serif-display text-xl font-medium text-ink sm:text-2xl">
                    Sign in to place your order
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    We use your account to fill in your delivery details and show live courier tracking.
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <CustomerAuthForm
                  idPrefix="checkout"
                  mode={authMode}
                  onModeChange={setAuthMode}
                  onAuthenticated={handleAuthenticated}
                  submitLabels={{ login: 'Sign in and continue', register: 'Create account and continue' }}
                  demoLogin={
                    SHOW_DEMO_SIGN_IN
                      ? { identifier: 'customer@melo.com', password: 'melo1234', label: 'Demo sign in (development only)' }
                      : undefined
                  }
                />
              </div>
            </section>
          </div>

          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28">{renderOrderSummary(true)}</div>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: contact and delivery */}
            <section className="rounded-xl border border-line bg-white p-5 shadow-sm sm:p-7">
              <StepHeading step={1} title={t.checkout.customerInfo} />

              <div className="mt-5 flex flex-col gap-3 rounded-lg bg-muted/60 p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
                  <p className="text-ink-muted">
                    Signed in as <span className="font-semibold text-ink">{loggedInCustomer.fullName}</span>. We filled
                    in your saved details; you can change them for this order.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 pl-6 text-sm sm:pl-0">
                  <button
                    type="button"
                    onClick={() => {
                      setFullName(loggedInCustomer.fullName || '');
                      setPhone(loggedInCustomer.phone || '');
                      setEmail(loggedInCustomer.email || '');
                      setAddress(loggedInCustomer.defaultAddress || '');
                      if (loggedInCustomer.deliveryZone) {
                        setDeliveryZone(loggedInCustomer.deliveryZone);
                      }
                    }}
                    className="cursor-pointer font-semibold text-accent-deep hover:underline"
                    title="Reset form fields to your saved account profile"
                  >
                    Reset
                  </button>
                  <span aria-hidden="true" className="text-line-strong">
                    |
                  </span>
                  <Link href="/account" className="font-semibold text-ink hover:text-accent-deep">
                    My account
                  </Link>
                </div>
              </div>

              <div className="mt-6 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="co-name" required count={`${fullName.length}/30`}>
                      {withoutRequiredMark(t.checkout.fullName)}
                    </FieldLabel>
                    <input
                      id="co-name"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={30}
                      placeholder={t.checkout.fullNamePlaceholder}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      className={fieldInputClass(!!nameError)}
                    />
                    <FieldMessage error={nameError} />
                  </div>

                  <div>
                    <FieldLabel htmlFor="co-phone" required count={`${phone.length}/11`}>
                      {withoutRequiredMark(t.checkout.phone)}
                    </FieldLabel>
                    <input
                      id="co-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      maxLength={14}
                      placeholder={t.checkout.phonePlaceholder}
                      value={phone}
                      onChange={(e) => {
                        setPhone(sanitizePhoneInput(e.target.value));
                        if (phoneError) setPhoneError(null);
                      }}
                      className={fieldInputClass(!!phoneError)}
                    />
                    <FieldMessage error={phoneError} hint="11 digits, e.g. 017XXXXXXXX" />
                  </div>
                </div>

                <div>
                  <FieldLabel
                    htmlFor="co-email"
                    optional="Optional, for your invoice"
                    count={`${email.length}/${EMAIL_MAX_LENGTH}`}
                  >
                    Email
                  </FieldLabel>
                  <input
                    id="co-email"
                    type="email"
                    autoComplete="email"
                    maxLength={EMAIL_MAX_LENGTH}
                    placeholder={t.account.emailPlaceholder}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    className={fieldInputClass(!!emailError)}
                  />
                  <FieldMessage error={emailError} />
                </div>

                <div>
                  <FieldLabel htmlFor="co-address" required count={`${address.length}/250`}>
                    {withoutRequiredMark(t.checkout.address)}
                  </FieldLabel>
                  <textarea
                    id="co-address"
                    required
                    rows={3}
                    autoComplete="street-address"
                    maxLength={250}
                    placeholder={t.checkout.addressPlaceholder}
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      if (addressError) setAddressError(null);
                    }}
                    className={fieldInputClass(!!addressError, 'resize-none')}
                  />
                  <FieldMessage error={addressError} />
                </div>

                <div>
                  <FieldLabel>{t.checkout.deliveryZone}</FieldLabel>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label={t.checkout.deliveryZone}>
                    <ChoiceCard
                      selected={deliveryZone === 'inside_dhaka'}
                      onSelect={() => setDeliveryZone('inside_dhaka')}
                      title={withoutPrice(t.checkout.insideDhaka)}
                      aside={zonePrice(formatBDT(delivery.zones.inside_dhaka.fee))}
                    />
                    <ChoiceCard
                      selected={deliveryZone === 'outside_dhaka'}
                      onSelect={() => setDeliveryZone('outside_dhaka')}
                      title={withoutPrice(t.checkout.outsideDhaka)}
                      aside={zonePrice(formatBDT(delivery.zones.outside_dhaka.fee))}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="co-notes" count={`${notes.length}/200`}>
                    {t.checkout.notes}
                  </FieldLabel>
                  <input
                    id="co-notes"
                    type="text"
                    maxLength={200}
                    placeholder={t.checkout.notesPlaceholder}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={fieldInputClass()}
                  />
                </div>
              </div>
            </section>

            {/* Step 2: payment */}
            <section className="rounded-xl border border-line bg-white p-5 shadow-sm sm:p-7">
              <StepHeading step={2} title={t.checkout.selectPayment} />

              <div role="radiogroup" aria-label={t.checkout.selectPayment} className="mt-5 space-y-3">
                {/* bKash */}
                <div className={paymentCard(paymentMethod === 'bkash')}>
                  <label className="flex cursor-pointer items-start gap-3 p-4">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'bkash'}
                      onChange={() => setPaymentMethod('bkash')}
                      className="mt-1 h-4 w-4 accent-brand"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{t.checkout.bkashTitle}</span>
                        {delivery.codFee > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Save {formatBDT(delivery.codFee)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-muted">{t.checkout.bkashDesc}</div>
                    </div>
                    <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-pink-600" />
                  </label>

                  {paymentMethod === 'bkash' && (
                    <div className="space-y-4 border-t border-line px-4 pb-4 pt-4">
                      <div className="flex items-center justify-between gap-3 rounded-md bg-pink-50 p-3.5 ring-1 ring-inset ring-pink-200">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-pink-800">{t.checkout.bkashNumber}</div>
                          <div className="mt-0.5 font-mono text-lg font-bold text-pink-700">{storeBkashNumber}</div>
                          <div className="text-xs text-ink-muted">
                            Send <strong className="text-ink">{formatBDT(total)}</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyBkash}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-pink-300 bg-white px-3 py-2 text-xs font-semibold text-pink-700 transition hover:bg-pink-100"
                        >
                          {copiedBkash ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{t.checkout.copied}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t.checkout.copy}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <FieldLabel htmlFor="co-trx" required count={`${trxId.length}/15`}>
                            {withoutRequiredMark(t.checkout.trxId)}
                          </FieldLabel>
                          <input
                            id="co-trx"
                            type="text"
                            autoComplete="off"
                            autoCapitalize="characters"
                            required={paymentMethod === 'bkash'}
                            maxLength={15}
                            placeholder={t.checkout.trxIdPlaceholder}
                            value={trxId}
                            onChange={(e) => {
                              setTrxId(sanitizeTrxId(e.target.value));
                              if (trxIdError) setTrxIdError(null);
                            }}
                            className={fieldInputClass(!!trxIdError, 'font-mono uppercase placeholder:font-sans placeholder:normal-case')}
                          />
                          <FieldMessage error={trxIdError} />
                        </div>

                        <div>
                          <FieldLabel htmlFor="co-sender" count={`${bkashSenderNumber.length}/11`}>
                            {t.checkout.senderPhone}
                          </FieldLabel>
                          <input
                            id="co-sender"
                            type="tel"
                            inputMode="tel"
                            maxLength={14}
                            placeholder={t.checkout.senderPhonePlaceholder}
                            value={bkashSenderNumber}
                            onChange={(e) => {
                              setBkashSenderNumber(sanitizePhoneInput(e.target.value));
                              if (senderPhoneError) setSenderPhoneError(null);
                            }}
                            className={fieldInputClass(!!senderPhoneError)}
                          />
                          <FieldMessage error={senderPhoneError} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card (hidden until a gateway is connected) */}
                {SHOW_CARD_PAYMENT && (
                  <label className={`flex cursor-pointer items-start gap-3 p-4 ${paymentCard(paymentMethod === 'card')}`}>
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'card'}
                      onChange={() => setPaymentMethod('card')}
                      className="mt-1 h-4 w-4 accent-brand"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ink">{t.checkout.cardTitle}</div>
                      <div className="mt-0.5 text-xs text-ink-muted">{t.checkout.cardDesc}</div>
                    </div>
                    <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-accent-strong" />
                  </label>
                )}

                {/* Cash on delivery */}
                <label className={`flex cursor-pointer items-start gap-3 p-4 ${paymentCard(paymentMethod === 'cod')}`}>
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{t.checkout.codTitle}</span>
                      {delivery.codFee > 0 && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          +{formatBDT(delivery.codFee)} fee
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">{t.checkout.codDesc}</div>
                  </div>
                  <Truck className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" />
                </label>
              </div>
            </section>
          </div>

          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28">{renderOrderSummary(false)}</div>
          </div>
        </form>
      )}
    </div>
  );
}

function StepHeading({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-canvas">
        {step}
      </span>
      <h2 className="font-serif-display text-xl font-medium text-ink">{title.replace(/^\d+\.\s*/, '')}</h2>
    </div>
  );
}
