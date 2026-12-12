'use client';

/**
 * Homepage & Hero admin tab for editing showcase pieces, headline copy, CTAs, trust metrics,
 * and announcement ticker via `storeContentService`. Uses the admin palette (follows dark mode).
 */

import React, { useState, useMemo } from 'react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { Product } from '@/core/models/product.model';
import { HeroContent, StoreContent } from '@/core/models/store-content.model';
import { storeContentService } from '@/core/services/store-content.service';
import { useI18n } from '@/core/i18n/i18n.context';
import { adminTheme } from '../admin.palette';
import {
  Save,
  RotateCcw,
  Layers,
  Type,
  Link2,
  CheckCircle2,
  ShieldCheck,
  Star,
} from 'lucide-react';

interface AdminHomepageTabProps {
  products: Product[];
  onNotify: (msg: string) => void;
}

/** Form and live previews for updating or resetting the homepage hero configuration. */
export function AdminHomepageTab({ products, onNotify }: AdminHomepageTabProps) {
  const { t } = useI18n();
  const [storeContent, setStoreContent] = useState<StoreContent>(() =>
    storeContentService.getStoreContent()
  );
  const [heroForm, setHeroForm] = useState<HeroContent>(() => storeContent.hero);
  const [isSaved, setIsSaved] = useState(false);

  // Lookup the currently selected hero products for live preview
  const primarySelectedProduct = useMemo(
    () =>
      products.find((p) => p.slug === heroForm.primaryProductSlug) ||
      products[0] ||
      null,
    [products, heroForm.primaryProductSlug]
  );

  const secondarySelectedProduct = useMemo(
    () =>
      products.find((p) => p.slug === heroForm.secondaryProductSlug) ||
      products[1] ||
      null,
    [products, heroForm.secondaryProductSlug]
  );

  const handleSave = () => {
    const updated = storeContentService.updateHeroContent(heroForm);
    setStoreContent(updated);
    setIsSaved(true);
    onNotify('Homepage & Hero content updated successfully!');
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleReset = () => {
    if (
      !window.confirm(
        'Are you sure you want to reset all Hero & Homepage texts to defaults?'
      )
    ) {
      return;
    }
    const reset = storeContentService.resetToDefaults();
    setStoreContent(reset);
    setHeroForm(reset.hero);
    onNotify('Homepage content reset to defaults.');
  };

  return (
    <div className="space-y-6">
      {/* The page's only Save / Reset buttons; stays visible while the form scrolls */}
      <div className="sticky top-16 z-10 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:top-0">
        <p className="text-sm text-slate-500">{t.admin.homepageTab.subtitle}</p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" onClick={handleReset} className={adminTheme.button.secondary}>
            <RotateCcw className="h-4 w-4" />
            <span>{t.admin.homepageTab.reset}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={isSaved ? adminTheme.button.success : adminTheme.button.primary}
          >
            {isSaved ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{isSaved ? t.admin.homepageTab.saved : t.admin.homepageTab.saveChanges}</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: HERO FEATURED PRODUCTS SHOWCASE */}
      <div className="border border-slate-200 bg-white p-6 shadow-xs rounded-xl space-y-6">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Star className="w-4 h-4 text-amber-600" />
          <h3 className="text-lg font-semibold text-slate-900">
            {t.admin.homepageTab.sec1Title}
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          {t.admin.homepageTab.sec1Sub}
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card A: Primary Showcase (Arch Frame) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {t.admin.homepageTab.primaryArch}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-amber-600 font-semibold">
                Large Arch Frame
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.selectProduct}
              </label>
              <select
                value={heroForm.primaryProductSlug}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, primaryProductSlug: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.slug}>
                    [{p.category.toUpperCase()}] {p.name} — ৳{p.priceBDT} (Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.badgeLabel}
              </label>
              <input
                type="text"
                value={heroForm.primaryProductBadge}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, primaryProductBadge: e.target.value })
                }
                placeholder="Signature Piece"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            {/* Live Preview Card */}
            {primarySelectedProduct && (
              <div className="pt-3 border-t border-slate-200 flex items-center gap-3">
                <div className="relative h-16 w-14 flex-shrink-0 overflow-hidden bg-white border border-slate-200">
                  <SafeImage
                    src={primarySelectedProduct.imageUrl}
                    alt={primarySelectedProduct.name}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <div className="text-xs">
                  <span className="inline-block bg-slate-900 text-white px-2 py-0.5 text-[9px] uppercase tracking-wider font-semibold mb-1">
                    {heroForm.primaryProductBadge || 'Signature Piece'}
                  </span>
                  <div className="font-semibold text-slate-900">
                    {primarySelectedProduct.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t.admin.homepageTab.currentPrice} <strong className="text-slate-900">৳{primarySelectedProduct.priceBDT}</strong>
                    {primarySelectedProduct.originalPriceBDT &&
                      primarySelectedProduct.originalPriceBDT > primarySelectedProduct.priceBDT && (
                        <span className="line-through ml-1 text-[10px]">
                          ৳{primarySelectedProduct.originalPriceBDT}
                        </span>
                      )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card B: Secondary Floating Piece */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {t.admin.homepageTab.secondaryCard}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-amber-600 font-semibold">
                Bottom-Left Overlap
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.selectProduct}
              </label>
              <select
                value={heroForm.secondaryProductSlug}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, secondaryProductSlug: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.slug}>
                    [{p.category.toUpperCase()}] {p.name} — ৳{p.priceBDT} (Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.badgeLabel}
              </label>
              <input
                type="text"
                value={heroForm.secondaryProductBadge}
                onChange={(e) =>
                  setHeroForm({ ...heroForm, secondaryProductBadge: e.target.value })
                }
                placeholder="316L Steel"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            {/* Live Preview Card */}
            {secondarySelectedProduct && (
              <div className="pt-3 border-t border-slate-200 flex items-center gap-3">
                <div className="relative h-14 w-14 flex-shrink-0 overflow-hidden bg-white border border-slate-200">
                  <SafeImage
                    src={secondarySelectedProduct.imageUrl}
                    alt={secondarySelectedProduct.name}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <div className="text-xs">
                  <span className="inline-block bg-amber-500 text-white px-2 py-0.5 text-[9px] uppercase tracking-wider font-semibold mb-1">
                    {heroForm.secondaryProductBadge || '316L Steel'}
                  </span>
                  <div className="font-semibold text-slate-900">
                    {secondarySelectedProduct.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t.admin.homepageTab.currentPrice} <strong className="text-slate-900">৳{secondarySelectedProduct.priceBDT}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: HERO TYPOGRAPHY & HEADLINE COPY */}
      <div className="border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Type className="w-4 h-4 text-amber-600" />
          <h3 className="text-lg font-semibold text-slate-900">
            {t.admin.homepageTab.sec2Title}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              {t.admin.homepageTab.topBadge}
            </label>
            <input
              type="text"
              value={heroForm.badge}
              onChange={(e) => setHeroForm({ ...heroForm, badge: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              placeholder="Curated Accessories for Bangladesh"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              {t.admin.homepageTab.headline1}
            </label>
            <input
              type="text"
              value={heroForm.titleLine1}
              onChange={(e) => setHeroForm({ ...heroForm, titleLine1: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              placeholder="Where Little Wonders"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              {t.admin.homepageTab.headlineHighlight}
            </label>
            <input
              type="text"
              value={heroForm.titleHighlight}
              onChange={(e) => setHeroForm({ ...heroForm, titleHighlight: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-amber-600 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              placeholder="Light Up."
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              {t.admin.homepageTab.subheading}
            </label>
            <textarea
              rows={3}
              value={heroForm.subtitle}
              onChange={(e) => setHeroForm({ ...heroForm, subtitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10 leading-relaxed"
              placeholder="Where little wonders light up. Handpicked, hypoallergenic, French-style light luxury earrings..."
            />
          </div>
        </div>
      </div>

      {/* SECTION 3: CALL TO ACTION BUTTONS */}
      <div className="border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Link2 className="w-4 h-4 text-amber-600" />
          <h3 className="text-lg font-semibold text-slate-900">
            {t.admin.homepageTab.sec3Title}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Primary CTA */}
          <div className="border border-slate-200 p-4 bg-slate-50 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900 block">
              {t.admin.homepageTab.primaryDarkBtn}
            </span>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.btnLabel}
              </label>
              <input
                type="text"
                value={heroForm.primaryCtaText}
                onChange={(e) => setHeroForm({ ...heroForm, primaryCtaText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.destUrl}
              </label>
              <input
                type="text"
                value={heroForm.primaryCtaLink}
                onChange={(e) => setHeroForm({ ...heroForm, primaryCtaLink: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          {/* Secondary CTA */}
          <div className="border border-slate-200 p-4 bg-slate-50 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900 block">
              {t.admin.homepageTab.secondaryOutlineBtn}
            </span>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.btnLabel}
              </label>
              <input
                type="text"
                value={heroForm.secondaryCtaText}
                onChange={(e) => setHeroForm({ ...heroForm, secondaryCtaText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                {t.admin.homepageTab.destUrl}
              </label>
              <input
                type="text"
                value={heroForm.secondaryCtaLink}
                onChange={(e) => setHeroForm({ ...heroForm, secondaryCtaLink: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 4: TRUST METRICS & BADGES */}
      <div className="border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <ShieldCheck className="w-4 h-4 text-amber-600" />
          <h3 className="text-lg font-semibold text-slate-900">
            {t.admin.homepageTab.sec4Title}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {heroForm.trustMetrics.map((metric, idx) => (
            <div key={idx} className="border border-slate-200 bg-slate-50 p-4 space-y-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                Metric #{idx + 1}
              </span>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  {t.admin.homepageTab.valueDisplay}
                </label>
                <input
                  type="text"
                  value={metric.value}
                  onChange={(e) => {
                    const next = [...heroForm.trustMetrics] as [
                      typeof metric,
                      typeof metric,
                      typeof metric
                    ];
                    next[idx] = { ...next[idx], value: e.target.value };
                    setHeroForm({ ...heroForm, trustMetrics: next });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  {t.admin.homepageTab.labelDesc}
                </label>
                <input
                  type="text"
                  value={metric.label}
                  onChange={(e) => {
                    const next = [...heroForm.trustMetrics] as [
                      typeof metric,
                      typeof metric,
                      typeof metric
                    ];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setHeroForm({ ...heroForm, trustMetrics: next });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] uppercase tracking-wider text-slate-500"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 5: ANNOUNCEMENT & VALUE TICKERS */}
      <div className="border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Layers className="w-4 h-4 text-amber-600" />
          <h3 className="text-lg font-semibold text-slate-900">
            {t.admin.homepageTab.sec5Title}
          </h3>
        </div>

        <div className="space-y-3">
          {heroForm.tickerItems.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <span className="text-amber-600 font-bold">✦</span>
              <input
                type="text"
                value={item}
                onChange={(e) => {
                  const next = [...heroForm.tickerItems];
                  next[idx] = e.target.value;
                  setHeroForm({ ...heroForm, tickerItems: next });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 focus:text-slate-900 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

