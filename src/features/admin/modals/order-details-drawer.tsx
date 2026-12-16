'use client';

/**
 * Read-only side drawer for one order on the admin Orders page. The table clamps long
 * addresses, notes and TrxIDs to keep rows tidy; this drawer shows every field in full.
 * Status changes and courier booking stay in the table row (one control per action).
 */

import React, { useEffect } from 'react';
import { FileText, X } from 'lucide-react';
import { Order } from '@/core/models/order.model';
import { formatBDT } from '@/core/utils/currency.util';
import {
  CopyButton,
  OrderBadge,
  formatOrderDate,
  paymentMethodBadge,
  sourceBadge,
  zoneBadge,
  orderStatusLabel,
  paymentStatusLabel,
} from '../components/order-bits';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';

interface OrderDetailsDrawerProps {
  order: Order;
  onClose: () => void;
}

const sectionTitle = 'mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';
const longText = 'whitespace-pre-line wrap-anywhere text-sm leading-relaxed text-slate-800';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-3 py-1.5 text-sm">
      <dt className="text-xs font-medium text-slate-500 pt-0.5">{label}</dt>
      <dd className="min-w-0 text-slate-900">{children}</dd>
    </div>
  );
}

const paymentTone = { verified: 'emerald', failed: 'rose', pending: 'amber' } as const;
const statusTone = {
  pending: 'amber',
  confirmed: 'indigo',
  dispatched: 'sky',
  delivered: 'emerald',
  cancelled: 'rose',
} as const;

export function OrderDetailsDrawer({ order: o, onClose }: OrderDetailsDrawerProps) {
  const { t } = useI18n();
  const td = t.admin.drawer;
  const tc = t.admin.common;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const phone = o.customer.phone || o.customerPhone;
  const sender = o.bkashSenderNumber;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="order-details-title">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <aside className="relative flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white text-slate-900 shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="min-w-0">
            <h3 id="order-details-title" className="flex items-center gap-2 font-mono text-sm font-bold text-slate-900">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="wrap-anywhere">{o.orderNumber}</span>
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {sourceBadge(o, t)}
              <OrderBadge tone={statusTone[o.status]}>{orderStatusLabel(o.status, t)}</OrderBadge>
              <span className="text-xs text-slate-500">{formatOrderDate(o.createdAt)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={td.close}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section>
            <h4 className={sectionTitle}>{td.customer}</h4>
            <dl className="divide-y divide-slate-100">
              <Field label={td.name}>
                <span className="wrap-anywhere font-semibold">{o.customer.fullName || tc.guestCustomer}</span>
              </Field>
              {phone && (
                <Field label={td.phone}>
                  <span className="inline-flex max-w-full items-center gap-1.5">
                    <a href={`tel:${phone}`} className="wrap-anywhere font-mono text-slate-900 hover:underline">
                      {phone}
                    </a>
                    <CopyButton value={phone} label={tc.copyPhone} />
                  </span>
                </Field>
              )}
              {o.customer.email && (
                <Field label={td.email}>
                  <span className="wrap-anywhere">{o.customer.email}</span>
                </Field>
              )}
              <Field label={td.address}>
                <div className="flex items-start gap-1.5">
                  <p className={`${longText} min-w-0 flex-1`}>{o.customer.address || '—'}</p>
                  {o.customer.address && <CopyButton value={o.customer.address} label={tc.copyAddress} />}
                </div>
              </Field>
              <Field label={td.zone}>{zoneBadge(o, t)}</Field>
            </dl>
          </section>

          {o.customer.notes && (
            <section>
              <h4 className={sectionTitle}>{td.customerNote}</h4>
              <p className={`${longText} rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900`}>
                {o.customer.notes}
              </p>
            </section>
          )}

          <section>
            <h4 className={sectionTitle}>{fill(td.items, { n: o.items.reduce((n, it) => n + it.quantity, 0) })}</h4>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {o.items.map((it, idx) => (
                <li key={`${o.id}-d-${idx}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 wrap-anywhere">
                    <span className="mr-1 font-semibold tabular-nums">{it.quantity}×</span>
                    {it.product.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-slate-700">
                    {formatBDT(it.product.priceBDT * it.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-1 px-1 text-sm">
              <div className="flex justify-between text-slate-600"><dt>{tc.subtotal}</dt><dd className="font-mono">{formatBDT(o.subtotal)}</dd></div>
              <div className="flex justify-between text-slate-600"><dt>{tc.delivery}</dt><dd className="font-mono">{formatBDT(o.deliveryFee)}</dd></div>
              {/* Same derivation as the invoice email: whatever the total holds beyond items and delivery. */}
              {o.total - o.subtotal - o.deliveryFee > 0 && (
                <div className="flex justify-between text-slate-600"><dt>{tc.codFee}</dt><dd className="font-mono">{formatBDT(o.total - o.subtotal - o.deliveryFee)}</dd></div>
              )}
              <div className="flex justify-between font-bold text-slate-900"><dt>{tc.total}</dt><dd className="font-mono">{formatBDT(o.total)}</dd></div>
            </dl>
          </section>

          <section>
            <h4 className={sectionTitle}>{td.payment}</h4>
            <dl className="divide-y divide-slate-100">
              <Field label={td.method}>{paymentMethodBadge(o)}</Field>
              <Field label={td.status}>
                <OrderBadge tone={paymentTone[o.paymentStatus]}>{paymentStatusLabel(o.paymentStatus, t)}</OrderBadge>
              </Field>
              {sender && (
                <Field label={td.sender}>
                  <span className="wrap-anywhere font-mono">{sender}</span>
                </Field>
              )}
              {o.trxId && (
                <Field label={td.trxId}>
                  <div className="flex items-start gap-1.5">
                    <span className="min-w-0 flex-1 select-all break-all font-mono text-sm font-semibold text-slate-900">{o.trxId}</span>
                    <CopyButton value={o.trxId} label={tc.copyTrx} />
                  </div>
                </Field>
              )}
            </dl>
          </section>

          <section>
            <h4 className={sectionTitle}>{td.courier}</h4>
            {o.trackingNumber ? (
              <dl className="divide-y divide-slate-100">
                <Field label={td.courier}><span className="wrap-anywhere">{o.courierName || tc.courier}</span></Field>
                <Field label={td.tracking}>
                  <div className="flex items-start gap-1.5">
                    <span className="min-w-0 flex-1 break-all font-mono">{o.trackingNumber}</span>
                    <CopyButton value={o.trackingNumber} label={tc.copyTracking} />
                  </div>
                </Field>
                {o.estimatedDelivery && <Field label={td.eta}><span className="wrap-anywhere">{o.estimatedDelivery}</span></Field>}
              </dl>
            ) : (
              <p className="text-sm text-slate-500">{td.noCourier}</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
