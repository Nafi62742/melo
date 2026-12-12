'use client';

/**
 * Storefront homepage (`/`) featuring editable hero showcase, category cards, curated tabs, and new arrivals.
 * Hydrates from seed data first, then syncs products, categories, and hero content from Supabase/localStorage.
 */

import React, { useEffect, useState, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { StoreContent } from '@/core/models/store-content.model';
import { productService, PRODUCTS_UPDATED_EVENT } from '@/core/services/product.service';
import {
  productTypeService,
  PRODUCT_TYPES_UPDATED_EVENT,
} from '@/core/services/product-type.service';
import {
  storeContentService,
  STORE_CONTENT_UPDATED_EVENT,
} from '@/core/services/store-content.service';
import { INITIAL_CATEGORIES } from '@/core/data/categories.data';
import { INITIAL_PRODUCTS } from '@/core/data/products.data';
import { DEFAULT_PRODUCT_TYPES } from '@/core/data/product-types.data';
import { DEFAULT_STORE_CONTENT } from '@/core/data/store-content.data';
import { ProductCard } from '@/shared/product-card/product-card.component';
import { QuickViewModal } from '@/shared/quick-view-modal/quick-view-modal.component';
import { useI18n } from '@/core/i18n/i18n.context';
import { initRevealObserver } from '@/core/utils/reveal.util';
import { storeThemeForCategory } from '@/core/utils/store-theme.util';
import { Sparkles, ArrowRight, ShieldCheck, Truck, Heart, Gem } from 'lucide-react';

interface DisplayCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  itemCount: number;
  imageUrl?: string;
}

// During hydration, render exactly what the server rendered (the built-in catalogue).
// After that, switch to this browser's saved copy, which can differ after admin edits.
const emptySubscribe = () => () => {};

/** Renders the landing page sections, scroll-reveal observer, and quick-view modal. */
export function HomeFeature() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<string>('all');
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [storedProducts, setAllProducts] = useState<Product[]>(() => productService.getAllProducts());
  const [storedProductTypes, setProductTypes] = useState<ProductType[]>(() =>
    productTypeService.getAllProductTypes()
  );
  const [storedContent, setStoreContent] = useState<StoreContent>(() =>
    storeContentService.getStoreContent()
  );
  const allProducts = isHydrated ? storedProducts : INITIAL_PRODUCTS;
  const productTypes = isHydrated ? storedProductTypes : DEFAULT_PRODUCT_TYPES;
  const storeContent = isHydrated ? storedContent : DEFAULT_STORE_CONTENT;
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  useEffect(() => {
    void productService.syncFromDatabase().then((remote) => {
      setAllProducts([...remote]);
    });
    void storeContentService.syncFromDatabase().then((remote) => {
      setStoreContent({ ...remote });
    });

    const handleProductsUpdate = () => {
      setAllProducts([...productService.getAllProducts()]);
    };
    const handleProductTypesUpdate = () => {
      setProductTypes([...productTypeService.getAllProductTypes()]);
    };
    const handleStoreContentUpdate = () => {
      setStoreContent({ ...storeContentService.getStoreContent() });
    };

    window.addEventListener(PRODUCTS_UPDATED_EVENT, handleProductsUpdate);
    window.addEventListener(PRODUCT_TYPES_UPDATED_EVENT, handleProductTypesUpdate);
    window.addEventListener(STORE_CONTENT_UPDATED_EVENT, handleStoreContentUpdate);

    return () => {
      window.removeEventListener(PRODUCTS_UPDATED_EVENT, handleProductsUpdate);
      window.removeEventListener(PRODUCT_TYPES_UPDATED_EVENT, handleProductTypesUpdate);
      window.removeEventListener(STORE_CONTENT_UPDATED_EVENT, handleStoreContentUpdate);
    };
  }, []);

  const hero = storeContent.hero;

  const heroPrimaryProduct = useMemo(
    () =>
      allProducts.find((p) => p.slug === hero.primaryProductSlug) ||
      allProducts.find((p) => p.slug === 'earring-wreath-flowers') ||
      allProducts.find((p) => p.isFeatured) ||
      allProducts[0],
    [allProducts, hero.primaryProductSlug]
  );

  const heroSecondaryProduct = useMemo(
    () =>
      allProducts.find((p) => p.slug === hero.secondaryProductSlug) ||
      allProducts.find((p) => p.slug === 'ring-j008-gold') ||
      allProducts.find((p) => p.category === 'rings') ||
      allProducts[1],
    [allProducts, hero.secondaryProductSlug]
  );

  const newArrivals = useMemo(
    () => allProducts.filter((p) => p.isNew).slice(0, 4),
    [allProducts]
  );

  const curatedProducts = useMemo(() => {
    if (activeTab === 'all') {
      return allProducts.filter((p) => p.isFeatured).slice(0, 8);
    }
    return allProducts.filter((p) => p.category === activeTab).slice(0, 8);
  }, [activeTab, allProducts]);

  const displayCategories: DisplayCategory[] = useMemo(() => {
    if (productTypes.length === 0) {
      return INITIAL_CATEGORIES.map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        itemCount: allProducts.filter((p) => p.category === cat.slug).length,
        imageUrl: cat.imageUrl,
      }));
    }
    return productTypes.map((pt: ProductType) => {
      const matchingInitial = INITIAL_CATEGORIES.find((c) => c.slug === pt.slug);
      const count = allProducts.filter((p) => p.category === pt.slug).length;
      const fallbackImage =
        allProducts.find((p) => p.category === pt.slug)?.imageUrl ||
        '/products/earrings/Wreath%20Flowers.webp';
      return {
        id: pt.slug,
        name: pt.name,
        slug: pt.slug,
        description:
          pt.description ||
          matchingInitial?.description ||
          `Explore our handpicked ${pt.name.toLowerCase()} collection.`,
        itemCount: count,
        imageUrl: matchingInitial?.imageUrl || fallbackImage,
      };
    });
  }, [productTypes, allProducts]);

  const filterTabs = useMemo(() => {
    const tabs: Array<{ id: string; label: string }> = [{ id: 'all', label: 'Featured' }];
    for (const pt of productTypes) {
      tabs.push({ id: pt.slug, label: pt.name });
    }
    return tabs;
  }, [productTypes]);

  useEffect(() => {
    const observer = initRevealObserver();
    return () => observer?.disconnect();
  }, [activeTab]);

  return (
    <div className="flex flex-col pb-20" data-store-theme={storeThemeForCategory(activeTab)}>
      {/* 1. Asymmetric Split Editorial Hero (Wix Studio + Blingg 04 + Deweler Fusion) */}
      <section className="relative overflow-hidden bg-gradient-to-b from-muted/80 via-canvas to-canvas pt-6 pb-14 md:pt-14 md:pb-24">
        {/* Soft background shapes */}
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-24 h-[28rem] w-[28rem] rounded-full bg-accent-soft/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-40 bottom-0 h-72 w-72 rounded-full bg-muted blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Editorial Typography & CTAs */}
            <div className="lg:col-span-7 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] aurora-badge mb-5 lg:mb-6 reveal">
                <Sparkles className="w-3.5 h-3.5 text-accent-strong" />
                <span>{hero.badge || t.hero.badge}</span>
              </div>

              <h1 className="font-serif-display text-[2.5rem] sm:text-6xl lg:text-[4.25rem] font-normal tracking-tight text-ink leading-[1.04] reveal delay-1">
                {hero.titleLine1 || 'Where Little Wonders'}{' '}
                <span className="italic font-light text-accent-strong block sm:inline">
                  {hero.titleHighlight || 'Light Up.'}
                </span>
              </h1>

              <p className="mt-5 lg:mt-6 text-[15px] sm:text-base text-ink-muted max-w-xl leading-relaxed reveal delay-2">
                {hero.subtitle || t.hero.subheading}
              </p>

              {/* Dual Boutique CTAs */}
              <div className="mt-7 lg:mt-8 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center reveal delay-3">
                <Link
                  href={hero.primaryCtaLink || '/shop'}
                  className="group inline-flex items-center justify-center gap-2.5 boutique-btn-primary px-5 sm:px-7 py-3.5"
                >
                  <span>{hero.primaryCtaText || t.hero.shopNow}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </Link>

                <Link
                  href={hero.secondaryCtaLink || '/shop?category=earrings'}
                  className="inline-flex items-center justify-center gap-2 boutique-btn-outline px-5 sm:px-7 py-3.5"
                >
                  <span>{hero.secondaryCtaText || 'Browse categories'}</span>
                </Link>
              </div>

              {/* Architectural Trust Metrics */}
              <div className="mt-8 pt-6 lg:mt-12 lg:pt-8 border-t border-line grid grid-cols-3 gap-4 max-w-lg reveal delay-4">
                {hero.trustMetrics.map((metric, idx) => (
                  <div key={idx} className={idx > 0 ? 'border-l border-line pl-4' : ''}>
                    <div className="font-serif-display text-2xl sm:text-3xl font-medium text-ink">
                      {metric.value === '54+' ? `${allProducts.length}+` : metric.value}
                    </div>
                    <div className="text-[11px] sm:text-xs text-ink-muted mt-1">
                      {metric.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Arch-Masked Hero Showcase & Overlapping Miniature Card */}
            {/* On mobile the product comes first, so it is visible without scrolling */}
            <div className="order-first lg:order-none lg:col-span-5 relative flex justify-center lg:justify-end reveal delay-2">
              <div className="relative w-full max-w-[19rem] sm:max-w-sm lg:max-w-md">
                {/* Offset accent panel behind the image */}
                <div aria-hidden="true" className="absolute inset-0 translate-x-3 translate-y-3 rounded-xl bg-accent-soft/60 lg:translate-x-5 lg:translate-y-5" />

                {/* Featured product */}
                <Link
                  href={heroPrimaryProduct ? `/product/${heroPrimaryProduct.slug}` : '/shop'}
                  className="group relative block aspect-[4/5] w-full overflow-hidden rounded-xl bg-muted shadow-[0_30px_60px_-24px_color-mix(in_srgb,var(--store-ink)_45%,transparent)]"
                >
                  <SafeImage
                    src={heroPrimaryProduct?.imageUrl || '/products/earrings/Wreath%20Flowers.webp'}
                    alt={
                      heroPrimaryProduct
                        ? `${heroPrimaryProduct.name} — ${heroPrimaryProduct.categoryName}`
                        : 'Wreath Flowers — French Light Luxury Ear Clip'
                    }
                    fill
                    loading="eager"
                    fetchPriority="high"
                    sizes="(max-width: 1024px) 90vw, 420px"
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-night/5 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 flex items-end justify-between gap-3 text-canvas">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-soft block">
                        {hero.primaryProductBadge || 'Signature Piece'}
                      </span>
                      <span className="block truncate font-serif-display text-xl sm:text-2xl">
                        {heroPrimaryProduct?.name || 'Wreath Flowers Ear Clip'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-canvas px-2.5 py-1 text-xs font-semibold text-ink shadow-sm">
                      {heroPrimaryProduct?.originalPriceBDT &&
                        heroPrimaryProduct.originalPriceBDT > heroPrimaryProduct.priceBDT && (
                          <span className="text-[10px] line-through text-ink-muted font-normal">
                            ৳{heroPrimaryProduct.originalPriceBDT.toLocaleString()}
                          </span>
                        )}
                      <span>
                        ৳{(heroPrimaryProduct?.priceBDT ?? 236).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </Link>

                {/* Floating Secondary Editorial Card (Bottom-Left Overlap) */}
                <Link
                  href={heroSecondaryProduct ? `/product/${heroSecondaryProduct.slug}` : '/shop'}
                  className="hidden sm:flex items-center gap-3.5 absolute top-10 -left-8 rounded-lg bg-white/95 backdrop-blur-md border border-line p-2.5 shadow-xl hover:border-accent hover:-translate-y-0.5 transition-all max-w-[250px]"
                >
                  <div className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-md bg-muted">
                    <SafeImage
                      src={heroSecondaryProduct?.imageUrl || '/products/rings/J008%20gold.webp'}
                      alt={heroSecondaryProduct?.name || 'Minimalist Band - J008 Gold'}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="pr-2">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-accent-strong">
                      {hero.secondaryProductBadge ||
                        heroSecondaryProduct?.categoryName ||
                        '316L Steel'}
                    </div>
                    <div className="text-sm font-medium text-ink line-clamp-1">
                      {heroSecondaryProduct?.name || 'J008 Gold Band'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-xs font-semibold text-ink">
                        ৳{(heroSecondaryProduct?.priceBDT ?? 192).toLocaleString()}
                      </span>
                      {heroSecondaryProduct?.originalPriceBDT &&
                        heroSecondaryProduct.originalPriceBDT > heroSecondaryProduct.priceBDT && (
                          <span className="text-[10px] line-through text-ink-muted font-normal">
                            ৳{heroSecondaryProduct.originalPriceBDT.toLocaleString()}
                          </span>
                        )}
                    </div>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Boutique Editorial Value Strip */}
      <div className="border-y border-line bg-white/70 py-3.5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center sm:justify-between gap-x-6 gap-y-2 text-[11px] sm:text-xs font-medium text-ink-muted">
          {hero.tickerItems.map((item, idx) => (
            <span
              key={idx}
              className={`flex items-center gap-2 ${idx === 1 ? 'hidden md:flex' : ''}`}
            >
              <span className="text-accent">✦</span> {item}
            </span>
          ))}
        </div>
      </div>

      {/* 3. Tall Portrait Category Showcase (Blingg 04 / Jewelix Inspired) */}
      <section id="categories" className="mx-auto max-w-7xl scroll-mt-28 px-4 sm:px-6 lg:px-8 w-full pt-14 md:pt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 md:mb-10 gap-3 reveal">
          <div>
            <span className="eyebrow block mb-2">
              Shop by Department
            </span>
            <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-normal text-ink">
              {t.home.categoriesTitle}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted max-w-md">
            {t.home.categoriesSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5 lg:gap-6">
          {displayCategories.map((cat, idx) => (
            <Link
              key={cat.id}
              href={`/shop?category=${cat.slug}`}
              className={`group relative flex flex-col overflow-hidden rounded-xl bg-white transition-all duration-500 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-18px_color-mix(in_srgb,var(--store-ink)_40%,transparent)] ${
                displayCategories.length % 2 === 1 && idx === displayCategories.length - 1 ? 'col-span-2 md:col-span-1' : ''
              } reveal delay-${idx + 1}`}
            >
              <div
                className={`relative w-full overflow-hidden bg-muted ${
                  displayCategories.length % 2 === 1 && idx === displayCategories.length - 1
                    ? 'aspect-[2/1] md:aspect-[4/5]'
                    : 'aspect-[4/5]'
                }`}
              >
                {cat.imageUrl && (
                  <SafeImage
                    src={cat.imageUrl}
                    alt={cat.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-night/75 via-night/15 to-transparent" />

                {/* Top Right Count Badge */}
                <span className="absolute top-3 right-3 sm:top-4 sm:right-4 rounded bg-canvas/95 px-2 py-0.5 text-[11px] font-semibold text-ink shadow-xs">
                  {cat.itemCount} pieces
                </span>

                {/* Bottom Editorial Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 text-canvas">
                  <h3 className="font-serif-display text-2xl sm:text-3xl">
                    {cat.name}
                  </h3>
                  <p className="mt-1.5 hidden sm:block text-xs text-line/90 line-clamp-2 leading-relaxed">
                    {cat.description}
                  </p>
                  <div className="mt-2 sm:mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-soft group-hover:text-white transition-colors">
                    <span>Explore {cat.name}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Curated Collection with Interactive Category Switcher (Deweler Pattern) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full pt-14 md:pt-24">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-10 gap-6 reveal">
          <div>
            <span className="eyebrow block mb-2">
              Curated Selection
            </span>
            <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-normal text-ink">
              The Curated Collection
            </h2>
          </div>

          {/* Interactive Boutique Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={`rounded-md border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-brand bg-brand text-canvas shadow-sm'
                    : 'border-line bg-white text-ink-muted hover:border-brand hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
          {curatedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickView={setQuickViewProduct}
            />
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link
            href="/shop"
            className="group inline-flex items-center gap-2.5 boutique-btn-outline px-7 py-3"
          >
            <span>View full collection ({allProducts.length} pieces)</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* 5. Editorial Split Storytelling Banner (Jewelix Craftsmanship Section) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full pt-14 md:pt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-line bg-white overflow-hidden">
          {/* Left Visual Column */}
          <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[440px] bg-muted">
            <SafeImage
              src="/products/earrings/Love%20Cross-Link%20all%20with%20transparent%20silicone%20cushion.webp"
              alt="French Ear Clips with Transparent Silicone Cushion"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>

          {/* Right Editorial Narrative Column */}
          <div className="lg:col-span-6 p-8 sm:p-12 lg:p-16 flex flex-col justify-center bg-canvas">
            <div className="eyebrow inline-flex items-center gap-2 mb-3">
              <Gem className="w-3.5 h-3.5" />
              <span>The MELO Ear Clip Craftsmanship</span>
            </div>

            <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-normal text-ink leading-tight">
              All the Elegance.{' '}
              <span className="italic font-light text-accent-strong">Zero Piercing Pain.</span>
            </h2>

            <p className="mt-5 text-xs sm:text-sm text-ink-muted leading-relaxed">
              Every pair of MELO French ear clips comes fitted with an ultra-soft, removable transparent silicone cushion. Whether your ears are unpierced or sensitive to heavy studs, our featherlight clips stay secure from morning coffee to evening celebrations without pinching.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 pt-6 border-t border-line text-xs">
              <div>
                <div className="font-semibold text-ink text-sm">
                  Silicone Cushion Pad
                </div>
                <p className="text-ink-muted mt-1">
                  Distributes pressure evenly for all-day comfort.
                </p>
              </div>
              <div>
                <div className="font-semibold text-ink text-sm">
                  316L Titanium Steel Rings
                </div>
                <p className="text-ink-muted mt-1">
                  Water-resistant, non-tarnish gold &amp; silver finishes.
                </p>
              </div>
            </div>

            <div className="mt-8">
              <Link
                href="/shop?category=earrings"
                className="group inline-flex items-center gap-2.5 boutique-btn-primary px-6 py-3"
              >
                <span>Discover ear clips</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. New Arrivals This Week */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full pt-14 md:pt-24">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4 reveal">
          <div>
            <span className="eyebrow block mb-2">
              Fresh Drops
            </span>
            <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-normal text-ink">
              New Arrivals
            </h2>
          </div>
          <Link
            href="/shop"
            className="group inline-flex items-center gap-1.5 text-sm font-semibold text-ink underline-offset-4 hover:text-accent-strong hover:underline transition"
          >
            <span>Browse all new</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
          {newArrivals.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickView={setQuickViewProduct}
            />
          ))}
        </div>
      </section>

      {/* 7. Dark Espresso Luxury Brand Promise Banner (Deweler Contrast Section) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full pt-14 md:pt-24">
        <div className="rounded-xl bg-night border border-night-line p-7 sm:p-14 lg:p-16 text-canvas relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/15 blur-3xl" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <span className="inline-block rounded-full border border-accent/40 bg-accent/10 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-soft">
                The MELO Guarantee
              </span>
              <h2 className="mt-4 font-serif-display text-3xl sm:text-5xl font-normal tracking-tight text-canvas">
                A Little Something <span className="italic font-light text-accent">For Everyone.</span>
              </h2>
              <p className="mt-4 text-xs sm:text-sm text-ink-subtle leading-relaxed max-w-xl">
                Shopping for jewellery online in Bangladesh should feel effortless and reassuring. Every piece is hand-inspected in Dhaka, packed with protective cushions, and delivered to your doorstep with Cash on Delivery.
              </p>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4 border-t lg:border-t-0 lg:border-l border-night-line pt-6 lg:pt-0 lg:pl-10">
              <div className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/10 ring-1 ring-accent/25"><ShieldCheck className="w-4.5 h-4.5 text-accent" /></span>
                <div>
                  <div className="text-sm font-semibold text-canvas">
                    100% Quality Checked
                  </div>
                  <div className="text-[11px] text-ink-subtle">Hand-inspected before dispatch</div>
                </div>
              </div>
              <div className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/10 ring-1 ring-accent/25"><Truck className="w-4.5 h-4.5 text-accent" /></span>
                <div>
                  <div className="text-sm font-semibold text-canvas">
                    Pathao &amp; Steadfast Courier
                  </div>
                  <div className="text-[11px] text-ink-subtle">Fast doorstep COD nationwide</div>
                </div>
              </div>
              <div className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/10 ring-1 ring-accent/25"><Heart className="w-4.5 h-4.5 text-accent" /></span>
                <div>
                  <div className="text-sm font-semibold text-canvas">
                    Hypoallergenic Comfort
                  </div>
                  <div className="text-[11px] text-ink-subtle">Gentle on sensitive skin &amp; ears</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Luxury Quick View Modal */}
      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
