'use client';

import React from 'react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { AdminZoomImage } from '../modals/image-zoom-modal';
import { adminTheme } from '../admin.palette';
import { Star, Minus, Plus, Pencil, Trash2, Search, X, PackageOpen } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';

export type StockFilterType = 'all' | 'in_stock' | 'low_stock' | 'sold_out' | 'featured';

interface AdminProductsTabProps {
  products: Product[];
  filteredProducts: Product[];
  productTypes: ProductType[];
  selectedCategory: string;
  onChangeSelectedCategory: (category: string) => void;
  stockFilter: StockFilterType;
  onChangeStockFilter: (filter: StockFilterType) => void;
  searchQuery: string;
  onChangeSearchQuery: (query: string) => void;
  lowStockCount: number;
  soldOutCount: number;
  onTriggerCsvImport?: () => void;
  onExportCsv?: (onlyFiltered: boolean) => void;
  getUnitLandedCost: (p: Product) => number;
  getUnitMinSellPrice: (p: Product) => number;
  getUnitNetProfit: (p: Product) => number;
  onZoomImage: (image: AdminZoomImage) => void;
  onToggleFeatured: (product: Product) => void;
  onStockDelta: (productId: string, delta: number) => void;
  onMarkOneSold: (product: Product) => void;
  onMarkSoldOut: (product: Product) => void;
  onQuickRestock: (product: Product, addQty: number) => void;
  /** @deprecated "Add product" lives in the admin top bar. */
  onOpenAddModal?: () => void;
  onOpenEditModal: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
}

type RowHandlers = Pick<
  AdminProductsTabProps,
  | 'onZoomImage'
  | 'onToggleFeatured'
  | 'onStockDelta'
  | 'onMarkOneSold'
  | 'onMarkSoldOut'
  | 'onQuickRestock'
  | 'onOpenEditModal'
  | 'onDeleteProduct'
>;

type ProductLabels = {
  soldOne: string;
  soldOutBtn: string;
  restock3: string;
  edit: string;
  landed: string;
};

const formatTaka = (value: number) => `৳${value.toLocaleString('en-US')}`;

/* ---------- Small building blocks shared by the table and the mobile cards ---------- */

function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Sold out
      </span>
    );
  }
  if (stock <= 2) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Low
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      In stock
    </span>
  );
}

function StockStepper({ product, onStockDelta }: { product: Product; onStockDelta: (id: string, delta: number) => void }) {
  return (
    <div className="inline-flex h-8 items-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
      <button
        type="button"
        onClick={() => onStockDelta(product.id, -1)}
        disabled={product.stock <= 0}
        className="flex h-full w-8 items-center justify-center text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
        aria-label={`Decrease stock of ${product.name}`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-9 border-x border-slate-200 text-center text-sm font-semibold tabular-nums text-slate-900">
        {product.stock}
      </span>
      <button
        type="button"
        onClick={() => onStockDelta(product.id, 1)}
        className="flex h-full w-8 items-center justify-center text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        aria-label={`Increase stock of ${product.name}`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function QuickStockActions({
  product,
  handlers,
  labels,
}: {
  product: Product;
  handlers: RowHandlers;
  labels: ProductLabels;
}) {
  const base =
    'inline-flex h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer';
  if (product.stock <= 0) {
    return (
      <button
        type="button"
        onClick={() => handlers.onQuickRestock(product, 3)}
        className={`${base} bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100`}
        title="Quickly restock +3 units"
      >
        {labels.restock3}
      </button>
    );
  }
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => handlers.onMarkOneSold(product)}
        className={`${base} text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-900`}
        title="Deduct 1 unit sold via WhatsApp / Messenger / offline"
      >
        {labels.soldOne}
      </button>
      <button
        type="button"
        onClick={() => handlers.onMarkSoldOut(product)}
        className={`${base} text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 hover:text-rose-700`}
        title="Set stock to 0 (shows as out of stock on the storefront)"
      >
        {labels.soldOutBtn}
      </button>
    </div>
  );
}

function RowActions({ product, handlers, labels }: { product: Product; handlers: RowHandlers; labels: ProductLabels }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => handlers.onOpenEditModal(product)}
        className={adminTheme.button.icon}
        aria-label={`${labels.edit} ${product.name}`}
        title={labels.edit}
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handlers.onDeleteProduct(product)}
        className={`${adminTheme.button.icon} hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600`}
        aria-label={`Delete ${product.name}`}
        title={`Delete ${product.name}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function ProductThumb({ product, onZoomImage, size }: { product: Product; onZoomImage: RowHandlers['onZoomImage']; size: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      onClick={() =>
        onZoomImage({
          src: product.imageUrl,
          title: product.name,
          subtitle: `${product.categoryName} • ৳${product.priceBDT}`,
        })
      }
      className={`relative shrink-0 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200 transition hover:ring-slate-400 cursor-zoom-in ${
        size === 'sm' ? 'h-12 w-10' : 'h-16 w-14'
      }`}
      title="View larger image"
      aria-label={`View larger image of ${product.name}`}
    >
      <SafeImage src={product.imageUrl} alt="" fill unoptimized sizes="56px" className="object-cover" />
    </button>
  );
}

function FeaturedToggle({ product, onToggleFeatured }: { product: Product; onToggleFeatured: RowHandlers['onToggleFeatured'] }) {
  return (
    <button
      type="button"
      onClick={() => onToggleFeatured(product)}
      title={product.isFeatured ? 'Featured on storefront (click to unfeature)' : 'Feature on storefront'}
      aria-label={product.isFeatured ? `Unfeature ${product.name}` : `Feature ${product.name}`}
      aria-pressed={Boolean(product.isFeatured)}
      className="-m-1 shrink-0 rounded-md p-1 transition hover:bg-amber-50 cursor-pointer"
    >
      <Star
        className={`h-3.5 w-3.5 ${
          product.isFeatured ? 'fill-amber-400 text-amber-500' : 'text-slate-300 hover:text-amber-500'
        }`}
      />
    </button>
  );
}

function ProfitLine({ profit }: { profit: number }) {
  return (
    <span className={`text-xs font-medium tabular-nums ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
      {profit >= 0 ? '+' : '−'}
      {formatTaka(Math.abs(profit))} / pc
    </span>
  );
}

/* ---------- Main tab ---------- */

export function AdminProductsTab({
  products,
  filteredProducts,
  productTypes,
  selectedCategory,
  onChangeSelectedCategory,
  stockFilter,
  onChangeStockFilter,
  searchQuery,
  onChangeSearchQuery,
  lowStockCount,
  soldOutCount,
  getUnitLandedCost,
  getUnitMinSellPrice,
  getUnitNetProfit,
  onZoomImage,
  onToggleFeatured,
  onStockDelta,
  onMarkOneSold,
  onMarkSoldOut,
  onQuickRestock,
  onOpenEditModal,
  onDeleteProduct,
}: AdminProductsTabProps) {
  const { t } = useI18n();
  const pt = t.admin.productsTab;
  const labels: ProductLabels = {
    soldOne: pt.soldOne,
    soldOutBtn: pt.soldOutBtn,
    restock3: pt.restock3,
    edit: pt.edit,
    landed: pt.landed,
  };
  const handlers: RowHandlers = {
    onZoomImage,
    onToggleFeatured,
    onStockDelta,
    onMarkOneSold,
    onMarkSoldOut,
    onQuickRestock,
    onOpenEditModal,
    onDeleteProduct,
  };

  const categoryOptions = [
    { key: 'all', label: pt.all, count: products.length },
    ...productTypes.map((type) => ({
      key: type.slug,
      label: type.name,
      count: products.filter((p) => p.category === type.slug).length,
    })),
  ];

  const stockOptions: { key: StockFilterType; label: string; count: number; tone?: 'warn' | 'danger' }[] = [
    { key: 'all', label: pt.allStock, count: products.length },
    { key: 'featured', label: pt.featured, count: products.filter((p) => p.isFeatured).length },
    { key: 'in_stock', label: pt.inStock, count: products.filter((p) => p.stock > 0).length },
    { key: 'low_stock', label: pt.lowStock, count: lowStockCount, tone: 'warn' },
    { key: 'sold_out', label: pt.soldOut, count: soldOutCount, tone: 'danger' },
  ];

  const hasActiveFilters = selectedCategory !== 'all' || stockFilter !== 'all' || searchQuery.trim() !== '';

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Toolbar */}
      <div className="space-y-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/10 lg:max-w-xs">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder={pt.searchPlaceholder}
              aria-label={pt.searchPlaceholder}
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                className="rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Category segmented control */}
          <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1">
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1">
              {categoryOptions.map((opt) => {
                const isActive = selectedCategory === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeSelectedCategory(opt.key)}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                      isActive ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                    <span className={`text-xs tabular-nums ${isActive ? 'text-slate-500' : 'text-slate-400'}`}>
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Stock filter chips */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1">
            {stockOptions.map((opt) => {
              const isActive = stockFilter === opt.key;
              const countTone =
                !isActive && opt.count > 0 && opt.tone === 'warn'
                  ? 'bg-amber-100 text-amber-700'
                  : !isActive && opt.count > 0 && opt.tone === 'danger'
                  ? 'bg-rose-100 text-rose-700'
                  : isActive
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-500';
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeStockFilter(opt.key)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                  <span className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${countTone}`}>
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
            <span>
              Showing <span className="font-medium text-slate-700">{filteredProducts.length}</span> of {products.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onChangeSelectedCategory('all');
                  onChangeStockFilter('all');
                  onChangeSearchQuery('');
                }}
                className="font-medium text-slate-700 underline-offset-2 hover:text-slate-900 hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <PackageOpen className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-900">{pt.noMatch}</p>
        </div>
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden min-[1360px]:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs font-medium text-slate-500">
                  <th className="bg-slate-50 py-2.5 pl-5 pr-3 font-medium whitespace-nowrap sticky top-16 z-10">{pt.colPiece}</th>
                  <th className="bg-slate-50 px-2.5 py-2.5 font-medium whitespace-nowrap sticky top-16 z-10">{pt.colCost}</th>
                  <th className="bg-slate-50 px-2.5 py-2.5 font-medium whitespace-nowrap sticky top-16 z-10">{pt.colPrice}</th>
                  <th className="bg-slate-50 px-2.5 py-2.5 font-medium whitespace-nowrap sticky top-16 z-10">{pt.colControls}</th>
                  <th className="bg-slate-50 px-2.5 py-2.5 font-medium whitespace-nowrap sticky top-16 z-10">
                    <span className="sr-only">Quick stock updates</span>
                  </th>
                  <th className="bg-slate-50 py-2.5 pl-3 pr-5 text-right font-medium whitespace-nowrap sticky top-16 z-10">
                    <span className="sr-only">{pt.colActions}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const landed = getUnitLandedCost(p);
                  const minSell = getUnitMinSellPrice(p);
                  const profit = getUnitNetProfit(p);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <ProductThumb product={p} onZoomImage={onZoomImage} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <FeaturedToggle product={p} onToggleFeatured={onToggleFeatured} />
                              <span className="max-w-[200px] truncate font-medium text-slate-900 2xl:max-w-[280px]" title={p.name}>
                                {p.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">{p.categoryName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <div className="font-medium tabular-nums text-slate-900">¥{p.costPriceCNY ?? 0}</div>
                        <div className="mt-0.5 text-xs tabular-nums text-slate-500" title={`Landed cost ${formatTaka(landed)}, minimum sell price ${formatTaka(minSell)}`}>
                          {labels.landed} {formatTaka(landed)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-semibold tabular-nums text-slate-900">{formatTaka(p.priceBDT)}</span>
                          {p.originalPriceBDT && p.originalPriceBDT > p.priceBDT && (
                            <span className="text-xs tabular-nums text-slate-400 line-through">
                              {formatTaka(p.originalPriceBDT)}
                            </span>
                          )}
                        </div>
                        <ProfitLine profit={profit} />
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <StockStepper product={p} onStockDelta={onStockDelta} />
                          <StockBadge stock={p.stock} />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <QuickStockActions product={p} handlers={handlers} labels={labels} />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 pr-5 text-right">
                        <RowActions product={p} handlers={handlers} labels={labels} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Card list (phones, tablets and laptops where the sidebar leaves too little room for the table) */}
          <ul className="divide-y divide-slate-100 min-[1360px]:hidden">
            {filteredProducts.map((p) => {
              const profit = getUnitNetProfit(p);
              return (
                <li key={p.id} className="space-y-3 px-4 py-3.5 sm:px-5 md:flex md:items-center md:gap-6 md:space-y-0">
                  <div className="flex min-w-0 items-start gap-3 md:flex-1">
                    <ProductThumb product={p} onZoomImage={onZoomImage} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <FeaturedToggle product={p} onToggleFeatured={onToggleFeatured} />
                          <span className="truncate font-medium text-slate-900">{p.name}</span>
                        </div>
                        <StockBadge stock={p.stock} />
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {p.categoryName} · cost ¥{p.costPriceCNY ?? 0}
                      </div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-semibold tabular-nums text-slate-900">{formatTaka(p.priceBDT)}</span>
                        {p.originalPriceBDT && p.originalPriceBDT > p.priceBDT && (
                          <span className="text-xs tabular-nums text-slate-400 line-through">
                            {formatTaka(p.originalPriceBDT)}
                          </span>
                        )}
                        <ProfitLine profit={profit} />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 md:shrink-0 md:flex-nowrap md:justify-end">
                    <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
                      <StockStepper product={p} onStockDelta={onStockDelta} />
                      <QuickStockActions product={p} handlers={handlers} labels={labels} />
                    </div>
                    <RowActions product={p} handlers={handlers} labels={labels} />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
