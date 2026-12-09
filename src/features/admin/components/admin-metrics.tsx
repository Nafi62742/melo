'use client';

/**
 * Summary KPI strip shown above the admin Products tab (catalogue size, stock, and pending bKash).
 */

import React from 'react';
import { Product } from '@/core/models/product.model';
import { Order } from '@/core/models/order.model';
import { ArrowRight, Layers, Package, Wallet } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';

interface AdminMetricsProps {
  products: Product[];
  orders: Order[];
  totalStock: number;
  soldOutCount: number;
  lowStockCount: number;
  isSupabaseConnected?: boolean;
  onOpenOrdersPage?: () => void;
}

function MetricCard({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className="mt-1.5">{children}</div>
      </div>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
    </div>
  );
}

/** Three-card metrics row for total products, inventory units, and unverified bKash orders. */
export function AdminMetrics({
  products,
  orders,
  totalStock,
  soldOutCount,
  lowStockCount,
  onOpenOrdersPage,
}: AdminMetricsProps) {
  const { t } = useI18n();
  const categoryCount = new Set(products.map((p) => p.category)).size;
  const pendingBkashCount = orders.filter(
    (o) => o.paymentMethod === 'bkash' && o.paymentStatus === 'pending' && o.status !== 'cancelled'
  ).length;

  const card = 'rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs';

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className={card}>
        <MetricCard label={t.admin.metrics.totalProducts} icon={Package}>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums leading-none text-slate-900">
              {products.length}
            </span>
            <span className="text-xs text-slate-500">
              in {categoryCount} {categoryCount === 1 ? 'category' : 'categories'}
            </span>
          </div>
        </MetricCard>
      </div>

      <div className={card}>
        <MetricCard label={t.admin.metrics.totalInventory} icon={Layers}>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-semibold tabular-nums leading-none text-slate-900">{totalStock}</span>
            <span className="text-xs text-slate-500">{t.admin.metrics.units.toLowerCase()}</span>
            <span className="text-xs text-slate-500">
              <span className={soldOutCount > 0 ? 'font-medium text-rose-600' : ''}>{soldOutCount}</span> sold out ·{' '}
              <span className={lowStockCount > 0 ? 'font-medium text-amber-600' : ''}>{lowStockCount}</span> low
            </span>
          </div>
        </MetricCard>
      </div>

      <button
        type="button"
        onClick={onOpenOrdersPage}
        className={`${card} group text-left transition hover:border-slate-300 hover:bg-slate-50/60 cursor-pointer`}
      >
        <MetricCard label={t.admin.metrics.pendingBkash} icon={Wallet}>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold tabular-nums leading-none ${
                pendingBkashCount > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {pendingBkashCount}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 group-hover:text-slate-800">
              {orders.length} {t.admin.metrics.totalCustomerOrders}
              <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
            </span>
          </div>
        </MetricCard>
      </button>
    </div>
  );
}
