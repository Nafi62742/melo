'use client';

/**
 * Profit & Analytics admin tab: landed inventory cost, expected vs. realized profit,
 * and per-category breakdown. Treats `costPriceCNY` as BDT (৳) with no currency conversion.
 */

import React from 'react';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { Order } from '@/core/models/order.model';
import { formatBDT } from '@/core/utils/currency.util';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';

interface AdminAnalyticsTabProps {
  products: Product[];
  productTypes: ProductType[];
  shippingCostPerPiece: number;
  onChangeShippingCost: (cost: number) => void;
  analyticsTimeframe: 'all' | 'today' | 'week' | 'month';
  onChangeTimeframe: (tf: 'all' | 'today' | 'week' | 'month') => void;
  analyticsOrderScope: 'delivered' | 'active';
  onChangeOrderScope: (scope: 'delivered' | 'active') => void;
  totalStock: number;
  totalInventoryBaseCost: number;
  totalInventoryLandedCost: number;
  totalExpectedRevenue: number;
  totalExpectedNetProfit: number;
  expectedMarginPercent: number;
  analyticsFilteredOrders: Order[];
  realizedOrderStats: {
    unitsSold: number;
    itemRevenue: number;
    itemLandedCost: number;
    netProfit: number;
  };
  getUnitLandedCost: (p: Product) => number;
}

/** Financial overview and category valuation table controlled by timeframe, order scope, and shipping-per-piece. */
export function AdminAnalyticsTab({
  products,
  productTypes,
  shippingCostPerPiece,
  onChangeShippingCost,
  analyticsTimeframe,
  onChangeTimeframe,
  analyticsOrderScope,
  onChangeOrderScope,
  totalStock,
  totalInventoryBaseCost,
  totalInventoryLandedCost,
  totalExpectedRevenue,
  totalExpectedNetProfit,
  expectedMarginPercent,
  analyticsFilteredOrders,
  realizedOrderStats,
  getUnitLandedCost,
}: AdminAnalyticsTabProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      {/* Controls: shipping cost, timeframe and order scope */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <p className="text-xs leading-relaxed text-slate-500">{t.admin.analyticsTab.subtitle}</p>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-3 pr-1 shadow-2xs">
            <span className="text-xs font-medium text-slate-600">
              {t.admin.analyticsTab.shippingPerPiece}
            </span>
            <input
              type="number"
              min={0}
              value={shippingCostPerPiece}
              onChange={(e) => onChangeShippingCost(Math.max(0, Number(e.target.value)))}
              className="w-16 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-center text-sm font-medium tabular-nums text-slate-900 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </label>

          <div className="flex gap-0.5 rounded-lg bg-slate-100 p-1">
            {(
              [
                { key: 'all', label: t.admin.analyticsTab.allTime },
                { key: 'today', label: t.admin.analyticsTab.today },
                { key: 'week', label: t.admin.analyticsTab.days7 },
                { key: 'month', label: t.admin.analyticsTab.days30 },
              ] as const
            ).map((tf) => (
              <button
                key={tf.key}
                type="button"
                onClick={() => onChangeTimeframe(tf.key)}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition ${
                  analyticsTimeframe === tf.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <select
            value={analyticsOrderScope}
            onChange={(e) => onChangeOrderScope(e.target.value as 'delivered' | 'active')}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-none"
          >
            <option value="delivered" className="bg-white text-slate-900">
              {t.admin.analyticsTab.deliveredOnly}
            </option>
            <option value="active" className="bg-white text-slate-900">
              {t.admin.analyticsTab.allNonCancelled}
            </option>
          </select>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Landed Cost */}
        <div className="border border-slate-200 bg-white px-5 py-4 rounded-xl shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            {t.admin.analyticsTab.kpiLandedCost}
          </div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-2">
            {formatBDT(totalInventoryLandedCost)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {fill(t.admin.analytics.baseShip, {
              base: formatBDT(totalInventoryBaseCost),
              ship: formatBDT(totalStock * shippingCostPerPiece),
              n: totalStock,
            })}
          </div>
        </div>

        {/* Card 2: Expected Revenue */}
        <div className="border border-slate-200 bg-white px-5 py-4 rounded-xl shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            {t.admin.analyticsTab.kpiExpectedRev}
          </div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-2">
            {formatBDT(totalExpectedRevenue)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {fill(t.admin.analytics.ifAllSell, { n: totalStock })}
          </div>
        </div>

        {/* Card 3: Expected Profit */}
        <div className="border border-emerald-200 bg-emerald-50/50 px-5 py-4 rounded-xl shadow-xs">
          <div className="text-xs font-medium text-emerald-800">
            {t.admin.analyticsTab.kpiExpectedProfit}
          </div>
          <div className="text-2xl font-semibold tabular-nums text-emerald-700 mt-2">
            +{formatBDT(totalExpectedNetProfit)}
          </div>
          <div className="text-xs font-bold text-emerald-800 mt-1">
            {fill(t.admin.analytics.avgMargin, { n: expectedMarginPercent })}
          </div>
        </div>

        {/* Card 4: Realized Profit */}
        <div className="border border-emerald-200 bg-emerald-50/50 px-5 py-4 rounded-xl shadow-xs">
          <div className="text-xs font-medium text-emerald-800">
            {analyticsOrderScope === 'delivered'
              ? t.admin.analyticsTab.kpiRealizedProfit
              : t.admin.analyticsTab.kpiActiveProfit}
          </div>
          <div className="text-2xl font-semibold tabular-nums text-emerald-700 mt-2">
            +{formatBDT(realizedOrderStats.netProfit)}
          </div>
          <div className="text-xs font-medium text-emerald-800 mt-1">
            {fill(t.admin.analytics.revenueCost, {
              revenue: formatBDT(realizedOrderStats.itemRevenue),
              cost: formatBDT(realizedOrderStats.itemLandedCost),
              n: realizedOrderStats.unitsSold,
            })}
          </div>
        </div>
      </div>

      {/* Category Profit & Valuation Breakdown Table */}
      <div className="border border-slate-200 bg-white overflow-hidden rounded-xl shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {t.admin.analyticsTab.tableTitle}
          </h3>
          <span className="text-xs font-medium text-slate-500">
            {t.admin.analyticsTab.shippingIncluded} {fill(t.admin.analytics.perPiece, { n: shippingCostPerPiece })}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-800">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium text-xs">
              <tr>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colType}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colUnits}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colLanded}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colExpectedRev}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colExpectedProfit}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colMargin}</th>
                <th className="whitespace-nowrap py-3 px-3">{t.admin.analyticsTab.colSold}</th>
                <th className="whitespace-nowrap py-3 px-3 text-right">{t.admin.analyticsTab.colRealizedProfit}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {productTypes.map((pt) => {
                const catProducts = products.filter((p) => p.category === pt.slug);
                const catUnits = catProducts.reduce((s, p) => s + p.stock, 0);
                const catLandedCost = catProducts.reduce(
                  (s, p) => s + p.stock * getUnitLandedCost(p),
                  0
                );
                const catExpectedRev = catProducts.reduce((s, p) => s + p.stock * p.priceBDT, 0);
                const catExpectedProfit = catExpectedRev - catLandedCost;
                const catMargin =
                  catExpectedRev > 0
                    ? Math.round((catExpectedProfit / catExpectedRev) * 100)
                    : 0;

                let catSoldUnits = 0;
                let catRealizedProfit = 0;
                for (const ord of analyticsFilteredOrders) {
                  for (const item of ord.items) {
                    const matched =
                      products.find(
                        (p) => p.id === item.product.id || p.slug === item.product.slug
                      ) || item.product;
                    if (matched.category === pt.slug) {
                      const landed = Number(matched.costPriceCNY ?? 0) + shippingCostPerPiece;
                      catSoldUnits += item.quantity;
                      catRealizedProfit += (item.product.priceBDT - landed) * item.quantity;
                    }
                  }
                }

                return (
                  <tr key={pt.slug} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-3 font-medium text-slate-900">
                      {pt.name}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">
                      {fill(t.admin.analytics.designsUnits, { designs: catProducts.length, units: catUnits })}
                    </td>
                    <td className="py-3.5 px-3 text-sm font-medium tabular-nums text-slate-800">
                      {formatBDT(catLandedCost)}
                    </td>
                    <td className="py-3.5 px-3 text-sm font-semibold tabular-nums text-slate-900">
                      {formatBDT(catExpectedRev)}
                    </td>
                    <td className="py-3.5 px-3 text-sm font-semibold tabular-nums text-emerald-700">
                      +{formatBDT(catExpectedProfit)}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 rounded-md">
                        {catMargin}%
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-slate-800">{catSoldUnits} {t.admin.common.pcs}</td>
                    <td className="py-3.5 px-3 text-right text-sm font-semibold tabular-nums text-emerald-700">
                      +{formatBDT(catRealizedProfit)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
