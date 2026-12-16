'use client';

/**
 * Shared Products admin tab for both Pricing and Stock sub-pages (`mode="pricing" | "stock"`).
 * Keeps unsaved inline price drafts across mode switches; shows a table from 1024px (lg) and cards below.
 */

import React, { useState } from 'react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { AdminZoomImage } from '../modals/image-zoom-modal';
import { adminTheme } from '../admin.palette';
import { Star, Minus, Plus, Pencil, Trash2, Search, X, PackageOpen, Lock, Check, Undo2 } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';

/** Stock/visibility filter chip values for the products list. */
export type StockFilterType = 'all' | 'in_stock' | 'low_stock' | 'sold_out' | 'featured';

/** Pricing edits prices only (stock read-only); Stock edits stock only (prices read-only). */
export type ProductsTabMode = 'pricing' | 'stock';

/** Price fields changed on one row. `originalPriceBDT: null` removes the crossed-out price. */
export interface PriceUpdate {
  id: string;
  /** Selling price in BDT (৳). */
  priceBDT?: number;
  /** Legacy field name — per-piece cost in BDT (৳). */
  costPriceCNY?: number;
  /** Crossed-out list price in BDT (৳), or `null` to clear. */
  originalPriceBDT?: number | null;
}

interface AdminProductsTabProps {
  mode: ProductsTabMode;
  /** Asks the admin to confirm; `onSaved` runs only once the prices are saved (unsaved edits stay on cancel). */
  onSavePrices: (updates: PriceUpdate[], onSaved: () => void) => void;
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

// Headings stick to the top of the table's own scroll area
const TH = 'sticky top-0 z-10 whitespace-nowrap bg-slate-50 py-2.5 font-medium';
// Action column: frozen on the right so it stays visible when the table scrolls sideways
const FROZEN_RIGHT = 'sticky right-0 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]';

/* ---------- Small building blocks shared by the table and the mobile cards ---------- */

function StockBadge({ stock }: { stock: number }) {
  const tp = useI18n().t.admin.products;
  if (stock <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        {tp.badgeSoldOut}
      </span>
    );
  }
  if (stock <= 2) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        {tp.badgeLow}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      {tp.badgeInStock}
    </span>
  );
}

function StockStepper({ product, onStockDelta }: { product: Product; onStockDelta: (id: string, delta: number) => void }) {
  const ta = useI18n().t.admin.aria;
  return (
    <div className="inline-flex h-8 items-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
      <button
        type="button"
        onClick={() => onStockDelta(product.id, -1)}
        disabled={product.stock <= 0}
        className="flex h-full w-8 items-center justify-center text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
        aria-label={fill(ta.decreaseStock, { name: product.name })}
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
        aria-label={fill(ta.increaseStock, { name: product.name })}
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
  const tp = useI18n().t.admin.products;
  const base =
    'inline-flex h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer';
  if (product.stock <= 0) {
    return (
      <button
        type="button"
        onClick={() => handlers.onQuickRestock(product, 3)}
        className={`${base} bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100`}
        title={tp.restockHint}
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
        title={tp.soldOneHint}
      >
        {labels.soldOne}
      </button>
      <button
        type="button"
        onClick={() => handlers.onMarkSoldOut(product)}
        className={`${base} text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 hover:text-rose-700`}
        title={tp.soldOutHint}
      >
        {labels.soldOutBtn}
      </button>
    </div>
  );
}

function RowActions({ product, handlers, labels }: { product: Product; handlers: RowHandlers; labels: ProductLabels }) {
  const ta = useI18n().t.admin.aria;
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
        aria-label={fill(ta.deleteName, { name: product.name })}
        title={fill(ta.deleteName, { name: product.name })}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function ProductThumb({ product, onZoomImage, size }: { product: Product; onZoomImage: RowHandlers['onZoomImage']; size: 'sm' | 'md' }) {
  const tp = useI18n().t.admin.products;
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
      title={tp.viewLarger}
      aria-label={fill(tp.viewLargerOf, { name: product.name })}
    >
      <SafeImage src={product.imageUrl} alt="" fill unoptimized sizes="56px" className="object-cover" />
    </button>
  );
}

function FeaturedToggle({ product, onToggleFeatured }: { product: Product; onToggleFeatured: RowHandlers['onToggleFeatured'] }) {
  const tp = useI18n().t.admin.products;
  return (
    <button
      type="button"
      onClick={() => onToggleFeatured(product)}
      title={product.isFeatured ? tp.featuredHint : tp.featureHint}
      aria-label={fill(product.isFeatured ? tp.unfeatureName : tp.featureName, { name: product.name })}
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
  const { t } = useI18n();
  return (
    <span className={`text-xs font-medium tabular-nums ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
      {profit >= 0 ? '+' : '−'}
      {formatTaka(Math.abs(profit))} {t.admin.common.perPiece}
    </span>
  );
}

/* ---------- Pricing mode: draft prices per row ---------- */

type PriceDraft = { cost: string; price: string; original: string };
type PriceField = keyof PriceDraft;

const toDraft = (p: Product): PriceDraft => ({
  cost: String(p.costPriceCNY ?? 0),
  price: String(p.priceBDT),
  original: p.originalPriceBDT ? String(p.originalPriceBDT) : '',
});

const sameDraft = (a: PriceDraft, b: PriceDraft) =>
  a.cost === b.cost && a.price === b.price && a.original === b.original;

/** Which fields of a draft are not valid numbers for that field. */
function invalidFields(d: PriceDraft): Set<PriceField> {
  const bad = new Set<PriceField>();
  const price = Number(d.price);
  if (d.price.trim() === '' || !Number.isFinite(price) || price <= 0) bad.add('price');
  const cost = Number(d.cost);
  if (d.cost.trim() !== '' && (!Number.isFinite(cost) || cost < 0)) bad.add('cost');
  const original = Number(d.original);
  if (d.original.trim() !== '' && (!Number.isFinite(original) || original <= 0)) bad.add('original');
  return bad;
}

/** Only the fields that changed, or null when the row has an invalid value. */
function draftToUpdate(p: Product, d: PriceDraft): PriceUpdate | null {
  if (invalidFields(d).size > 0) return null;
  const saved = toDraft(p);
  const update: PriceUpdate = { id: p.id };
  if (d.price !== saved.price) update.priceBDT = Math.round(Number(d.price));
  if (d.cost !== saved.cost) update.costPriceCNY = d.cost.trim() === '' ? 0 : Number(d.cost);
  if (d.original !== saved.original) {
    update.originalPriceBDT = d.original.trim() === '' ? null : Math.round(Number(d.original));
  }
  return update;
}

/** The product as it would be with the draft prices (for live profit and discount). */
function withDraft(p: Product, d: PriceDraft): Product {
  return {
    ...p,
    priceBDT: Number(d.price) > 0 ? Number(d.price) : p.priceBDT,
    costPriceCNY: d.cost.trim() === '' ? 0 : Number(d.cost) >= 0 ? Number(d.cost) : p.costPriceCNY,
    originalPriceBDT: Number(d.original) > 0 ? Number(d.original) : undefined,
  };
}

function PriceInput({
  label,
  prefix,
  value,
  placeholder,
  invalid,
  changed,
  emphasis,
  onChange,
  onEnter,
  onEscape,
}: {
  label: string;
  prefix: string;
  value: string;
  placeholder?: string;
  invalid: boolean;
  changed: boolean;
  emphasis?: boolean;
  onChange: (value: string) => void;
  onEnter: () => void;
  onEscape: () => void;
}) {
  const state = invalid
    ? 'border-rose-300 bg-rose-50/50 focus:border-rose-400 focus:ring-rose-500/15'
    : changed
      ? 'border-amber-300 bg-amber-50/50 focus:border-amber-400 focus:ring-amber-500/15'
      : 'border-slate-200 bg-white focus:border-slate-400 focus:ring-slate-900/10';
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
        {prefix}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        // A scroll over a focused number field would change the price by accident
        onWheel={(e) => e.currentTarget.blur()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onEnter();
          } else if (e.key === 'Escape') {
            onEscape();
          }
        }}
        className={`h-8 w-full rounded-lg border pl-6 pr-2 text-sm tabular-nums text-slate-900 shadow-2xs placeholder:text-slate-300 focus:outline-none focus:ring-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
          emphasis ? 'font-semibold' : ''
        } ${state}`}
      />
    </div>
  );
}

function RowSaveButtons({
  onSave,
  onUndo,
  canSave,
  labels,
}: {
  onSave: () => void;
  onUndo: () => void;
  canSave: boolean;
  labels: { save: string; undo: string };
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button type="button" onClick={onUndo} className={adminTheme.button.icon} title={labels.undo} aria-label={labels.undo}>
        <Undo2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={!canSave}
        className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        <Check className="h-3.5 w-3.5" />
        {labels.save}
      </button>
    </div>
  );
}

/** Column heading for data shown but not editable in this mode. */
function ReadOnlyHeading({ label, readOnly, hint }: { label: string; readOnly: string; hint: string }) {
  return (
    <span className="inline-flex items-center gap-1" title={hint}>
      <Lock className="h-3 w-3 text-slate-400" />
      {label}
      <span className="font-normal text-slate-400">· {readOnly}</span>
    </span>
  );
}

function ReadOnlyStock({ stock, hint }: { stock: number; hint: string }) {
  const { t } = useI18n();
  return (
    <div className="inline-flex items-center gap-2" title={hint}>
      <span className="min-w-[2.25rem] text-sm font-semibold tabular-nums text-slate-700">{stock} {t.admin.common.pcs}</span>
      <StockBadge stock={stock} />
    </div>
  );
}

/* ---------- Main tab ---------- */

/** Catalogue table/card list with search, category/stock filters, and mode-specific inline controls. */
export function AdminProductsTab({
  mode,
  onSavePrices,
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

  // Unsaved price edits, kept while switching between Pricing and Stock
  const [drafts, setDrafts] = useState<Record<string, PriceDraft>>({});
  const isPricing = mode === 'pricing';
  const draftOf = (p: Product) => drafts[p.id] ?? toDraft(p);
  const isDirty = (p: Product) => Boolean(drafts[p.id]) && !sameDraft(drafts[p.id], toDraft(p));
  const dirtyProducts = products.filter(isDirty);
  const dirtyInvalid = dirtyProducts.some((p) => invalidFields(draftOf(p)).size > 0);

  const setDraftField = (p: Product, field: PriceField, value: string) =>
    setDrafts((prev) => ({ ...prev, [p.id]: { ...(prev[p.id] ?? toDraft(p)), [field]: value } }));
  const dropDrafts = (ids: string[]) =>
    setDrafts((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  const saveRows = (rows: Product[]) => {
    const updates = rows.map((p) => draftToUpdate(p, draftOf(p)));
    if (updates.some((u) => u === null)) return;
    onSavePrices(updates as PriceUpdate[], () => dropDrafts(rows.map((p) => p.id)));
  };

  const stockHint = pt.stockReadOnlyHint;
  const priceHint = pt.priceReadOnlyHint;
  const saveLabels = { save: pt.save, undo: pt.undo };

  const renderPriceInputs = (p: Product, layout: 'table' | 'card') => {
    const d = draftOf(p);
    const saved = toDraft(p);
    const bad = invalidFields(d);
    const field = (key: PriceField, label: string, prefix: string, emphasis = false) => (
      <PriceInput
        label={`${label} — ${p.name}`}
        prefix={prefix}
        value={d[key]}
        placeholder={key === 'original' ? '—' : undefined}
        invalid={bad.has(key)}
        changed={d[key] !== saved[key]}
        emphasis={emphasis}
        onChange={(v) => setDraftField(p, key, v)}
        onEnter={() => isDirty(p) && saveRows([p])}
        onEscape={() => dropDrafts([p.id])}
      />
    );
    if (layout === 'table') {
      return {
        cost: field('cost', pt.colCostInput, '¥'),
        price: field('price', pt.colPriceInput, '৳', true),
        original: field('original', pt.colOriginalInput, '৳'),
      };
    }
    return {
      cost: (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">{pt.colCostInput}</span>
          {field('cost', pt.colCostInput, '¥')}
        </label>
      ),
      price: (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">{pt.colPriceInput}</span>
          {field('price', pt.colPriceInput, '৳', true)}
        </label>
      ),
      original: (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">{pt.colOriginalInput}</span>
          {field('original', pt.colOriginalInput, '৳')}
        </label>
      ),
    };
  };

  const discountOf = (p: Product) =>
    p.originalPriceBDT && p.originalPriceBDT > p.priceBDT
      ? Math.round((1 - p.priceBDT / p.originalPriceBDT) * 100)
      : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
      {/* Unsaved price changes (Pricing) */}
      {isPricing && dirtyProducts.length > 0 && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-center gap-3 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm shadow-lg"
        >
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-100 px-1.5 text-xs font-semibold tabular-nums text-amber-800">
            {dirtyProducts.length}
          </span>
          <span className="flex-1 text-slate-700">
            {pt.unsavedPrices}
            {dirtyInvalid && <span className="block text-xs text-rose-600">{pt.invalidPrice}</span>}
          </span>
          <button
            type="button"
            onClick={() => dropDrafts(dirtyProducts.map((p) => p.id))}
            className={`${adminTheme.button.secondary} px-3 py-1.5`}
          >
            {pt.discardAll}
          </button>
          <button
            type="button"
            onClick={() => saveRows(dirtyProducts)}
            disabled={dirtyInvalid}
            className={`${adminTheme.button.primary} px-3 py-1.5`}
          >
            <Check className="h-4 w-4" />
            {pt.saveAll}
          </button>
        </div>
      )}
      {!isPricing && dirtyProducts.length > 0 && (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 sm:px-5">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          {dirtyProducts.length} {pt.unsavedPrices} — {priceHint}
        </div>
      )}

      {/* Toolbar */}
      <div className="space-y-3 border-b border-slate-200 px-4 py-3 sm:px-5 lg:shrink-0">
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
                aria-label={t.admin.products.clearSearch}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Category segmented control */}
          <div className="flex items-center gap-1">
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-1">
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
          <div className="flex flex-wrap items-center gap-1.5">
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
              {fill(t.admin.products.showingOf, { shown: filteredProducts.length, total: products.length })}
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
                {t.admin.products.clearFilters}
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
        // On large screens only this area scrolls (down and sideways); the page stays put
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-auto">
          {/* Desktop / laptop table */}
          <div className="hidden lg:block">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead>
                <tr className="text-xs font-medium text-slate-500">
                  <th className={`${TH} pl-5 pr-3`}>{pt.colPiece}</th>
                  {isPricing ? (
                    <>
                      <th className={`${TH} w-28 px-2 2xl:w-32`}>{pt.colCostInput}</th>
                      <th className={`${TH} w-28 px-2 2xl:w-32`}>{pt.colPriceInput}</th>
                      <th className={`${TH} w-28 px-2 2xl:w-32`}>{pt.colOriginalInput}</th>
                      <th className={`${TH} px-2.5`}>{pt.colProfit}</th>
                      <th className={`${TH} px-2.5`}>
                        <ReadOnlyHeading label={pt.colControls} readOnly={pt.readOnly} hint={stockHint} />
                      </th>
                    </>
                  ) : (
                    <>
                      <th className={`${TH} px-2.5`}>
                        <ReadOnlyHeading label={pt.colCost} readOnly={pt.readOnly} hint={priceHint} />
                      </th>
                      <th className={`${TH} px-2.5`}>
                        <ReadOnlyHeading label={pt.colPrice} readOnly={pt.readOnly} hint={priceHint} />
                      </th>
                      <th className={`${TH} px-2.5`}>{pt.colControls}</th>
                    </>
                  )}
                  <th className={`${TH} ${FROZEN_RIGHT} z-20 pl-3 pr-5 text-right`}>
                    <span className="sr-only">{pt.colActions}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const dirty = isPricing && isDirty(p);
                  const shown = isPricing ? withDraft(p, draftOf(p)) : p;
                  const landed = getUnitLandedCost(shown);
                  const minSell = getUnitMinSellPrice(shown);
                  const profit = getUnitNetProfit(shown);
                  const discount = discountOf(shown);
                  const inputs = isPricing ? renderPriceInputs(p, 'table') : null;
                  return (
                    <tr key={p.id} className={`group transition-colors ${dirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}`}>
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <ProductThumb product={p} onZoomImage={onZoomImage} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <FeaturedToggle product={p} onToggleFeatured={onToggleFeatured} />
                              <span className="min-w-0 max-w-[240px] wrap-anywhere font-medium text-slate-900 2xl:max-w-[320px]">
                                {p.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">{p.categoryName}</div>
                          </div>
                        </div>
                      </td>
                      {inputs ? (
                        <>
                          <td className="px-2 py-2.5 align-top">
                            {inputs.cost}
                            <div className="mt-1 text-[11px] tabular-nums text-slate-500" title={fill(t.admin.products.minSellHint, { amount: formatTaka(minSell) })}>
                              {labels.landed} {formatTaka(landed)}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 align-top">{inputs.price}</td>
                          <td className="px-2 py-2.5 align-top">
                            {inputs.original}
                            {discount > 0 && (
                              <div className="mt-1 text-[11px] font-medium text-emerald-600">{fill(t.admin.products.percentOff, { n: discount })}</div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5">
                            <ProfitLine profit={profit} />
                            <div className="mt-0.5 text-[11px] tabular-nums text-slate-400">{fill(t.admin.products.minPrice, { amount: formatTaka(minSell) })}</div>
                          </td>
                          <td className="whitespace-nowrap bg-slate-50/60 px-2.5 py-2.5">
                            <ReadOnlyStock stock={p.stock} hint={stockHint} />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="whitespace-nowrap bg-slate-50/60 px-2.5 py-2.5" title={priceHint}>
                            <div className="font-medium tabular-nums text-slate-700">¥{p.costPriceCNY ?? 0}</div>
                            <div className="mt-0.5 text-xs tabular-nums text-slate-500" title={fill(t.admin.products.landedHint, { landed: formatTaka(landed), min: formatTaka(minSell) })}>
                              {labels.landed} {formatTaka(landed)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap bg-slate-50/60 px-2.5 py-2.5" title={priceHint}>
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-semibold tabular-nums text-slate-700">{formatTaka(p.priceBDT)}</span>
                              {discount > 0 && (
                                <span className="text-xs tabular-nums text-slate-400 line-through">
                                  {formatTaka(p.originalPriceBDT ?? 0)}
                                </span>
                              )}
                            </div>
                            <ProfitLine profit={profit} />
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5">
                            <div className="flex flex-col items-start gap-1.5 2xl:flex-row 2xl:items-center 2xl:gap-2.5">
                              <StockStepper product={p} onStockDelta={onStockDelta} />
                              <StockBadge stock={p.stock} />
                            </div>
                          </td>
                        </>
                      )}
                      <td className={`${FROZEN_RIGHT} whitespace-nowrap py-2.5 pl-3 pr-5 text-right ${dirty ? 'bg-amber-50' : 'bg-white group-hover:bg-slate-50'}`}>
                        <div className="inline-flex items-center gap-1.5">
                          {!isPricing && <QuickStockActions product={p} handlers={handlers} labels={labels} />}
                          {dirty && (
                            <RowSaveButtons
                              onSave={() => saveRows([p])}
                              onUndo={() => dropDrafts([p.id])}
                              canSave={invalidFields(draftOf(p)).size === 0}
                              labels={saveLabels}
                            />
                          )}
                          <RowActions product={p} handlers={handlers} labels={labels} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Card list (phones, tablets and laptops where the sidebar leaves too little room for the table) */}
          <ul className="divide-y divide-slate-100 lg:hidden">
            {filteredProducts.map((p) => {
              const dirty = isPricing && isDirty(p);
              const shown = isPricing ? withDraft(p, draftOf(p)) : p;
              const profit = getUnitNetProfit(shown);
              const discount = discountOf(shown);
              const inputs = isPricing ? renderPriceInputs(p, 'card') : null;
              return (
                <li
                  key={p.id}
                  className={`space-y-3 px-4 py-3.5 sm:px-5 ${dirty ? 'bg-amber-50/40' : ''} ${
                    inputs ? '' : 'md:flex md:items-center md:gap-6 md:space-y-0'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3 md:flex-1">
                    <ProductThumb product={p} onZoomImage={onZoomImage} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <FeaturedToggle product={p} onToggleFeatured={onToggleFeatured} />
                          <span className="wrap-anywhere font-medium text-slate-900">{p.name}</span>
                        </div>
                        {inputs ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5" title={stockHint}>
                            <Lock className="h-3 w-3 text-slate-400" />
                            <span className="text-xs font-semibold tabular-nums text-slate-600">{p.stock}</span>
                            <StockBadge stock={p.stock} />
                          </span>
                        ) : (
                          <StockBadge stock={p.stock} />
                        )}
                      </div>
                      {inputs ? (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span>{p.categoryName}</span>
                          <ProfitLine profit={profit} />
                          {discount > 0 && <span className="font-medium text-emerald-600">{fill(t.admin.products.percentOff, { n: discount })}</span>}
                        </div>
                      ) : (
                        <>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {fill(t.admin.products.categoryCost, { category: p.categoryName, cost: p.costPriceCNY ?? 0 })}
                          </div>
                          <div className="mt-1 flex items-baseline gap-2" title={priceHint}>
                            <Lock className="h-3 w-3 shrink-0 self-center text-slate-400" />
                            <span className="font-semibold tabular-nums text-slate-700">{formatTaka(p.priceBDT)}</span>
                            {discount > 0 && (
                              <span className="text-xs tabular-nums text-slate-400 line-through">
                                {formatTaka(p.originalPriceBDT ?? 0)}
                              </span>
                            )}
                            <ProfitLine profit={profit} />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  {inputs ? (
                    <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
                      <div className="grid flex-1 grid-cols-3 gap-2 sm:max-w-md">
                        {inputs.cost}
                        {inputs.price}
                        {inputs.original}
                      </div>
                      <div className="ml-auto flex items-center gap-1.5">
                        {dirty && (
                          <RowSaveButtons
                            onSave={() => saveRows([p])}
                            onUndo={() => dropDrafts([p.id])}
                            canSave={invalidFields(draftOf(p)).size === 0}
                            labels={saveLabels}
                          />
                        )}
                        <RowActions product={p} handlers={handlers} labels={labels} />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 md:shrink-0 md:flex-nowrap md:justify-end">
                      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
                        <StockStepper product={p} onStockDelta={onStockDelta} />
                        <QuickStockActions product={p} handlers={handlers} labels={labels} />
                      </div>
                      <RowActions product={p} handlers={handlers} labels={labels} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
