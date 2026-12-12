'use client';

/**
 * Confirmation popup shown before any product edit, price change, featured change, stock change
 * or CSV import is saved. Lists each change as "before → after" so the admin can check it first.
 */

import React, { useEffect, useRef } from 'react';
import { AlertTriangle, ArrowRight, Check } from 'lucide-react';
import type { Product } from '@/core/models/product.model';
import { useI18n } from '@/core/i18n/i18n.context';

/** One line in the popup: a field and its value before and after the change. */
export interface ConfirmChange {
  label: string;
  /** Omit for a value with no "before" (a new product, or a count). */
  from?: string | number;
  to: string | number;
}

/** What the popup asks about. `onConfirm` runs only when the admin presses the confirm button. */
export interface ConfirmRequest {
  title: string;
  /** Shown as a small preview card when the change is about one product. */
  product?: Product;
  /** Extra line under the title, such as a product or file name. */
  subject?: string;
  changes: ConfirmChange[];
  onConfirm: () => void;
}

const MAX_LINES = 12;

interface AdminConfirmActionModalProps {
  request: ConfirmRequest | null;
  onCancel: () => void;
}

/** Light admin dialog; Escape or a click outside cancels, Enter confirms (the confirm button has focus). */
export function AdminConfirmActionModal({ request, onCancel }: AdminConfirmActionModalProps) {
  const { t } = useI18n();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!request) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, onCancel]);

  if (!request) return null;

  const shown = request.changes.slice(0, MAX_LINES);
  const hidden = request.changes.length - shown.length;
  const { product } = request;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden p-5 sm:p-6 text-left text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center flex-shrink-0 text-amber-600">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 id="admin-confirm-title" className="text-base font-bold text-slate-900">
              {request.title}
            </h3>
            {request.subject && (
              <p className="text-xs font-semibold text-slate-700 mt-0.5 wrap-anywhere">{request.subject}</p>
            )}
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">{t.admin.modals.confirmDesc}</p>
          </div>
        </div>

        {product && (
          <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
            <div className="relative h-12 w-10 rounded-md overflow-hidden border border-slate-200 bg-white flex-shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-xs text-slate-900 wrap-anywhere">{product.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 wrap-anywhere">
                {product.categoryName} · <span className="font-mono">{product.id}</span>
              </div>
            </div>
          </div>
        )}

        <ul className="mt-4 min-h-0 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
          {shown.length === 0 && <li className="px-3 py-2.5 text-slate-500">{t.admin.modals.confirmNoChanges}</li>}
          {shown.map((change, i) => (
            <li key={`${change.label}-${i}`} className="px-3 py-2.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <span className="sm:w-32 flex-shrink-0 font-semibold text-slate-600 sm:wrap-anywhere">{change.label}</span>
              <span className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
                {change.from !== undefined && (
                  <>
                    <span className="text-slate-400 line-through break-all">{String(change.from)}</span>
                    <ArrowRight className="w-3 h-3 text-slate-400 flex-shrink-0" />
                  </>
                )}
                <span className="font-bold text-slate-900 break-all">{String(change.to)}</span>
              </span>
            </li>
          ))}
          {hidden > 0 && (
            <li className="px-3 py-2 text-slate-500">
              +{hidden} {t.admin.modals.confirmMore}
            </li>
          )}
        </ul>

        <div className="flex items-center justify-end gap-2.5 pt-5 flex-shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-600 hover:text-slate-900 transition cursor-pointer"
          >
            {t.admin.modals.cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={request.onConfirm}
            className="rounded-md bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 text-xs font-bold uppercase tracking-wider shadow-md transition flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t.admin.modals.confirmYes}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
