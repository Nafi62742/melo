'use client';

/**
 * Storefront catalogue page (`/shop`) with category tabs, search, price tiers, stock filter, and sorting.
 * Hydrates from seed data first, then switches to localStorage and syncs live products/types from Supabase.
 */

import React, { useState, useMemo, useEffect, useSyncExternalStore } from 'react';
import { INITIAL_PRODUCTS } from '@/core/data/products.data';
import { DEFAULT_PRODUCT_TYPES } from '@/core/data/product-types.data';
import { storeThemeForCategory } from '@/core/utils/store-theme.util';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Product } from '@/core/models/product.model';
import { productService } from '@/core/services/product.service';
import {
  productTypeService,
  PRODUCT_TYPES_UPDATED_EVENT,
} from '@/core/services/product-type.service';
import { ProductCard } from '@/shared/product-card/product-card.component';
import { QuickViewModal } from '@/shared/quick-view-modal/quick-view-modal.component';
import { useI18n } from '@/core/i18n/i18n.context';
import {
  Search,
  Sparkles,
  X,
  RotateCcw,
  ChevronDown,
  ArrowUpDown,
} from 'lucide-react';

const PAGE_SIZE = 12;

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'name';
type PricePreset = 'all' | 'tier1' | 'tier2' | 'tier3';

// During hydration, render exactly what the server rendered (the built-in catalogue).
// After that, switch to this browser's saved copy, which can differ after admin edits.
const emptySubscribe = () => () => {};

/** Renders the filterable product grid, URL-synced category theme, pagination, and quick-view modal. */
export function CatalogFeature() {
  const router = useRouter();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const selectedCategory = searchParams.get('category') || 'all';
  const urlSearch = searchParams.get('search') || '';

  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [storedProducts, setAllProducts] = useState<Product[]>(() =>
    productService.getAllProducts()
  );
  const [storedProductTypes, setProductTypes] = useState(() =>
    productTypeService.getAllProductTypes()
  );
  const allProducts = isHydrated ? storedProducts : INITIAL_PRODUCTS;
  const productTypes = isHydrated ? storedProductTypes : DEFAULT_PRODUCT_TYPES;
  const [customSearchQuery, setCustomSearchQuery] = useState<string | null>(null);
  const searchQuery = customSearchQuery !== null ? customSearchQuery : urlSearch;

  // Single unified filter state
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [pricePreset, setPricePreset] = useState<PricePreset>('all');

  // Pagination & Quick View State
  const [pageOffset, setPageOffset] = useState<number>(PAGE_SIZE);
  const [filterKey, setFilterKey] = useState<string>('');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  // Sync data from database and events
  useEffect(() => {
    const refreshTypes = () => {
      setProductTypes([...productTypeService.getAllProductTypes()]);
    };

    void Promise.all([
      productTypeService.syncFromDatabase(),
      productService.syncFromDatabase(),
    ]).then(([remoteTypes, remoteProducts]) => {
      setProductTypes([...remoteTypes]);
      setAllProducts([...remoteProducts]);
    });

    window.addEventListener(PRODUCT_TYPES_UPDATED_EVENT, refreshTypes);
    return () => {
      window.removeEventListener(PRODUCT_TYPES_UPDATED_EVENT, refreshTypes);
    };
  }, []);

  // Compute live dynamic min, max, and price brackets from catalog
  const { catalogMinPrice, catalogMaxPrice, priceBrackets } = useMemo(() => {
    const prices = allProducts
      .map((p) => Number(p.priceBDT))
      .filter((p) => !isNaN(p) && p > 0);

    if (prices.length === 0) {
      return {
        catalogMinPrice: 150,
        catalogMaxPrice: 850,
        priceBrackets: { tier1: 300, tier2: 500 },
      };
    }
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const spread = Math.max(1, max - min);
    const tier1 = Math.round((min + spread * 0.35) / 25) * 25;
    const tier2 = Math.round((min + spread * 0.68) / 25) * 25;

    return {
      catalogMinPrice: min,
      catalogMaxPrice: max,
      priceBrackets: { tier1, tier2 },
    };
  }, [allProducts]);

  // Category change handler
  const handleSelectCategory = (categoryId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (categoryId === 'all') {
      params.delete('category');
    } else {
      params.set('category', categoryId);
    }
    const qs = params.toString();
    router.replace(qs ? `/shop?${qs}` : '/shop', { scroll: false });
  };

  // Build categories list with live counts
  const categories = useMemo(() => {
    return [
      { id: 'all', name: t.catalog.allPieces, count: allProducts.length },
      ...productTypes.map((pt) => ({
        id: pt.slug,
        name: pt.name,
        count: allProducts.filter((p) => p.category === pt.slug).length,
      })),
    ];
  }, [allProducts, productTypes, t.catalog.allPieces]);

  // Determine if ANY filter is modified from default
  const isAnyFilterActive =
    selectedCategory !== 'all' ||
    searchQuery.trim() !== '' ||
    inStockOnly ||
    pricePreset !== 'all' ||
    sortBy !== 'featured';

  const activeFilterCount =
    (selectedCategory !== 'all' ? 1 : 0) +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (pricePreset !== 'all' ? 1 : 0) +
    (sortBy !== 'featured' ? 1 : 0);

  // The ONE unified reset function
  const handleResetFilters = () => {
    setCustomSearchQuery('');
    setInStockOnly(false);
    setPricePreset('all');
    setSortBy('featured');
    router.replace('/shop', { scroll: false });
  };

  // Derive current filter key for zero-effect pagination reset
  const currentFilterKey = `${selectedCategory}-${searchQuery}-${inStockOnly}-${pricePreset}-${sortBy}`;
  const visibleCount = currentFilterKey !== filterKey ? PAGE_SIZE : pageOffset;

  // Filter and Sort Products
  const filteredProducts = useMemo(() => {
    let list = [...allProducts];

    // 1. Category
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.category === selectedCategory);
    }

    // 2. Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags?.some((t) => t.toLowerCase().includes(q))
      );
    }

    // 3. In Stock Only
    if (inStockOnly) {
      list = list.filter((p) => Number(p.stock ?? 0) > 0);
    }

    // 4. Dynamic Price
    if (pricePreset === 'tier1') {
      list = list.filter((p) => p.priceBDT <= priceBrackets.tier1);
    } else if (pricePreset === 'tier2') {
      list = list.filter(
        (p) => p.priceBDT > priceBrackets.tier1 && p.priceBDT <= priceBrackets.tier2
      );
    } else if (pricePreset === 'tier3') {
      list = list.filter((p) => p.priceBDT > priceBrackets.tier2);
    }

    // 5. Sorting
    switch (sortBy) {
      case 'price-asc':
        return [...list].sort((a, b) => a.priceBDT - b.priceBDT);
      case 'price-desc':
        return [...list].sort((a, b) => b.priceBDT - a.priceBDT);
      case 'name':
        return [...list].sort((a, b) => a.name.localeCompare(b.name));
      case 'featured':
      default:
        return [...list].sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0));
    }
  }, [allProducts, selectedCategory, searchQuery, inStockOnly, pricePreset, priceBrackets, sortBy]);

  const displayedProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  const hasMore = visibleCount < filteredProducts.length;

  const handleLoadMore = () => {
    setFilterKey(currentFilterKey);
    setPageOffset(() => {
      const base = currentFilterKey !== filterKey ? PAGE_SIZE : pageOffset;
      return Math.min(base + PAGE_SIZE, filteredProducts.length);
    });
  };

  return (
    <div className="pb-20" data-store-theme={storeThemeForCategory(selectedCategory)}>
      {/* Editorial Header Banner */}
      <div className="relative overflow-hidden bg-muted/70 border-b border-line py-7 sm:py-12 mb-5 sm:mb-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 h-64 w-64 rounded-full bg-accent-soft/40 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <div className="eyebrow mb-2">
            <Link href="/" className="hover:underline">
              {t.nav.home}
            </Link>
            <span className="mx-2">/</span>
            <span>{t.catalog.breadcrumb}</span>
          </div>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-normal text-ink">
            {t.catalog.title}
          </h1>
          <p className="mt-2.5 text-[13px] sm:text-sm text-ink-muted max-w-lg mx-auto leading-relaxed">
            {t.catalog.subtitle}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* ========================================================================= */}
        {/* 1. CATEGORY NAVIGATION TABS (LUXURY HORIZONTAL PILLS)                     */}
        {/* ========================================================================= */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none mb-4 -mx-4 px-4 sm:mx-0 sm:px-0">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              aria-pressed={selectedCategory === cat.id}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === cat.id
                  ? 'border-brand bg-brand text-canvas shadow-sm'
                  : 'border-line bg-white text-ink-muted hover:border-brand hover:text-ink'
              }`}
            >
              {cat.name}
              <span
                className={`rounded px-1.5 text-[11px] tabular-nums ${
                  selectedCategory === cat.id ? 'bg-white/15 text-canvas' : 'bg-muted text-ink-muted'
                }`}
              >
                {cat.count}
              </span>
            </button>
          ))}
        </div>

        {/* ========================================================================= */}
        {/* 2. PROPER REFINEMENT TOOLBAR (SPACIOUS, UN-CRAMPED, NO CUTOFFS)           */}
        {/* ========================================================================= */}
        <div className="rounded-lg bg-white border border-line p-3 sm:p-4 mb-5 sm:mb-6 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Left Controls: Search, Price, In Stock */}
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {/* Search Box */}
              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  placeholder={t.catalog.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setCustomSearchQuery(e.target.value)}
                  className="w-full rounded-md border border-line-strong bg-white pl-9 pr-7 py-2 text-[13px] text-ink placeholder-ink-subtle focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
                <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-ink-muted" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setCustomSearchQuery('')}
                    className="absolute right-2.5 top-2 text-ink-subtle hover:text-ink p-0.5 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Dynamic Price Range Selector */}
              <div className="relative min-w-0 flex-1 sm:min-w-[210px] sm:flex-initial">
                <select
                  value={pricePreset}
                  onChange={(e) => setPricePreset(e.target.value as PricePreset)}
                  className="w-full appearance-none rounded-md border border-line-strong bg-white px-3 py-2 pr-8 text-[13px] font-medium text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition cursor-pointer"
                >
                  <option value="all">
                    {t.catalog.priceAll} (৳{catalogMinPrice} – ৳{catalogMaxPrice})
                  </option>
                  <option value="tier1">{t.catalog.priceUnder} ৳{priceBrackets.tier1}</option>
                  <option value="tier2">
                    {t.catalog.priceBetween} ৳{priceBrackets.tier1} – ৳{priceBrackets.tier2}
                  </option>
                  <option value="tier3">{t.catalog.priceAbove} ৳{priceBrackets.tier2}</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 w-3.5 h-3.5 text-accent-strong" />
              </div>

              {/* In Stock Only Pill Switch */}
              <button
                type="button"
                onClick={() => setInStockOnly((prev) => !prev)}
                aria-pressed={inStockOnly}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-medium border transition cursor-pointer ${
                  inStockOnly
                    ? 'border-accent-strong bg-brand text-canvas'
                    : 'border-line-strong bg-white text-ink-muted hover:border-brand'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    inStockOnly ? 'bg-emerald-400' : 'bg-line-strong'
                  }`}
                />
                <span className="whitespace-nowrap">{t.catalog.inStockOnly}</span>
              </button>
            </div>

            {/* Right Controls: Sort & The ONE Reset Button */}
            <div className="flex items-center gap-2.5 shrink-0 justify-between sm:justify-end border-t lg:border-t-0 pt-2 lg:pt-0 border-muted">
              {/* Sort Dropdown */}
              <div className="relative min-w-[165px]">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="w-full appearance-none rounded-md border border-line-strong bg-white pl-8 pr-8 py-2 text-[13px] font-medium text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition cursor-pointer"
                >
                  <option value="featured">{t.catalog.sortBy}: {t.catalog.sortFeatured}</option>
                  <option value="price-asc">{t.catalog.sortPriceAsc}</option>
                  <option value="price-desc">{t.catalog.sortPriceDesc}</option>
                  <option value="name">{t.catalog.sortName}</option>
                </select>
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-2.5 w-3.5 h-3.5 text-accent-strong" />
                <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 w-3.5 h-3.5 text-accent-strong" />
              </div>

              {/* The ONE Reset Button */}
              {isAnyFilterActive && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-semibold text-accent-strong hover:text-ink bg-canvas hover:bg-muted border border-accent transition cursor-pointer"
                  title="Reset all filters"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.catalog.resetFilters} ({activeFilterCount})</span>
                </button>
              )}
            </div>
          </div>

          {/* Clean Results Count */}
          <div className="mt-3 pt-2.5 border-t border-muted flex items-center justify-between text-xs text-ink-muted">
            <div>
              {t.catalog.showing} <span className="font-semibold text-ink">{filteredProducts.length}</span> {t.catalog.pieces}
              {selectedCategory !== 'all' && (
                <span> &bull; <span className="text-accent-strong font-medium">{categories.find((c) => c.id === selectedCategory)?.name}</span></span>
              )}
            </div>
            {isAnyFilterActive && (
              <span className="text-[11px] font-semibold text-accent-strong">
                {t.catalog.activeFilters}
              </span>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* PRODUCTS GRID OR ZERO STATE                                               */}
        {/* ========================================================================= */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong bg-white p-10 sm:p-14 text-center my-8">
            <Sparkles className="mx-auto h-7 w-7 text-accent mb-3" />
            <h3 className="font-serif-display text-2xl text-ink">
              {t.catalog.noResultsTitle}
            </h3>
            <p className="mt-1.5 text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
              {t.catalog.noResultsDesc}
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-5 boutique-btn-primary px-5 py-2.5 cursor-pointer inline-flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.catalog.resetFilters}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
              {displayedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={setQuickViewProduct}
                />
              ))}
            </div>

            {/* Pagination & Load More Section */}
            {hasMore ? (
              <div className="mt-12 text-center flex flex-col items-center">
                <div className="text-xs text-ink-muted mb-2 font-medium">
                  {t.catalog.showing} {displayedProducts.length} {t.catalog.of} {filteredProducts.length} {t.catalog.pieces}
                </div>
                <div className="w-48 h-1 bg-line rounded-full overflow-hidden mb-5">
                  <div
                    className="h-full bg-accent-strong transition-all duration-300"
                    style={{
                      width: `${(displayedProducts.length / filteredProducts.length) * 100}%`,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="boutique-btn-outline px-8 py-3 cursor-pointer"
                >
                  {t.catalog.loadMore}
                </button>
              </div>
            ) : filteredProducts.length > PAGE_SIZE ? (
              <div className="mt-12 text-center text-xs text-ink-muted font-serif-display italic border-t border-muted pt-6">
                {t.catalog.allLoaded}
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Quick View Modal */}
      {quickViewProduct && (
        <QuickViewModal
          product={quickViewProduct}
          isOpen={Boolean(quickViewProduct)}
          onClose={() => setQuickViewProduct(null)}
        />
      )}
    </div>
  );
}
