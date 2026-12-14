'use client';

/**
 * Chat & URLs admin tab for editing WhatsApp, Messenger, and custom storefront links (`public.store_links`).
 * Built-in `whatsapp` and `messenger` entries can be edited or toggled inactive, but not deleted.
 */

import React from 'react';
import { StoreLink, StoreLinkCategory } from '@/core/models/store-link.model';
import { Link2, Trash2, Plus } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { adminTheme } from '../admin.palette';

interface AdminLinksTabProps {
  storeLinks: StoreLink[];
  onChangeStoreLinks: (links: StoreLink[]) => void;
  onUpdateStoreLink: (link: StoreLink) => void;
  onDeleteStoreLink: (link: StoreLink) => void;
  newLinkKey: string;
  onChangeNewLinkKey: (val: string) => void;
  newLinkLabel: string;
  onChangeNewLinkLabel: (val: string) => void;
  newLinkUrl: string;
  onChangeNewLinkUrl: (val: string) => void;
  newLinkCategory: StoreLinkCategory;
  onChangeNewLinkCategory: (cat: StoreLinkCategory) => void;
  onAddNewStoreLink: (e: React.FormEvent) => void;
}

/** Store links manager with inline URL editing, active toggles, and a form to add custom links. */
export function AdminLinksTab({
  storeLinks,
  onChangeStoreLinks,
  onUpdateStoreLink,
  onDeleteStoreLink,
  newLinkKey,
  onChangeNewLinkKey,
  newLinkLabel,
  onChangeNewLinkLabel,
  newLinkUrl,
  onChangeNewLinkUrl,
  newLinkCategory,
  onChangeNewLinkCategory,
  onAddNewStoreLink,
}: AdminLinksTabProps) {
  const { t } = useI18n();

  const btn = adminTheme.button;
  const fieldLabel = 'mb-1.5 block text-xs font-medium text-slate-700';
  // The translated labels already carry their own "*" for required fields.
  const stripRequiredMark = (label: string) => label.replace(/\s*\*+\s*$/, '');

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <header className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
              <Link2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">{t.admin.linksTab.title}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{t.admin.linksTab.subtitle}</p>
            </div>
          </div>
          <code className="shrink-0 self-start rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 sm:self-auto">
            public.store_links
          </code>
        </header>

        <ul className="divide-y divide-slate-100">
          {storeLinks.map((item) => {
            const isBuiltIn = item.key === 'whatsapp' || item.key === 'messenger';
            return (
              <li
                key={item.key}
                className="grid grid-cols-1 items-center gap-3 px-5 py-4 md:grid-cols-12"
              >
                <div className="min-w-0 md:col-span-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${item.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`}
                      aria-hidden="true"
                    />
                    <span className="wrap-anywhere text-sm font-medium text-slate-900">{item.label}</span>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                      {item.category}
                    </span>
                  </div>
                  <div className="mt-0.5 pl-4 font-mono text-[11px] text-slate-400">{item.key}</div>
                </div>

                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={item.url}
                    onChange={(e) => {
                      const updated = storeLinks.map((l) =>
                        l.key === item.key ? { ...l, url: e.target.value } : l
                      );
                      onChangeStoreLinks(updated);
                    }}
                    placeholder={
                      item.key === 'whatsapp'
                        ? t.admin.links.waPlaceholder
                        : item.key === 'messenger'
                        ? t.admin.links.msgPlaceholder
                        : 'https://...'
                    }
                    aria-label={fill(t.admin.aria.urlOf, { name: item.label })}
                    className={adminTheme.input.base}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 md:col-span-3">
                  <label className="mr-1 flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={item.isActive}
                      onChange={(e) => {
                        const updatedLink = { ...item, isActive: e.target.checked };
                        onUpdateStoreLink(updatedLink);
                      }}
                      className="h-4 w-4 rounded accent-slate-900"
                    />
                    {t.admin.linksTab.active}
                  </label>

                  <button type="button" onClick={() => onUpdateStoreLink(item)} className={btn.secondary}>
                    {t.admin.linksTab.saveUrl}
                  </button>

                  {isBuiltIn ? (
                    <span className="h-8 w-8 shrink-0" aria-hidden="true" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDeleteStoreLink(item)}
                      className={`${btn.icon} hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600`}
                      title={fill(t.admin.aria.deleteName, { name: item.label })}
                      aria-label={fill(t.admin.aria.deleteName, { name: item.label })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Add a custom URL */}
      <form onSubmit={onAddNewStoreLink} className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <header className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">{t.admin.linksTab.addTitle}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{t.admin.linksTab.addBadge}</p>
        </header>

        <div className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="new-link-label" className={fieldLabel}>
              {stripRequiredMark(t.admin.linksTab.displayLabel)} <span className="text-rose-500">*</span>
            </label>
            <input
              id="new-link-label"
              type="text"
              required
              value={newLinkLabel}
              onChange={(e) => onChangeNewLinkLabel(e.target.value)}
              placeholder={t.admin.links.labelPlaceholder}
              className={adminTheme.input.base}
            />
          </div>

          <div>
            <label htmlFor="new-link-key" className={fieldLabel}>
              {t.admin.linksTab.uniqueKey}
            </label>
            <input
              id="new-link-key"
              type="text"
              value={newLinkKey}
              onChange={(e) => onChangeNewLinkKey(e.target.value)}
              placeholder={t.admin.links.keyPlaceholder}
              className={`${adminTheme.input.base} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="new-link-url" className={fieldLabel}>
              {stripRequiredMark(t.admin.linksTab.fullUrl)} <span className="text-rose-500">*</span>
            </label>
            <input
              id="new-link-url"
              type="text"
              required
              value={newLinkUrl}
              onChange={(e) => onChangeNewLinkUrl(e.target.value)}
              placeholder="https://..."
              className={adminTheme.input.base}
            />
          </div>

          <div>
            <label htmlFor="new-link-category" className={fieldLabel}>
              {t.admin.linksTab.placementCategory}
            </label>
            <select
              id="new-link-category"
              value={newLinkCategory}
              onChange={(e) => onChangeNewLinkCategory(e.target.value as StoreLinkCategory)}
              className={adminTheme.input.base}
            >
              <option value="chat">{t.admin.links.catChat}</option>
              <option value="social">{t.admin.links.catSocial}</option>
              <option value="other">{t.admin.links.catOther}</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 px-5 py-3">
          <button type="submit" className={btn.primary}>
            <Plus className="h-4 w-4" />
            <span>{t.admin.links.add}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
