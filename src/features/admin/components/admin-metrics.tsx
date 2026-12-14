'use client';

/**
 * Summary KPI strip shown above the admin Products pages (catalogue size and stock).
 */

import React from 'react';
import { Product } from '@/core/models/product.model';
import { Layers, Package } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';

interface AdminMetricsProps {
  products: Product[];
  totalStock: number;
  soldOutCount: number;
  lowStockCount: number;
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

/** Two-card metrics row for the product pages: product count and inventory units. Orders have their own page and nav badge. */
export function AdminMetrics({
  products,
  totalStock,
  soldOutCount,
  lowStockCount,
}: AdminMetricsProps) {
  const { t } = useI18n();
  const categoryCount = new Set(products.map((p) => p.category)).size;

  const card = 'rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs';

  return (
    <div className="mb-4 grid grid-cols-2 gap-3">
      <div className={card}>
        <MetricCard label={t.admin.metrics.totalProducts} icon={Package}>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums leading-none text-slate-900">
              {products.length}
            </span>
            <span className="text-xs text-slate-500">
              {categoryCount === 1
                ? t.admin.metricsExtra.inCategory
                : fill(t.admin.metricsExtra.inCategories, { n: categoryCount })}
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
              <span className={soldOutCount > 0 ? 'font-medium text-rose-600' : ''}>{soldOutCount}</span> {t.admin.metricsExtra.soldOut} ·{' '}
              <span className={lowStockCount > 0 ? 'font-medium text-amber-600' : ''}>{lowStockCount}</span> {t.admin.metricsExtra.low}
            </span>
          </div>
        </MetricCard>
      </div>

    </div>
  );
}
