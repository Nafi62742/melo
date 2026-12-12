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

  const currentCategoryName =
    selectedCategory === 'all' ? t.catalog.title : categories.find((c) => c.id === selectedCategory)?.name || t.catalog.title;
  const fieldClass =
    'w-full appearance-none rounded-md border border-line-strong bg-white py-2.5 text-[13px] font-medium text-ink transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 cursor-pointer';

  return (
    <div className="pb-20" data-store-theme={storeThemeForCategory(selectedCategory)}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="pt-5 pb-5 sm:pt-8 sm:pb-6">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs text-ink-subtle">
            <Link href="/" className="hover:text-ink">
              {t.nav.home}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink-muted" aria-current="page">
              {t.catalog.breadcrumb}
            </span>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h1 className="font-serif-display text-3xl text-ink sm:text-4xl">{currentCategoryName}</h1>
            <p className="max-w-md text-[13px] leading-relaxed text-ink-muted sm:text-right">{t.catalog.subtitle}</p>
          </div>
        </header>

        {/* Category switcher (scrolls sideways on phones) */}
        <div className="-mx-4 mb-3 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
          <div className="inline-flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Category">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                aria-pressed={selectedCategory === cat.id}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-2 text-[13px] font-semibold transition cursor-pointer ${
                  selectedCategory === cat.id ? 'bg-brand text-canvas shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {cat.name}
                <span className={`text-[11px] tabular-nums ${selectedCategory === cat.id ? 'text-canvas/70' : 'text-ink-subtle'}`}>
                  {cat.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Filters: search on its own row on phones, then price / stock / sort */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-line bg-white p-2.5 sm:p-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-center">
          <div className="relative col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              placeholder={t.catalog.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setCustomSearchQuery(e.target.value)}
              aria-label={t.catalog.searchPlaceholder}
              className="w-full rounded-md border border-line-strong bg-white py-2.5 pl-9 pr-8 text-[13px] text-ink placeholder-ink-subtle transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setCustomSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-subtle hover:text-ink cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative col-span-2 lg:col-span-1 lg:min-w-[200px]">
            <select
              value={pricePreset}
              onChange={(e) => setPricePreset(e.target.value as PricePreset)}
              aria-label="Price"
              className={`${fieldClass} pl-3 pr-8`}
            >
              <option value="all">
                {t.catalog.priceAll} (৳{catalogMinPrice} – ৳{catalogMaxPrice})
              </option>
              <option value="tier1">
                {t.catalog.priceUnder} ৳{priceBrackets.tier1}
              </option>
              <option value="tier2">
                {t.catalog.priceBetween} ৳{priceBrackets.tier1} – ৳{priceBrackets.tier2}
              </option>
              <option value="tier3">
                {t.catalog.priceAbove} ৳{priceBrackets.tier2}
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          </div>

          <div className="relative lg:min-w-[170px]">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label={t.catalog.sortBy}
              className={`${fieldClass} pl-8 pr-8`}
            >
              <option value="featured">
                {t.catalog.sortFeatured}
              </option>
              <option value="price-asc">{t.catalog.sortPriceAsc}</option>
              <option value="price-desc">{t.catalog.sortPriceDesc}</option>
              <option value="name">{t.catalog.sortName}</option>
            </select>
            <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          </div>

          <button
            type="button"
            onClick={() => setInStockOnly((prev) => !prev)}
            aria-pressed={inStockOnly}
            className={`inline-flex items-center justify-center gap-2 rounded-md border px-3.5 py-2.5 text-[13px] font-medium transition cursor-pointer ${
              inStockOnly ? 'border-brand bg-brand text-canvas' : 'border-line-strong bg-white text-ink-muted hover:border-brand'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${inStockOnly ? 'bg-emerald-400' : 'bg-line-strong'}`} />
            <span className="whitespace-nowrap">{t.catalog.inStockOnly}</span>
          </button>
        </div>

        {/* Result count; the reset sits here unless the empty state already offers it */}
        <div className="mb-5 flex min-h-8 flex-wrap items-center justify-between gap-2 text-xs text-ink-muted sm:mb-6">
          <span>
            {t.catalog.showing} <span className="font-semibold text-ink">{filteredProducts.length}</span> {t.catalog.pieces}
          </span>
          {isAnyFilterActive && filteredProducts.length > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold text-accent-strong transition hover:bg-muted hover:text-ink cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.catalog.resetFilters} ({activeFilterCount})
            </button>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="my-8 rounded-xl border border-dashed border-line-strong bg-white p-10 text-center sm:p-14">
            <Sparkles className="mx-auto mb-3 h-7 w-7 text-accent" />
            <h2 className="font-serif-display text-2xl text-ink">{t.catalog.noResultsTitle}</h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">{t.catalog.noResultsDesc}</p>
            {isAnyFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 inline-flex items-center gap-2 boutique-btn-primary px-5 py-2.5 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.catalog.resetFilters}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10">
              {displayedProducts.map((product) => (
                <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
              ))}
            </div>

            {hasMore ? (
              <div className="mt-12 flex flex-col items-center text-center">
                <div className="mb-2 text-xs font-medium text-ink-muted">
                  {t.catalog.showing} {displayedProducts.length} {t.catalog.of} {filteredProducts.length} {t.catalog.pieces}
                </div>
                <div className="mb-5 h-1 w-48 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full bg-accent-strong transition-all duration-300"
                    style={{ width: `${(displayedProducts.length / filteredProducts.length) * 100}%` }}
                  />
                </div>
                <button type="button" onClick={handleLoadMore} className="boutique-btn-outline px-8 py-3 cursor-pointer">
                  {t.catalog.loadMore}
                </button>
              </div>
            ) : filteredProducts.length > PAGE_SIZE ? (
              <div className="mt-12 border-t border-line pt-6 text-center text-xs text-ink-muted">{t.catalog.allLoaded}</div>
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
