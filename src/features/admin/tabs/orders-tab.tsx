'use client';

/**
 * Orders & bKash admin tab: status filter tabs, search, bKash collection number form,
 * manual payment/fulfillment status dropdowns, and an inline courier/tracking assignment modal.
 */

import React, { useState, useMemo } from 'react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Order, OrderStatus, OrderTrackingUpdate, PaymentStatus } from '@/core/models/order.model';
import { useDeliverySettings } from '@/core/services/delivery-settings.service';
import { AdminDispatchModal } from '../modals/dispatch-modal';
import { CustomerProfile } from '@/core/models/customer.model';
import { formatBDT } from '@/core/utils/currency.util';
import { OrderDetailsDrawer } from '../modals/order-details-drawer';
import {
  CopyButton,
  formatOrderDate,
  paymentMethodBadge,
  sourceBadge,
  zoneBadge,
} from '../components/order-bits';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';

/** Items shown per table row before collapsing the rest into "+N more". */
const MAX_ROW_ITEMS = 2;
import {
  RefreshCw,
  Truck,
  Search,
  ExternalLink,
  Phone,
  Smartphone,
  ShoppingBag,
  PanelRightOpen,
  StickyNote,
} from 'lucide-react';

interface AdminOrdersTabProps {
  orders: Order[];
  customers?: CustomerProfile[];
  bkashNumber?: string;
  onChangeBkashNumber?: (value: string) => void;
  onSaveBkashNumber?: (e: React.FormEvent) => void;
  /** @deprecated Manual orders are created from the admin top bar. */
  onOpenManualOrderModal?: () => void;
  onRefreshOrders: () => void;
  onPaymentStatusChange: (orderId: string, paymentStatus: PaymentStatus) => void;
  onOrderStatusChange: (orderId: string, status: OrderStatus) => void;
  onUpdateOrderTracking?: (orderId: string, tracking: OrderTrackingUpdate) => void;
  onZoomImage?: (image: { src: string; title: string; subtitle?: string }) => void;
}

type OrderSubTab =
  | 'all'
  | 'pending'
  | 'bkash_pending'
  | 'confirmed'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

/** Filterable orders fulfillment table with bKash verification and courier tracking controls. */
export function AdminOrdersTab({
  orders,
  bkashNumber = '',
  onChangeBkashNumber,
  onSaveBkashNumber,
  onRefreshOrders,
  onPaymentStatusChange,
  onOrderStatusChange,
  onUpdateOrderTracking,
  onZoomImage,
}: AdminOrdersTabProps) {
  const { t } = useI18n();
  const to = t.admin.orders;
  const tc = t.admin.common;
  const [activeOrderTab, setActiveOrderTab] = useState<OrderSubTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const deliverySettings = useDeliverySettings();
  const [trackingModalOrder, setTrackingModalOrder] = useState<Order | null>(null);
  const [detailsOrderId, setDetailsOrderId] = useState<string | null>(null);
  // Look the order up live so the drawer shows the latest data after a refresh.
  const detailsOrder = detailsOrderId ? orders.find((o) => o.id === detailsOrderId) ?? null : null;

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );
  const bkashPendingCount = useMemo(
    () => orders.filter((o) => o.paymentMethod === 'bkash' && o.paymentStatus === 'pending').length,
    [orders]
  );
  const confirmedCount = useMemo(
    () => orders.filter((o) => o.status === 'confirmed').length,
    [orders]
  );
  const dispatchedCount = useMemo(
    () => orders.filter((o) => o.status === 'dispatched').length,
    [orders]
  );
  const deliveredCount = useMemo(
    () => orders.filter((o) => o.status === 'delivered').length,
    [orders]
  );
  const cancelledCount = useMemo(
    () => orders.filter((o) => o.status === 'cancelled').length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      let matchesTab = true;
      if (activeOrderTab === 'pending') {
        matchesTab = o.status === 'pending';
      } else if (activeOrderTab === 'bkash_pending') {
        matchesTab = o.paymentMethod === 'bkash' && o.paymentStatus === 'pending';
      } else if (activeOrderTab === 'confirmed') {
        matchesTab = o.status === 'confirmed';
      } else if (activeOrderTab === 'dispatched') {
        matchesTab = o.status === 'dispatched';
      } else if (activeOrderTab === 'delivered') {
        matchesTab = o.status === 'delivered';
      } else if (activeOrderTab === 'cancelled') {
        matchesTab = o.status === 'cancelled';
      }

      const q = searchQuery.trim().toLowerCase();
      if (!q) return matchesTab;

      const matchesQuery =
        o.orderNumber.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        o.customer.fullName.toLowerCase().includes(q) ||
        o.customer.phone.includes(q) ||
        (o.customerPhone && o.customerPhone.includes(q)) ||
        (o.trxId && o.trxId.toLowerCase().includes(q)) ||
        (o.trackingNumber && o.trackingNumber.toLowerCase().includes(q));

      return matchesTab && matchesQuery;
    });
  }, [orders, activeOrderTab, searchQuery]);

  const openTrackingModal = (o: Order) => setTrackingModalOrder(o);

  const orderTabs: Array<{
    key: OrderSubTab;
    label: string;
    count: number;
    showRedDot?: boolean;
  }> = [
    {
      key: 'all',
      label: to.tabAll,
      count: orders.length,
      showRedDot: false,
    },
    {
      key: 'pending',
      label: tc.statusPending,
      count: pendingCount,
      showRedDot: pendingCount > 0,
    },
    {
      key: 'bkash_pending',
      label: to.tabBkash,
      count: bkashPendingCount,
      showRedDot: bkashPendingCount > 0,
    },
    {
      key: 'confirmed',
      label: tc.statusConfirmed,
      count: confirmedCount,
      showRedDot: false,
    },
    {
      key: 'dispatched',
      label: tc.statusDispatched,
      count: dispatchedCount,
      showRedDot: false,
    },
    {
      key: 'delivered',
      label: tc.statusDelivered,
      count: deliveredCount,
      showRedDot: false,
    },
    {
      key: 'cancelled',
      label: tc.statusCancelled,
      count: cancelledCount,
      showRedDot: false,
    },
  ];

  return (
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        {/* Toolbar: bKash collection number + refresh */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:shrink-0">
          {onSaveBkashNumber && onChangeBkashNumber ? (
            <form onSubmit={onSaveBkashNumber} className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="admin-bkash-number"
                className="flex items-center gap-2 text-sm font-medium text-slate-700"
                title={to.bkashNumberHint}
              >
                <Smartphone className="h-4 w-4 text-pink-600" />
                {to.bkashNumber}
              </label>
              <input
                id="admin-bkash-number"
                type="text"
                value={bkashNumber}
                onChange={(e) => onChangeBkashNumber(e.target.value)}
                placeholder="01700-000000"
                className="w-36 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 shadow-2xs focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-slate-800 cursor-pointer"
              >
                {tc.save}
              </button>
            </form>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onRefreshOrders}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer sm:self-auto"
            title={to.refreshHint}
          >
            <RefreshCw className="h-4 w-4 text-slate-500" />
            {t.admin.ordersTab.refresh}
          </button>
        </div>

            {/* Status Filter Tabs Bar & Search */}
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 lg:shrink-0 2xl:flex-row 2xl:items-center 2xl:justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {orderTabs.map((tab) => {
                  const isActive = activeOrderTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveOrderTab(tab.key)}
                      className={`relative inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isActive
                            ? 'bg-white/15 text-white'
                            : tab.showRedDot
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-2xs focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/10 sm:max-w-sm 2xl:w-72 2xl:shrink-0">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={to.search}
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Orders Fulfillment Table */}
            {filteredOrders.length === 0 ? (
              <div className="py-14 text-center text-slate-500">
                <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-bold text-slate-800">{to.empty}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {t.admin.ordersTab.noOrdersSub}
                </div>
              </div>
            ) : (
              // On large screens only this area scrolls (down and sideways); the status column stays frozen
              <div className="w-full overflow-x-auto lg:min-h-0 lg:flex-1 lg:overflow-auto">
                <table
                  className="w-full text-left text-xs text-slate-800"
                  style={{ tableLayout: 'fixed', minWidth: '1080px' }}
                >
                  <colgroup>
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '18%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '14%' }} />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colRef}</th>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colCustomer}</th>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colItems}</th>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colTotal}</th>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colPayment}</th>
                      <th className="py-3 px-3.5">{t.admin.ordersTab.colCourier}</th>
                      <th className="sticky right-0 z-20 bg-slate-50 py-3 px-3.5 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]">{t.admin.ordersTab.colStatus}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredOrders.map((o) => {
                      const phone = o.customer.phone || o.customerPhone;
                      const senderNumber = o.bkashSenderNumber;
                      const shownItems = o.items.slice(0, MAX_ROW_ITEMS);
                      const hiddenItems = o.items.length - shownItems.length;
                      return (
                        <tr
                          key={o.id}
                          className="group align-top hover:bg-slate-50/80 transition-colors"
                        >
                          {/* 1. Order Ref & Date — the ref opens the full details drawer */}
                          <td className="py-3 px-3.5">
                            <div className="flex flex-col items-start gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailsOrderId(o.id)}
                                title={to.viewDetails}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900 transition hover:border-slate-400 hover:bg-white cursor-pointer"
                              >
                                <span className="truncate">{o.orderNumber}</span>
                                <PanelRightOpen className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                              </button>
                              {sourceBadge(o, t)}
                              <span className="text-[11px] font-medium text-slate-500">
                                {formatOrderDate(o.createdAt)}
                              </span>
                            </div>
                          </td>

                          {/* 2. Customer Details — long text is clamped; full text lives in the drawer */}
                          <td className="py-3 px-3.5">
                            <div className="min-w-0 space-y-1.5">
                              <div
                                className="truncate text-sm font-bold text-slate-900"
                                title={o.customer.fullName}
                              >
                                {o.customer.fullName || tc.guestCustomer}
                              </div>
                              {phone && (
                                <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-800">
                                  <Phone className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{phone}</span>
                                </div>
                              )}
                              {o.customer.address && (
                                <p
                                  className="line-clamp-2 wrap-anywhere text-xs leading-relaxed text-slate-600"
                                  title={o.customer.address}
                                >
                                  {o.customer.address}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {zoneBadge(o, t)}
                              </div>
                              {o.customer.notes && (
                                <p
                                  className="line-clamp-2 wrap-anywhere rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-900"
                                  title={o.customer.notes}
                                >
                                  <StickyNote className="mr-1 inline h-3 w-3 -translate-y-px" />
                                  {o.customer.notes}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* 3. Items — first few as compact rows, the rest counted */}
                          <td className="py-3 px-3.5">
                            <ul className="space-y-1.5">
                              {shownItems.map((it, idx) => (
                                <li
                                  key={`${o.id}-item-${idx}`}
                                  className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-1"
                                >
                                  {it.product.imageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onZoomImage?.({
                                          src: it.product.imageUrl!,
                                          title: it.product.name,
                                          subtitle: fill(to.qtyPrice, { qty: it.quantity, price: it.product.priceBDT }),
                                        })
                                      }
                                      aria-label={fill(to.zoom, { name: it.product.name })}
                                      className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white cursor-zoom-in"
                                    >
                                      <SafeImage
                                        src={it.product.imageUrl}
                                        alt={it.product.name}
                                        fill
                                        unoptimized
                                        className="object-cover"
                                      />
                                    </button>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className="truncate text-xs font-semibold text-slate-900"
                                      title={it.product.name}
                                    >
                                      {it.product.name}
                                    </div>
                                    <div className="font-mono text-[11px] text-slate-600">
                                      {it.quantity} × ৳{it.product.priceBDT}
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                            {hiddenItems > 0 && (
                              <div className="mt-1.5 pl-1 text-[11px] font-medium text-slate-500">
                                {fill(to.moreItems, { n: hiddenItems })}
                              </div>
                            )}
                          </td>

                          {/* 4. Total & Delivery Fee */}
                          <td className="py-3 px-3.5">
                            <div className="font-mono text-sm font-extrabold text-slate-900">
                              {formatBDT(o.total)}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-500">
                              {fill(to.fee, { amount: formatBDT(o.deliveryFee) })}
                            </div>
                          </td>

                          {/* 5. Payment & TrxID */}
                          <td className="py-3 px-3.5">
                            <div className="space-y-1.5">
                              {paymentMethodBadge(o)}
                              <select
                                value={o.paymentStatus}
                                onChange={(e) =>
                                  onPaymentStatusChange(o.id, e.target.value as PaymentStatus)
                                }
                                aria-label={fill(to.paymentStatusFor, { num: o.orderNumber })}
                                className={`w-full rounded-lg border px-2 py-1 text-xs font-bold transition cursor-pointer ${
                                  o.paymentStatus === 'verified'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                    : o.paymentStatus === 'failed'
                                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                                    : 'bg-amber-50 border-amber-300 text-amber-900'
                                }`}
                              >
                                <option value="pending" className="bg-white text-amber-900">{tc.payPending}</option>
                                <option value="verified" className="bg-white text-emerald-900">{tc.payVerified} ✓</option>
                                <option value="failed" className="bg-white text-rose-900">{tc.payFailed} ✗</option>
                              </select>
                              {senderNumber && (
                                <div
                                  className="flex items-center gap-1 text-[11px] text-slate-600"
                                  title={to.senderNumber}
                                >
                                  <Smartphone className="h-3 w-3 shrink-0 text-pink-600" />
                                  <span className="truncate font-mono">{senderNumber}</span>
                                </div>
                              )}
                              {o.trxId && (
                                <div className="flex min-w-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 py-0.5 pl-2 pr-1">
                                  <span className="shrink-0 text-[10px] font-semibold uppercase text-slate-500">{to.trx}</span>
                                  <span
                                    className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-slate-900"
                                    title={o.trxId}
                                  >
                                    {o.trxId}
                                  </span>
                                  <CopyButton value={o.trxId} label={tc.copyTrx} />
                                </div>
                              )}
                            </div>
                          </td>

                          {/* 6. Courier & Tracking */}
                          <td className="py-3 px-3.5">
                            {o.trackingNumber ? (
                              <div className="space-y-1">
                                <div className="truncate text-xs font-bold text-slate-900" title={o.courierName}>
                                  {o.courierName || tc.courier}
                                </div>
                                <div
                                  className="truncate rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-900"
                                  title={o.trackingNumber}
                                >
                                  {o.trackingNumber}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                                  {o.courierTrackingUrl && (
                                    <a
                                      href={o.courierTrackingUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      {to.track}
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openTrackingModal(o)}
                                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                                  >
                                    {tc.edit}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openTrackingModal(o)}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                {to.addCourier}
                              </button>
                            )}
                          </td>

                          {/* 7. Fulfillment Status (frozen on the right) */}
                          <td className="sticky right-0 bg-white py-3 px-3.5 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)] group-hover:bg-slate-50">
                            <select
                              value={o.status}
                              onChange={(e) =>
                                onOrderStatusChange(o.id, e.target.value as OrderStatus)
                              }
                              aria-label={fill(to.statusFor, { num: o.orderNumber })}
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                                o.status === 'delivered'
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                  : o.status === 'dispatched'
                                  ? 'bg-sky-50 border-sky-300 text-sky-900'
                                  : o.status === 'confirmed'
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                  : o.status === 'cancelled'
                                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                                  : 'bg-amber-50 border-amber-300 text-amber-900'
                              }`}
                            >
                              <option value="pending" className="bg-white text-amber-900">{tc.statusPending}</option>
                              <option value="confirmed" className="bg-white text-indigo-900">{tc.statusConfirmed}</option>
                              <option value="dispatched" className="bg-white text-sky-900">{tc.statusDispatched}</option>
                              <option value="delivered" className="bg-white text-emerald-900">{tc.statusDelivered}</option>
                              <option value="cancelled" className="bg-white text-rose-900">{tc.statusCancelled}</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
      </div>

      {detailsOrder && (
        <OrderDetailsDrawer order={detailsOrder} onClose={() => setDetailsOrderId(null)} />
      )}

      {trackingModalOrder && onUpdateOrderTracking && (
        <AdminDispatchModal
          key={trackingModalOrder.id}
          order={trackingModalOrder}
          settings={deliverySettings}
          onClose={() => setTrackingModalOrder(null)}
          onSave={onUpdateOrderTracking}
        />
      )}
    </div>
  );
}
