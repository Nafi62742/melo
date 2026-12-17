'use client';

/**
 * Customer account portal and order tracker for `/account`.
 * Syncs orders from Supabase via `orderService` (cached in localStorage), supports guest order
 * lookup by order number or phone, and lets customers submit or update bKash TrxIDs until verified.
 */

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { useSearchParams, useRouter } from 'next/navigation';
import { customerService, CUSTOMER_AUTH_CHANGED_EVENT } from '@/core/services/customer.service';
import { ADMIN_AUTH_CHANGED_EVENT } from '@/core/services/admin.service';
import { orderService } from '@/core/services/order.service';
import { CustomerProfile } from '@/core/models/customer.model';
import { Order } from '@/core/models/order.model';
import { formatBDT } from '@/core/utils/currency.util';
import { useI18n } from '@/core/i18n/i18n.context';
import { fillNodes } from '@/core/i18n/fill-nodes';
import { fill } from '@/core/i18n/fill';
import { fieldInputClass } from '@/shared/form-field/form-field.component';
import { AuthMode, CustomerAuthForm } from '@/shared/customer-auth-form/customer-auth-form.component';
import {
  BadgeCheck,
  Check,
  Package,
  CheckCircle2,
  Clock,
  Truck,
  LogOut,
  ArrowLeft,
  Search,
  ExternalLink,
  MapPin,
  Phone,
  AlertCircle,
  XCircle,
} from 'lucide-react';

const emptySubscribe = () => () => {};

/** Hydration-safe wrapper for `/account`; waits for client mount before reading localStorage auth state. */
export function AccountFeature() {
  const { t } = useI18n();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  if (!isMounted) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center min-h-[40vh]">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
        <span className="text-sm text-ink-muted">{t.account.loading}</span>
      </div>
    );
  }

  return <AccountContent />;
}

function AccountContent() {
  const router = useRouter();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams?.get('redirect');
  const initialQuery = searchParams?.get('orderNumber') || '';

  const [customer, setCustomer] = useState<CustomerProfile | null>(() =>
    customerService.getCurrentCustomer()
  );
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // Sync customer auth when changed in other tabs or components
  useEffect(() => {
    const handleAuthChange = () => {
      setCustomer(customerService.getCurrentCustomer());
    };
    window.addEventListener(CUSTOMER_AUTH_CHANGED_EVENT, handleAuthChange);
    window.addEventListener(ADMIN_AUTH_CHANGED_EVENT, handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      window.removeEventListener(CUSTOMER_AUTH_CHANGED_EVENT, handleAuthChange);
      window.removeEventListener(ADMIN_AUTH_CHANGED_EVENT, handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, []);

  // Customer Orders & TrxID State
  const [orders, setOrders] = useState<Order[]>([]);
  const [editingOrderTrx, setEditingOrderTrx] = useState<Record<string, string>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Quick Order Lookup State (Search by Order # or Mobile Phone)
  const [lookupOrderNo, setLookupOrderNo] = useState(initialQuery);
  const [lookupResults, setLookupResults] = useState<Order[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // The signed-in customer's own orders come from the server; a link with ?orderNumber= tracks one order.
  const customerPhone = customer?.phone;
  useEffect(() => {
    if (!customerPhone) {
      if (initialQuery) {
        void orderService.trackOnServer(initialQuery).then((found) => {
          if (found && found.length > 0) setLookupResults(found);
        });
      }
      return;
    }
    void orderService.fetchMyOrders(customerPhone).then(setOrders);
    // Order count and money spent are kept by the server.
    void customerService.refreshCurrentCustomer().then((fresh) => {
      if (fresh && fresh.phone === customerPhone) setCustomer(fresh);
    });
  }, [customerPhone, initialQuery]);

  const handleAuthenticated = (signedIn: CustomerProfile, mode: AuthMode) => {
    setCustomer(signedIn);
    setToastMessage(
      fill(mode === 'login' ? t.account.welcomeBack : t.account.welcomeNew, { name: signedIn.fullName })
    );
    if (redirectUrl) router.push(redirectUrl);
    // Show the welcome message and profile, not the middle of the page where the form ended.
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    customerService.logout();
    setCustomer(null);
    setOrders([]);
    setToastMessage(t.account.signedOut);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveOrderTrx = async (order: Order) => {
    const val = editingOrderTrx[order.id]?.trim().toUpperCase();
    if (!val) return;
    const result = await orderService.addOrderTrxId(order.orderNumber, val);
    if (result === 'ok') {
      if (customer?.phone) await customerService.addTrxIdToCustomer(customer.phone, val);
      const update = (list: Order[]) => list.map((o) => (o.id === order.id ? { ...o, trxId: val } : o));
      setOrders(update);
      setLookupResults(update);
      setEditingOrderTrx({ ...editingOrderTrx, [order.id]: '' });
    }
    setToastMessage(
      result === 'ok' ? t.account.trxSaved.replace('{trx}', val) : result === 'not_allowed' ? t.account.trxNotAllowed : t.account.trackUnavailable
    );
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleQuickLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResults([]);
    const q = lookupOrderNo.trim();
    if (!q) return;

    const found = await orderService.trackOnServer(q);
    if (found && found.length > 0) {
      setLookupResults(found);
    } else {
      setLookupError(found ? t.account.trackNotFound : t.account.trackUnavailable);
    }
  };

  const initials =
    customer?.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'M';
  const activeCount = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;

  const lookupForm = (
    <form onSubmit={(e) => void handleQuickLookup(e)} className="flex flex-wrap gap-2">
      <div className="relative min-w-[13rem] flex-1">
        <label htmlFor="order-lookup" className="sr-only">
          {t.account.trackSearchPlaceholder}
        </label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        <input
          id="order-lookup"
          type="text"
          placeholder={t.account.trackSearchPlaceholder}
          value={lookupOrderNo}
          onChange={(e) => setLookupOrderNo(e.target.value)}
          className={fieldInputClass(false, 'pl-9 font-mono uppercase placeholder:font-sans placeholder:normal-case')}
        />
      </div>
      <button type="submit" className="boutique-btn-primary shrink-0 cursor-pointer px-4 py-2.5 sm:px-5">
        {t.account.trackButton}
      </button>
    </form>
  );

  const lookupFeedback = (
    <>
      {lookupError && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{lookupError}</span>
        </div>
      )}
      {lookupResults.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm font-medium text-ink">
            {lookupResults.length === 1
              ? t.account.foundOne
              : fill(t.account.foundMany, { count: lookupResults.length })}
          </p>
          {lookupResults.map((order) => (
            <OrderTrackingDisplayCard
              key={order.id}
              order={order}
              editingTrx={editingOrderTrx[order.id] || ''}
              onChangeTrx={(val) => setEditingOrderTrx({ ...editingOrderTrx, [order.id]: val })}
              onSaveTrx={() => void handleSaveOrderTrx(order)}
            />
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-14 lg:px-8">
      <Link
        href="/shop"
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{t.checkout.continueShopping}</span>
      </Link>

      {toastMessage && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-lg border border-accent-soft bg-white px-4 py-3 text-sm font-medium text-ink shadow-sm"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-strong" />
          <span>{toastMessage}</span>
        </div>
      )}

      {redirectUrl && customer && (
        <div className="mb-5 flex flex-col gap-3 rounded-lg border border-accent-soft bg-accent-soft/30 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-strong" />
            <span className="font-medium text-ink">
              {fillNodes(t.account.signedInReady, { name: <strong>{customer.fullName}</strong> })}
            </span>
          </div>
          <Link href={redirectUrl} className="boutique-btn-primary inline-flex shrink-0 items-center justify-center px-4 py-2.5">
            {t.account.returnToCheckout}
          </Link>
        </div>
      )}

      {!customer ? (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Sign in / create account */}
          <section className="rounded-xl border border-line bg-white p-5 shadow-sm sm:p-8 lg:col-span-7">
            <p className="eyebrow">{t.account.portalTitle}</p>
            <h1 className="mt-2 font-serif-display text-2xl font-medium text-ink sm:text-3xl">
              {authMode === 'login' ? t.account.signInTitle : t.account.registerTitle}
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">{t.account.portalSubtitle}</p>

            <div className="mt-6">
              <CustomerAuthForm
                idPrefix="account"
                mode={authMode}
                onModeChange={setAuthMode}
                onAuthenticated={handleAuthenticated}
              />
            </div>
          </section>

          {/* Order tracking without signing in */}
          <section className="space-y-5 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-7 lg:col-span-5">
            <div>
              <p className="eyebrow">{t.account.trackQuickTitle}</p>
              <h2 className="mt-2 font-serif-display text-2xl font-medium text-ink">{t.account.trackButton}</h2>
              <p className="mt-1.5 text-sm text-ink-muted">{t.account.trackQuickSubtitle}</p>
            </div>
            {lookupForm}
            {lookupFeedback}
          </section>
        </div>
      ) : (
        /* Signed-in customer */
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Desktop: profile and order lookup on the left, orders on the right.
              Phones: profile, then orders, then lookup. */}
          <aside className="lg:col-span-4">
            {/* Profile */}
            <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
              <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7 lg:flex-col lg:items-stretch lg:p-6">
                <div className="flex min-w-0 items-start gap-4">
                  <div
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft font-serif-display text-xl font-semibold text-accent-deep"
                  >
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="eyebrow">{t.account.myAccount}</p>
                    <h1 className="mt-1 font-serif-display text-2xl font-medium leading-tight text-ink sm:text-3xl">
                      {customer.fullName}
                    </h1>
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {t.account.verifiedMember}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="boutique-btn-outline inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 self-stretch px-4 py-2.5 sm:self-start lg:self-stretch"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t.account.signOut}</span>
                </button>
              </div>

              <dl className="grid gap-3 border-t border-line px-5 py-4 text-sm sm:grid-cols-2 sm:px-7 lg:grid-cols-1 lg:px-6">
                <div className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
                  <div>
                    <dt className="text-xs text-ink-subtle">{t.account.mobile}</dt>
                    <dd className="font-medium text-ink">{customer.phone}</dd>
                  </div>
                </div>
                {customer.defaultAddress && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
                    <div className="min-w-0">
                      <dt className="text-xs text-ink-subtle">{t.account.defaultAddressShort}</dt>
                      <dd className="font-medium text-ink">{customer.defaultAddress}</dd>
                    </div>
                  </div>
                )}
              </dl>

              <div className="grid grid-cols-3 divide-x divide-line border-t border-line bg-muted/40">
                {[
                  { label: t.account.statOrders, value: orders.length },
                  { label: t.account.statInProgress, value: activeCount },
                  { label: t.account.statDelivered, value: deliveredCount },
                ].map((stat) => (
                  <div key={stat.label} className="px-3 py-3.5 text-center sm:py-4">
                    <div className="font-serif-display text-2xl font-semibold text-ink">{stat.value}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">{stat.label}</div>
                  </div>
                ))}
              </div>
            </section>
          </aside>

          {/* Orders */}
          <section className="space-y-4 lg:col-span-8 lg:row-span-2">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-serif-display text-2xl font-medium text-ink sm:text-3xl">{t.account.myOrders}</h2>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-semibold text-ink-muted">
                  {orders.length}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink-muted">{fill(t.account.ordersPlacedWith, { phone: customer.phone })}</p>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-white px-6 py-12 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft/50">
                  <Package className="h-6 w-6 text-accent-strong" />
                </div>
                <h3 className="font-serif-display text-xl font-medium text-ink">{t.account.noOrdersTitle}</h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
                  {fillNodes(t.account.noOrdersDesc, { phone: <strong className="text-ink">{customer.phone}</strong> })}
                </p>
                <Link href="/shop" className="boutique-btn-primary mt-6 inline-flex px-6 py-3">
                  {t.account.exploreCollection}
                </Link>
              </div>
            ) : (
              orders.map((order) => (
                <OrderTrackingDisplayCard
                  key={order.id}
                  order={order}
                  editingTrx={editingOrderTrx[order.id] || ''}
                  onChangeTrx={(val) => setEditingOrderTrx({ ...editingOrderTrx, [order.id]: val })}
                  onSaveTrx={() => void handleSaveOrderTrx(order)}
                />
              ))
            )}
          </section>

          {/* Quick order lookup */}
          <section className="space-y-4 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-6 lg:col-span-4">
            <div>
              <h2 className="font-serif-display text-xl font-medium text-ink">{t.account.trackQuickTitle}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t.account.trackQuickSubtitle}</p>
            </div>
            <div>{lookupForm}</div>
            {lookupFeedback}
          </section>
        </div>
      )}
    </div>
  );
}

const STATUS_STYLES: Record<Order['status'], { pill: string; ring: string; icon: React.ReactNode }> = {
  pending: {
    pill: 'bg-amber-50 text-amber-800 ring-amber-200',
    ring: 'ring-amber-400/40',
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  confirmed: {
    pill: 'bg-sky-50 text-sky-800 ring-sky-200',
    ring: 'ring-sky-400/40',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  dispatched: {
    pill: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    ring: 'ring-indigo-400/40',
    icon: <Truck className="h-3.5 w-3.5" />,
  },
  delivered: {
    pill: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    ring: 'ring-emerald-400/40',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  cancelled: {
    pill: 'bg-rose-50 text-rose-800 ring-rose-200',
    ring: 'ring-rose-400/40',
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

/**
 * Order card with a progress tracker, courier link and bKash TrxID form.
 * Used for the signed-in order list and for order lookups.
 */
function OrderTrackingDisplayCard({
  order,
  editingTrx,
  onChangeTrx,
  onSaveTrx,
}: {
  order: Order;
  editingTrx: string;
  onChangeTrx: (val: string) => void;
  onSaveTrx: () => void;
}) {
  const { t, language } = useI18n();
  const steps = [
    { key: 'pending', label: t.account.statusPending },
    { key: 'confirmed', label: t.account.statusConfirmed },
    { key: 'dispatched', label: t.account.statusDispatched },
    { key: 'delivered', label: t.account.statusDelivered },
  ];
  const statusLabel: Record<Order['status'], string> = {
    pending: t.account.statusPending,
    confirmed: t.account.statusConfirmed,
    dispatched: t.account.statusDispatched,
    delivered: t.account.statusDelivered,
    cancelled: t.account.statusCancelled,
  };

  const currentStep = steps.findIndex((s) => s.key === order.status);
  const style = STATUS_STYLES[order.status] ?? STATUS_STYLES.pending;
  const trxInputId = `trx-${order.id}`;
  // A TrxID can be added or corrected until the payment is verified; not on cancelled orders.
  // Same rule as the server (/api/orders/payment): unpaid bKash orders only.
  const canEditTrx = order.paymentMethod === 'bkash' && order.status !== 'cancelled' && order.paymentStatus !== 'verified';

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-ink sm:text-base">{order.orderNumber}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
              {order.paymentMethod === 'cod'
                ? t.account.methodCod
                : order.paymentMethod === 'bkash'
                ? t.account.methodBkash
                : t.account.methodCard}
            </span>
            {order.customer.orderSource && order.customer.orderSource !== 'website' && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
                {order.customer.orderSource}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-ink-muted" suppressHydrationWarning>
            {t.account.placed}{' '}
            {new Date(order.createdAt).toLocaleDateString(language === 'bn' ? 'bn-BD' : [], {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${style.pill}`}
        >
          {style.icon}
          <span>{statusLabel[order.status] ?? t.account.statusPending}</span>
        </span>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        {/* Progress */}
        {order.status !== 'cancelled' ? (
          <ol className="grid grid-cols-4" aria-label={t.account.orderProgress}>
            {steps.map((st, idx) => {
              const isPassed = idx <= currentStep;
              const isCurrent = idx === currentStep;
              return (
                <li key={st.key} className="relative flex flex-col items-center text-center">
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 ${
                        isPassed ? 'bg-brand' : 'bg-line'
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${
                      isPassed ? 'border-brand bg-brand text-canvas' : 'border-line-strong bg-white text-ink-subtle'
                    } ${isCurrent ? `ring-4 ${style.ring}` : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                  >
                    {isPassed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </span>
                  <span
                    className={`mt-2 px-0.5 text-[11px] leading-tight sm:text-xs ${
                      isPassed ? 'font-semibold text-ink' : 'text-ink-subtle'
                    }`}
                  >
                    {st.label}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t.account.cancelledNote}</span>
          </div>
        )}

        {/* Courier */}
        {(order.trackingNumber || order.courierName) && (
          <div className="flex flex-col gap-3 rounded-lg border border-accent-soft bg-accent-soft/25 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-accent-strong">
                <Truck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-ink">
                  {fillNodes(t.account.shippedWith, {
                    courier: <span className="text-accent-deep">{order.courierName || t.account.courierFallback}</span>,
                  })}
                </div>
                <div className="mt-0.5 break-all font-mono text-xs text-ink-muted">
                  {fill(t.account.consignment, { number: order.trackingNumber || t.account.consignmentPending })}
                </div>
                {order.estimatedDelivery && (
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {t.account.estimatedDelivery} <strong className="text-ink">{order.estimatedDelivery}</strong>
                  </div>
                )}
              </div>
            </div>
            {order.courierTrackingUrl && (
              <a
                href={order.courierTrackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="boutique-btn-outline inline-flex shrink-0 items-center justify-center gap-1.5 px-4 py-2"
              >
                <span>{t.account.trackParcel}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Items */}
        <ul className="divide-y divide-line rounded-lg border border-line">
          {order.items.map((item, idx) => (
            <li key={`${item.product.id}-${idx}`} className="flex items-center gap-3 p-3">
              <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                <SafeImage src={item.product.imageUrl} alt={item.product.name} fill sizes="48px" className="object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-1 text-sm font-medium text-ink first-letter:uppercase">{item.product.name}</div>
                <div className="text-xs text-ink-muted">
                  {item.quantity} × {formatBDT(item.product.priceBDT)}
                </div>
              </div>
              <div className="shrink-0 text-sm font-semibold text-ink">
                {formatBDT(item.product.priceBDT * item.quantity)}
              </div>
            </li>
          ))}
          <li className="flex items-center justify-between bg-muted/40 px-3 py-2.5">
            <span className="text-sm text-ink-muted">{t.checkout.totalAmount}</span>
            <span className="font-serif-display text-lg font-semibold text-ink">{formatBDT(order.total)}</span>
          </li>
        </ul>

        {/* Delivery */}
        <div className="flex items-start gap-2.5 text-sm text-ink-muted">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
          <div className="min-w-0">
            <span className="font-medium text-ink">{order.customer.fullName}</span>
            <span className="mx-1.5 text-line-strong">·</span>
            <span>{order.customer.phone}</span>
            <div>
              {order.customer.address}{' '}
              <span className="text-ink-subtle">
                ({order.customer.deliveryZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment */}
      <footer className="flex flex-col gap-3 border-t border-line bg-muted/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
              order.paymentStatus === 'verified'
                ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                : order.paymentStatus === 'failed'
                ? 'bg-rose-50 text-rose-800 ring-rose-200'
                : 'bg-amber-50 text-amber-800 ring-amber-200'
            }`}
          >
            {order.paymentStatus === 'verified' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
            <span>
              {order.paymentStatus === 'verified'
                ? t.account.paymentVerified
                : order.paymentMethod === 'cod'
                ? t.account.payOnDelivery
                : t.account.waitingBkash}
            </span>
          </span>
          {order.trxId && (
            <span
              className="max-w-full break-all rounded-full bg-pink-50 px-2.5 py-1 font-mono text-xs font-semibold text-pink-800 ring-1 ring-inset ring-pink-200"
              title={order.trxId}
            >
              {fill(t.account.trxBadge, { trx: order.trxId })}
            </span>
          )}
        </div>

        {canEditTrx && (
          <div className="flex gap-2 sm:w-auto">
            <label htmlFor={trxInputId} className="sr-only">
              {t.account.bkashTrxLabel}
            </label>
            <input
              id={trxInputId}
              type="text"
              maxLength={15}
              placeholder={order.trxId ? t.account.updateTrx : t.account.addTrx}
              value={editingTrx}
              onChange={(e) => onChangeTrx(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 15))}
              className={fieldInputClass(false, 'min-w-0 flex-1 py-2 font-mono uppercase placeholder:font-sans placeholder:normal-case sm:w-48 sm:flex-none')}
            />
            <button
              type="button"
              onClick={onSaveTrx}
              disabled={!editingTrx.trim()}
              className="boutique-btn-outline shrink-0 cursor-pointer px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.common.save}
            </button>
          </div>
        )}
      </footer>
    </article>
  );
}
