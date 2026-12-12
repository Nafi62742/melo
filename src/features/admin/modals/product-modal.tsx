'use client';

/**
 * Create/edit product modal with details, pricing, visibility toggles, and cover/gallery photo management.
 * Supports locking either stock or pricing fields depending on which Products sub-page opened it.
 */

import React, { useState } from 'react';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { ProductType } from '@/core/models/product-type.model';
import { X, ZoomIn, Plus, Trash2, Star, ImageIcon, Tag, FileText, Eye, Package, Lock } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { adminTheme, getAdminStockStatusClasses } from '../admin.palette';

/** Some translated labels already end in "*"; the form adds its own red mark. */
const withoutRequiredMark = (label: string) => label.replace(/\s*\*\s*$/, '');

/** Section heading with an icon and an optional hint on the right. */
function SectionTitle({
  icon: Icon,
  title,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-600">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {title}
      </h4>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label: string; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-slate-700">
      {withoutRequiredMark(label)} {required && <span className="text-rose-500">*</span>}
    </label>
  );
}

/** On/off switch backed by a real checkbox. */
function ToggleCard({
  checked,
  onChange,
  title,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  hint: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
        checked ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <span>
        <span className="block text-sm font-medium text-slate-900">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
      </span>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-slate-200 transition peer-checked:bg-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-xs after:transition peer-checked:after:translate-x-4"
      />
    </label>
  );
}

/** Controlled form state for creating or editing a catalogue product. */
export interface ProductFormState {
  id?: string;
  name: string;
  category: string;
  /** Selling price in BDT (৳). */
  priceBDT: number;
  /** Optional crossed-out list price in BDT (৳); 0 hides the discount. */
  originalPriceBDT: number;
  /** Legacy field name — stores per-piece landed cost in BDT (৳) for analytics. */
  costPriceCNY: number;
  stock: number;
  imageUrl: string;
  images?: string[];
  description: string;
  isFeatured: boolean;
  isNew: boolean;
}

interface AdminProductModalProps {
  isOpen: boolean;
  editingId: string | null;
  form: ProductFormState;
  productTypes: ProductType[];
  onClose: () => void;
  onChangeForm: (form: ProductFormState) => void;
  onSaveProduct: (e: React.FormEvent) => void;
  onZoomImage?: (image: { src: string; title: string; subtitle?: string }) => void;
  /**
   * Fields shown read-only: `stock` when editing from Products → Pricing,
   * `pricing` when editing from Products → Stock.
   */
  lock?: 'stock' | 'pricing';
}

const LOCKED_INPUT = 'cursor-not-allowed bg-slate-100! text-slate-500! shadow-none! focus:ring-0! focus:border-slate-200!';

/** Two-column product editor dialog with optional field locking (`lock="stock" | "pricing"`). */
export function AdminProductModal({
  isOpen,
  editingId,
  form,
  productTypes,
  onClose,
  onChangeForm,
  onSaveProduct,
  onZoomImage,
  lock,
}: AdminProductModalProps) {
  const stockLocked = lock === 'stock';
  const pricesLocked = lock === 'pricing';
  const { t } = useI18n();
  const [newGalleryUrl, setNewGalleryUrl] = useState('');

  if (!isOpen) return null;

  // Extract all distinct images for this product (main cover + gallery)
  const allImages = Array.from(
    new Set([form.imageUrl, ...(form.images || [])].filter((url): url is string => Boolean(url && url.trim())))
  );

  const handleAddGalleryImage = () => {
    const trimmed = newGalleryUrl.trim();
    if (!trimmed) return;
    const current = form.images || [];
    if (!current.includes(trimmed) && trimmed !== form.imageUrl) {
      onChangeForm({
        ...form,
        images: [...current, trimmed],
      });
    }
    setNewGalleryUrl('');
  };

  const handleRemoveImage = (urlToRemove: string) => {
    if (urlToRemove === form.imageUrl) {
      const remainingGallery = (form.images || []).filter((u) => u !== urlToRemove);
      const nextMain = remainingGallery[0] || '';
      onChangeForm({
        ...form,
        imageUrl: nextMain,
        images: remainingGallery.filter((u) => u !== nextMain),
      });
    } else {
      onChangeForm({
        ...form,
        images: (form.images || []).filter((u) => u !== urlToRemove),
      });
    }
  };

  const handleSetMainCover = (url: string) => {
    const currentGallery = form.images || [];
    const updatedGallery = Array.from(
      new Set([form.imageUrl, ...currentGallery].filter((u) => u && u !== url))
    );
    onChangeForm({
      ...form,
      imageUrl: url,
      images: updatedGallery,
    });
  };

  const price = Number(form.priceBDT) || 0;
  const originalPrice = Number(form.originalPriceBDT) || 0;
  const discountPercent =
    originalPrice > price && price > 0 ? Math.round((1 - price / originalPrice) * 100) : 0;
  const originalNotHigher = originalPrice > 0 && originalPrice <= price;
  const stock = Number(form.stock) || 0;
  const stockLabel = stock <= 0 ? 'Sold out' : stock <= 2 ? 'Low stock' : 'In stock';
  const galleryImages = allImages.filter((url) => url !== form.imageUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={onSaveProduct}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[100dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white text-slate-900 shadow-2xl sm:max-h-[min(92dvh,860px)] sm:rounded-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h3 id="product-modal-title" className="text-base font-semibold text-slate-900">
              {editingId ? t.admin.modals.editProductTitle : t.admin.modals.addProductTitle}
            </h3>
            <p className="mt-0.5 wrap-anywhere text-xs text-slate-500">
              {editingId ? (
                <>
                  Product ID <span className="font-mono text-slate-600">{editingId}</span>
                </>
              ) : (
                'Add a new piece to the catalogue'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={adminTheme.button.icon}
            aria-label="Close edit popup"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left: details */}
            <div className="space-y-7 px-5 py-5 sm:px-6">
              <section>
                <SectionTitle icon={Package} title="Details" />
                <div className="space-y-4">
                  <div>
                    <FieldLabel htmlFor="pm-name" label={t.admin.modals.productName} required />
                    <input
                      id="pm-name"
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => onChangeForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Pearl Camellia Ear Clip"
                      className={adminTheme.input.base}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="pm-type" label={t.admin.modals.productType} required />
                      <select
                        id="pm-type"
                        value={form.category}
                        onChange={(e) => onChangeForm({ ...form, category: e.target.value })}
                        className={`${adminTheme.input.base} cursor-pointer`}
                      >
                        {productTypes.map((pt) => (
                          <option key={pt.slug} value={pt.slug}>
                            {pt.name} ({pt.slug})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label htmlFor="pm-stock" className="text-xs font-medium text-slate-700">
                          {withoutRequiredMark(t.admin.modals.stockQty)} <span className="text-rose-500">*</span>
                        </label>
                        <span className={getAdminStockStatusClasses(stock)}>{stockLabel}</span>
                      </div>
                      <input
                        id="pm-stock"
                        type="number"
                        min={0}
                        required
                        value={form.stock}
                        onChange={(e) => onChangeForm({ ...form, stock: Number(e.target.value) })}
                        readOnly={stockLocked}
                        aria-readonly={stockLocked || undefined}
                        className={`${adminTheme.input.base} tabular-nums ${stockLocked ? LOCKED_INPUT : ''}`}
                      />
                      {stockLocked && (
                        <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                          <Lock className="h-3 w-3" />
                          {t.admin.productsTab.stockReadOnlyHint}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <SectionTitle
                  icon={Tag}
                  title="Pricing"
                  hint={
                    discountPercent > 0 ? (
                      <span className="font-medium text-emerald-600">{discountPercent}% off on the storefront</span>
                    ) : undefined
                  }
                />
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <FieldLabel htmlFor="pm-price" label={t.admin.modals.sellingPrice} required />
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">৳</span>
                      <input
                        id="pm-price"
                        type="number"
                        min={0}
                        required
                        value={form.priceBDT}
                        onChange={(e) => onChangeForm({ ...form, priceBDT: Number(e.target.value) })}
                        readOnly={pricesLocked}
                        aria-readonly={pricesLocked || undefined}
                        className={`${adminTheme.input.base} pl-7 font-semibold tabular-nums ${pricesLocked ? LOCKED_INPUT : ''}`}
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel htmlFor="pm-original" label={t.admin.modals.originalPrice} />
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">৳</span>
                      <input
                        id="pm-original"
                        type="number"
                        min={0}
                        value={form.originalPriceBDT || ''}
                        onChange={(e) =>
                          onChangeForm({
                            ...form,
                            originalPriceBDT: e.target.value ? Number(e.target.value) : 0,
                          })
                        }
                        placeholder="Optional"
                        readOnly={pricesLocked}
                        aria-readonly={pricesLocked || undefined}
                        className={`${adminTheme.input.base} pl-7 tabular-nums ${
                          pricesLocked ? LOCKED_INPUT : originalNotHigher ? 'border-amber-300 focus:border-amber-400' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <FieldLabel htmlFor="pm-cost" label={t.admin.modals.costPrice} />
                    <input
                      id="pm-cost"
                      type="number"
                      min={0}
                      value={form.costPriceCNY}
                      onChange={(e) => onChangeForm({ ...form, costPriceCNY: Number(e.target.value) })}
                      readOnly={pricesLocked}
                      aria-readonly={pricesLocked || undefined}
                      className={`${adminTheme.input.base} tabular-nums ${pricesLocked ? LOCKED_INPUT : ''}`}
                    />
                  </div>
                </div>
                <p className={`mt-2 text-[11px] ${originalNotHigher && !pricesLocked ? 'text-amber-700' : 'text-slate-500'}`}>
                  {pricesLocked ? (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" />
                      {t.admin.productsTab.priceReadOnlyHint}
                    </span>
                  ) : originalNotHigher
                    ? 'The original price is not higher than the selling price, so no discount will be shown.'
                    : 'Original price shows as a crossed-out price. Cost is only used for Profit & Analytics.'}
                </p>
              </section>

              <section>
                <SectionTitle
                  icon={FileText}
                  title={withoutRequiredMark(t.admin.modals.description)}
                  hint={<span className="tabular-nums">{form.description.length} characters</span>}
                />
                <textarea
                  id="pm-description"
                  aria-label={withoutRequiredMark(t.admin.modals.description)}
                  rows={4}
                  required
                  value={form.description}
                  onChange={(e) => onChangeForm({ ...form, description: e.target.value })}
                  placeholder="Material, size, how it is worn…"
                  className={`${adminTheme.input.base} resize-y leading-relaxed`}
                />
              </section>

              <section>
                <SectionTitle icon={Eye} title="Visibility" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <ToggleCard
                    checked={form.isFeatured}
                    onChange={(checked) => onChangeForm({ ...form, isFeatured: checked })}
                    title={t.admin.modals.featuredStorefront}
                    hint="Shown in the home page collection"
                  />
                  <ToggleCard
                    checked={form.isNew}
                    onChange={(checked) => onChangeForm({ ...form, isNew: checked })}
                    title={t.admin.modals.markNewArrival}
                    hint="Adds the “New Arrival” badge"
                  />
                </div>
              </section>
            </div>

            {/* Right: photos */}
            <aside className="space-y-4 border-t border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6 lg:border-l lg:border-t-0">
              <SectionTitle
                icon={ImageIcon}
                title="Photos"
                hint={`${allImages.length} ${allImages.length === 1 ? 'photo' : 'photos'}`}
              />

              {/* Cover preview */}
              <div className="relative mx-auto aspect-[4/5] w-full max-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white lg:max-w-none">
                {form.imageUrl ? (
                  <>
                    <SafeImage src={form.imageUrl} alt="Cover preview" fill unoptimized className="object-cover" />
                    <span className="absolute left-2 top-2 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                    {onZoomImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onZoomImage({
                            src: form.imageUrl,
                            title: form.name || 'Image Preview',
                            subtitle: 'Primary Cover',
                          })
                        }
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-slate-700 shadow-xs transition hover:bg-white hover:text-slate-900 cursor-pointer"
                        aria-label="Zoom cover image"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                    <ImageIcon className="h-8 w-8" />
                    <span className="text-xs">No cover image yet</span>
                  </div>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="pm-cover" label="Cover image URL" required />
                <input
                  id="pm-cover"
                  type="text"
                  required
                  value={form.imageUrl}
                  onChange={(e) => onChangeForm({ ...form, imageUrl: e.target.value })}
                  placeholder="/products/... or https://..."
                  className={`${adminTheme.input.base} font-mono text-xs`}
                />
              </div>

              {/* Gallery */}
              {galleryImages.length > 0 && (
                <ul className="grid grid-cols-4 gap-2">
                  {galleryImages.map((url, idx) => (
                    <li
                      key={`${url}-${idx}`}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-white"
                    >
                      <SafeImage src={url} alt={`Gallery photo ${idx + 1}`} fill unoptimized className="object-cover" />
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-900/70 to-transparent p-1">
                        <button
                          type="button"
                          onClick={() => handleSetMainCover(url)}
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-slate-700 transition hover:bg-white hover:text-amber-600 cursor-pointer"
                          title="Set as cover"
                          aria-label="Set as cover"
                        >
                          <Star className="h-3 w-3" />
                        </button>
                        <span className="flex items-center gap-1">
                          {onZoomImage && (
                            <button
                              type="button"
                              onClick={() =>
                                onZoomImage({
                                  src: url,
                                  title: form.name || 'Image Preview',
                                  subtitle: 'Gallery Image',
                                })
                              }
                              className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-slate-700 transition hover:bg-white cursor-pointer"
                              title="Zoom in"
                              aria-label="Zoom in"
                            >
                              <ZoomIn className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(url)}
                            className="flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-rose-600 transition hover:bg-rose-50 cursor-pointer"
                            title="Remove photo"
                            aria-label="Remove photo"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {form.imageUrl && (
                <button
                  type="button"
                  onClick={() => handleRemoveImage(form.imageUrl)}
                  className="text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  {galleryImages.length > 0 ? 'Remove cover (next photo becomes the cover)' : 'Remove cover'}
                </button>
              )}

              <div>
                <label htmlFor="pm-gallery" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Add another photo
                </label>
                <div className="flex gap-2">
                  <input
                    id="pm-gallery"
                    type="text"
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddGalleryImage();
                      }
                    }}
                    placeholder="Paste a photo URL"
                    className={`${adminTheme.input.base} min-w-0 font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={handleAddGalleryImage}
                    disabled={!newGalleryUrl.trim()}
                    className={`${adminTheme.button.secondary} shrink-0`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
          <div className="min-w-0 text-xs text-slate-500">
            <span className="font-medium tabular-nums text-slate-900">৳{price.toLocaleString()}</span>
            {discountPercent > 0 && (
              <span className="ml-1.5 tabular-nums text-slate-400 line-through">৳{originalPrice.toLocaleString()}</span>
            )}
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="tabular-nums">{stock} in stock</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className={`${adminTheme.button.secondary} max-sm:hidden`}>
              {t.admin.modals.cancel}
            </button>
            <button type="submit" className={adminTheme.button.primary}>
              {editingId ? t.admin.modals.saveChanges : t.admin.modals.addPiece}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
