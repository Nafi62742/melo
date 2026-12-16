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
import { Sparkles, ArrowRight, ShieldCheck, Heart, Gem } from 'lucide-react';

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
  const { t, language } = useI18n();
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

  // The hero text edited in admin is English only. In Bangla, show the translated copy instead,
  // otherwise switching language leaves the first screen (the whole first view on a phone) in English.
  const isBangla = language === 'bn';
  const heroText = {
    badge: isBangla ? t.hero.badge : hero.badge || t.hero.badge,
    titleLine1: isBangla ? t.hero.titleLine1 : hero.titleLine1 || t.hero.titleLine1,
    titleHighlight: isBangla ? t.hero.titleHighlight : hero.titleHighlight || t.hero.titleHighlight,
    subtitle: isBangla ? t.hero.subheading : hero.subtitle || t.hero.subheading,
    primaryCta: isBangla ? t.hero.shopNow : hero.primaryCtaText || t.hero.shopNow,
    secondaryCta: hero.secondaryCtaText ? (isBangla ? t.hero.viewCategories : hero.secondaryCtaText) : '',
    primaryBadge: isBangla ? t.hero.primaryBadge : hero.primaryProductBadge || t.hero.primaryBadge,
    secondaryBadge: isBangla ? t.hero.secondaryBadge : hero.secondaryProductBadge,
  };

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
    const tabs: Array<{ id: string; label: string }> = [{ id: 'all', label: t.catalog.sortFeatured }];
    for (const pt of productTypes) {
      tabs.push({ id: pt.slug, label: pt.name });
    }
    return tabs;
  }, [productTypes, t]);

  useEffect(() => {
    const observer = initRevealObserver();
    return () => observer?.disconnect();
  }, [activeTab]);

  return (
    <div className="flex flex-col pb-20" data-store-theme={storeThemeForCategory(activeTab)}>
      {/* 1. Hero: text panel + featured product (bento). On phones the product comes first. */}
      <section className="mx-auto w-full max-w-7xl px-3 pt-3 sm:px-6 sm:pt-5 lg:px-8">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4">
          {/* Text panel */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-muted p-6 sm:p-10 lg:col-span-7 lg:min-h-[560px] lg:p-14">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent-soft/50 blur-3xl" />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-deep ring-1 ring-line reveal">
                <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                <span>{heroText.badge}</span>
              </div>

              <h1 className="mt-5 font-serif-display text-[2.4rem] leading-[1.02] text-ink sm:text-6xl lg:mt-7 lg:text-[4.5rem] reveal delay-1">
                {heroText.titleLine1}{' '}
                <span className="block text-accent-strong">{heroText.titleHighlight}</span>
              </h1>

              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-muted sm:text-base lg:mt-6 reveal delay-2">
                {heroText.subtitle}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-8 reveal delay-3">
                <Link
                  href={hero.primaryCtaLink || '/shop'}
                  className="group inline-flex items-center justify-center gap-2.5 boutique-btn-primary px-6 py-3.5 sm:px-7"
                >
                  <span>{heroText.primaryCta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                {heroText.secondaryCta && (
                  <Link
                    href={hero.secondaryCtaLink || '/#categories'}
                    className="inline-flex items-center justify-center gap-2 boutique-btn-outline px-6 py-3.5 sm:px-7"
                  >
                    {heroText.secondaryCta}
                  </Link>
                )}
              </div>
            </div>

          </div>

          {/* Featured product + second pick */}
          <div className="order-first flex flex-col gap-3 lg:order-none lg:col-span-5 lg:gap-4 reveal delay-1">
            <Link
              href={heroPrimaryProduct ? `/product/${heroPrimaryProduct.slug}` : '/shop'}
              className="group relative block aspect-[5/4] w-full overflow-hidden rounded-xl bg-muted sm:aspect-[4/3] lg:aspect-auto lg:flex-1"
            >
              <SafeImage
                src={heroPrimaryProduct?.imageUrl || '/products/earrings/Wreath%20Flowers.webp'}
                alt={heroPrimaryProduct ? `${heroPrimaryProduct.name} — ${heroPrimaryProduct.categoryName}` : 'Featured piece'}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 1024px) 100vw, 480px"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-night/0 to-transparent" />
              <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-canvas sm:inset-x-6 sm:bottom-6">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-soft">
                    {heroText.primaryBadge}
                  </span>
                  <span className="mt-0.5 block font-serif-display text-xl sm:text-2xl">
                    {heroPrimaryProduct?.name || 'Wreath Flowers'}
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-sm font-semibold text-ink">
                  {heroPrimaryProduct?.originalPriceBDT && heroPrimaryProduct.originalPriceBDT > heroPrimaryProduct.priceBDT && (
                    <span className="text-[11px] font-normal text-ink-muted line-through">
                      ৳{heroPrimaryProduct.originalPriceBDT.toLocaleString()}
                    </span>
                  )}
                  ৳{(heroPrimaryProduct?.priceBDT ?? 0).toLocaleString()}
                </span>
              </div>
            </Link>

            {heroSecondaryProduct && (
              <Link
                href={`/product/${heroSecondaryProduct.slug}`}
                className="group hidden items-center gap-4 rounded-xl border border-line bg-white p-3 pr-5 transition hover:border-accent sm:flex"
              >
                <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <SafeImage src={heroSecondaryProduct.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-strong">
                    {heroText.secondaryBadge || heroSecondaryProduct.categoryName}
                  </span>
                  <span className="mt-0.5 block font-medium text-ink">{heroSecondaryProduct.name}</span>
                  <span className="mt-0.5 flex items-baseline gap-1.5 text-sm">
                    <span className="font-semibold text-ink">৳{heroSecondaryProduct.priceBDT.toLocaleString()}</span>
                    {heroSecondaryProduct.originalPriceBDT && heroSecondaryProduct.originalPriceBDT > heroSecondaryProduct.priceBDT && (
                      <span className="text-[11px] text-ink-muted line-through">
                        ৳{heroSecondaryProduct.originalPriceBDT.toLocaleString()}
                      </span>
                    )}
                  </span>
                </span>
                <ArrowRight className="h-5 w-5 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-1 group-hover:text-accent-strong" />
              </Link>
            )}
          </div>
        </div>

        {/* Store promises (edited in admin → Homepage, "ticker") */}
        <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-lg border border-line bg-white px-4 py-3 text-xs font-medium text-ink-muted lg:mt-4">
          {hero.tickerItems.map((item, idx) => (
            <li key={idx} className="flex items-center gap-2">
              <span className="text-accent" aria-hidden="true">✦</span>
              {item}
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Categories: a swipe row on phones, a grid from tablets up */}
      <section id="categories" className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pt-14 sm:px-6 md:pt-20 lg:px-8">
        <div className="mb-6 reveal">
          <span className="eyebrow mb-2 block">{t.nav.shopByCategory}</span>
          <h2 className="font-serif-display text-3xl text-ink sm:text-4xl">{t.home.categoriesTitle}</h2>
        </div>

        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0">
          {displayCategories.map((cat) => (
            <li key={cat.id} className="w-[44%] shrink-0 snap-start sm:w-auto">
              <Link
                href={`/shop?category=${cat.slug}`}
                data-theme-scope={storeThemeForCategory(cat.slug)}
                className="group block rounded-xl border border-line bg-white p-2.5 transition hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_18px_36px_-20px_color-mix(in_srgb,var(--store-ink)_35%,transparent)]"
              >
                <span className="relative block aspect-square overflow-hidden rounded-lg bg-muted sm:aspect-[4/3]">
                  {cat.imageUrl && (
                    <SafeImage
                      src={cat.imageUrl}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 45vw, 33vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  )}
                </span>
                <span className="flex items-center justify-between gap-2 px-1.5 pb-1 pt-3">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{cat.name}</span>
                    <span className="block text-xs text-ink-muted">
                      {cat.itemCount} {t.nav.items}
                    </span>
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-ink transition group-hover:bg-brand group-hover:text-canvas">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 3. Curated collection with category tabs (a tab switches the page to that category's colours) */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 md:pt-20 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between reveal">
          <div>
            <span className="eyebrow mb-2 block">{t.home.curatedEyebrow}</span>
            <h2 className="font-serif-display text-3xl text-ink sm:text-4xl">{t.home.curatedTitle}</h2>
          </div>

          <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
            <div className="inline-flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Filter by category">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={activeTab === tab.id}
                  className={`whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === tab.id ? 'bg-brand text-canvas shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10">
          {curatedProducts.map((product) => (
            <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link href="/shop" className="group inline-flex items-center gap-2.5 boutique-btn-outline px-7 py-3">
            <span>
              {t.home.viewAllPieces} ({allProducts.length})
            </span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* 4. Ear clip story */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 md:pt-20 lg:px-8">
        <div className="grid grid-cols-1 overflow-hidden rounded-xl bg-muted lg:grid-cols-2">
          <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-16">
            <div className="eyebrow mb-3 inline-flex items-center gap-2">
              <Gem className="h-3.5 w-3.5" />
              <span>The MELO Ear Clip</span>
            </div>
            <h2 className="font-serif-display text-3xl leading-tight text-ink sm:text-4xl lg:text-5xl">
              All the elegance. <span className="text-accent-strong">Zero piercing pain.</span>
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-ink-muted">
              Every pair of MELO ear clips comes with a soft, removable transparent silicone cushion. Unpierced or
              sensitive ears stay comfortable from morning to night, without pinching.
            </p>

            <ul className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <li className="flex gap-3 rounded-lg bg-white p-4 ring-1 ring-line">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent-strong" />
                <span>
                  <span className="block text-sm font-semibold text-ink">Silicone cushion pad</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">Spreads the pressure for all-day comfort.</span>
                </span>
              </li>
              <li className="flex gap-3 rounded-lg bg-white p-4 ring-1 ring-line">
                <Heart className="mt-0.5 h-5 w-5 shrink-0 text-accent-strong" />
                <span>
                  <span className="block text-sm font-semibold text-ink">316L steel rings</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">Water-resistant, non-tarnish gold and silver.</span>
                </span>
              </li>
            </ul>

            <div className="mt-8">
              <Link
                href="/shop?category=earrings"
                className="group inline-flex items-center gap-2.5 boutique-btn-primary px-6 py-3"
              >
                <span>Discover ear clips</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div className="relative min-h-[300px] p-3 sm:min-h-[440px] lg:p-4">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-lg sm:min-h-[420px]">
              <SafeImage
                src="/products/earrings/Love%20Cross-Link%20all%20with%20transparent%20silicone%20cushion.webp"
                alt="Ear clips with a transparent silicone cushion"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. New arrivals: swipe row on phones, grid from tablets up */}
      {newArrivals.length > 0 && (
        <section className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 md:pt-20 lg:px-8">
          <div className="mb-6 reveal">
            <span className="eyebrow mb-2 block">Fresh Drops</span>
            <h2 className="font-serif-display text-3xl text-ink sm:text-4xl">{t.home.newArrivalsTitle}</h2>
          </div>

          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:gap-6">
            {newArrivals.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onQuickView={setQuickViewProduct}
                className="w-[46%] shrink-0 snap-start sm:w-auto"
              />
            ))}
          </div>
        </section>
      )}

      {/* Quick view */}
      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
