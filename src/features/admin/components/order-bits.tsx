'use client';

/**
 * Small shared pieces for the admin Orders table and order details drawer:
 * consistent badges, a copy-to-clipboard icon button, and label helpers.
 */

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Order } from '@/core/models/order.model';
import type { TranslationType } from '@/core/i18n/en';
import { useI18n } from '@/core/i18n/i18n.context';

type BadgeTone = 'neutral' | 'emerald' | 'sky' | 'indigo' | 'pink' | 'amber' | 'rose';

const toneClass: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  sky: 'bg-sky-50 text-sky-800 border-sky-200',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  pink: 'bg-pink-50 text-pink-700 border-pink-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
};

/** One badge shape for source, zone, payment method and status labels. */
export function OrderBadge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-4 tracking-wide ${toneClass[tone]}`}
    >
      {children}
    </span>
  );
}

export function sourceBadge(o: Order, t: TranslationType) {
  const source = o.customer.orderSource || 'website';
  if (source === 'whatsapp') return <OrderBadge tone="emerald">{t.admin.common.sourceWhatsapp}</OrderBadge>;
  if (source === 'messenger') return <OrderBadge tone="sky">{t.admin.common.sourceMessenger}</OrderBadge>;
  return <OrderBadge tone="neutral">{t.admin.common.sourceWebsite}</OrderBadge>;
}

export function zoneBadge(o: Order, t: TranslationType) {
  return (
    <OrderBadge tone="indigo">
      {o.customer.deliveryZone === 'inside_dhaka' ? t.admin.common.insideDhaka : t.admin.common.outsideDhaka}
    </OrderBadge>
  );
}

export function paymentMethodBadge(o: Order) {
  const tone: BadgeTone = o.paymentMethod === 'bkash' ? 'pink' : o.paymentMethod === 'cod' ? 'neutral' : 'indigo';
  return <OrderBadge tone={tone}>{o.paymentMethod === 'bkash' ? 'bKash' : o.paymentMethod.toUpperCase()}</OrderBadge>;
}

/** Translated label for an order's fulfilment status. */
export function orderStatusLabel(status: Order['status'], t: TranslationType) {
  const c = t.admin.common;
  return {
    pending: c.statusPending,
    confirmed: c.statusConfirmed,
    dispatched: c.statusDispatched,
    delivered: c.statusDelivered,
    cancelled: c.statusCancelled,
  }[status];
}

/** Translated label for an order's payment status. */
export function paymentStatusLabel(status: Order['paymentStatus'], t: TranslationType) {
  const c = t.admin.common;
  return { pending: c.payPending, verified: c.payVerified, failed: c.payFailed }[status];
}

export function formatOrderDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Icon button that copies `value`; shows a tick for a moment after copying. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (insecure context); the value stays selectable.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? t.admin.common.copied : label}
      title={copied ? t.admin.common.copied : label}
      className="shrink-0 rounded p-0.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}
