'use client';

/**
 * Product Types admin tab for managing catalogue categories (`product_types`).
 * Only categories with zero assigned products can be deleted.
 */

import React from 'react';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { X, Layers, Plus } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { adminTheme } from '../admin.palette';

interface AdminProductTypesTabProps {
  products: Product[];
  productTypes: ProductType[];
  newTypeName: string;
  onChangeNewTypeName: (value: string) => void;
  newTypeDesc: string;
  onChangeNewTypeDesc: (value: string) => void;
  onAddProductType: (e: React.FormEvent) => void;
  onDeleteProductType: (typeItem: ProductType) => void;
}

/** Category list with piece counts, delete controls for unused types, and an inline creation form. */
export function AdminProductTypesTab({
  products,
  productTypes,
  newTypeName,
  onChangeNewTypeName,
  newTypeDesc,
  onChangeNewTypeDesc,
  onAddProductType,
  onDeleteProductType,
}: AdminProductTypesTabProps) {
  const { t } = useI18n();

  const btn = adminTheme.button;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <header className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.typesTab.title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{t.admin.typesTab.subtitle}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 sm:self-auto">
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            {productTypes.length} {t.admin.typesTab.activeTypes.toLowerCase()}
          </span>
        </header>

        {/* Existing product types */}
        <ul className="divide-y divide-slate-100">
          {productTypes.map((pt) => {
            const count = products.filter((p) => p.category === pt.slug).length;
            return (
              <li key={pt.slug} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="wrap-anywhere text-sm font-medium text-slate-900">{pt.name}</span>
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                      {pt.slug}
                    </code>
                  </div>
                  {pt.description && (
                    <p className="mt-0.5 wrap-anywhere text-xs text-slate-500">{pt.description}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${
                    count > 0 ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {count} {count === 1 ? 'piece' : 'pieces'}
                </span>
                {count === 0 ? (
                  <button
                    type="button"
                    onClick={() => onDeleteProductType(pt)}
                    className={`${btn.icon} hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600`}
                    title={fill(t.admin.aria.removeUnusedType, { name: pt.name })}
                    aria-label={fill(t.admin.aria.removeUnusedType, { name: pt.name })}
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <span className="h-8 w-8 shrink-0" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>

        {/* Add a new product type */}
        <form
          onSubmit={onAddProductType}
          className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:grid-cols-12 rounded-b-xl"
        >
          <input
            type="text"
            required
            value={newTypeName}
            onChange={(e) => onChangeNewTypeName(e.target.value)}
            placeholder={t.admin.typesTab.namePlaceholder}
            aria-label={t.admin.typesTab.namePlaceholder}
            className={`${adminTheme.input.base} sm:col-span-4`}
          />
          <input
            type="text"
            value={newTypeDesc}
            onChange={(e) => onChangeNewTypeDesc(e.target.value)}
            placeholder={t.admin.typesTab.descPlaceholder}
            aria-label={t.admin.typesTab.descPlaceholder}
            className={`${adminTheme.input.base} sm:col-span-5`}
          />
          <button type="submit" className={`${btn.primary} sm:col-span-3`}>
            <Plus className="h-4 w-4" />
            <span>{t.admin.typesExtra.add}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
