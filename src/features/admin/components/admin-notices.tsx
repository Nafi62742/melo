'use client';

/**
 * Notification bell and dropdown popover for the admin top bar.
 * Displays actionable order, payment, overdue shipment, stock, and DB alerts.
 */

import React from 'react';
import { useI18n } from '@/core/i18n/i18n.context';
import { AlertTriangle, Bell, CheckCircle, ChevronRight, Clock, ShoppingBag, X } from 'lucide-react';

/** Single actionable alert rendered inside the admin notifications popover. */
export type AdminNoticeItem = {
  id: string;
  category: 'hanging' | 'pending' | 'alert';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  badge: string;
  onClick: () => void;
};

interface AdminNoticesProps {
  notices: AdminNoticeItem[];
  pendingCount: number;
  overdueCount: number;
  alertCount: number;
  /** True when something needs attention now (turns the bell red). */
  hasCritical: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  label: string;
}

const SEVERITY_STYLES: Record<AdminNoticeItem['severity'], { icon: string; badge: string }> = {
  critical: { icon: 'bg-rose-50 text-rose-600 ring-rose-100', badge: 'bg-rose-50 text-rose-700' },
  warning: { icon: 'bg-amber-50 text-amber-600 ring-amber-100', badge: 'bg-amber-50 text-amber-700' },
  info: { icon: 'bg-slate-100 text-slate-600 ring-slate-200', badge: 'bg-slate-100 text-slate-700' },
};

/** Bell button in the admin top bar with a dropdown of orders and stock alerts that need attention. */
export function AdminNotices({
  notices,
  pendingCount,
  overdueCount,
  alertCount,
  hasCritical,
  isOpen,
  onToggle,
  onClose,
  containerRef,
  label,
}: AdminNoticesProps) {
  const { t } = useI18n();
  const tn = t.admin.notices;
  const total = notices.length;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={`${label}${total > 0 ? ` (${total})` : ''}`}
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border shadow-2xs transition cursor-pointer ${
          isOpen
            ? 'border-slate-900 bg-slate-900 text-white'
            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <Bell className="h-4 w-4" />
        {total > 0 && (
          <span
            className={`absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white ${
              hasCritical ? 'bg-rose-500' : 'bg-amber-500'
            }`}
          >
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-[400px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
              <p className="text-xs text-slate-500">{tn.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label={tn.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/60 text-center">
            {[
              { label: tn.chipPending, value: pendingCount, tone: 'text-amber-600' },
              { label: tn.chipOverdue, value: overdueCount, tone: 'text-rose-600' },
              { label: tn.chipAlerts, value: alertCount, tone: 'text-slate-900' },
            ].map((chip) => (
              <div key={chip.label} className="px-2 py-2.5">
                <div className={`text-lg font-semibold tabular-nums ${chip.value > 0 ? chip.tone : 'text-slate-300'}`}>
                  {chip.value}
                </div>
                <div className="text-[11px] text-slate-500">{chip.label}</div>
              </div>
            ))}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {notices.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <CheckCircle className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
                <p className="text-sm font-medium text-slate-900">{tn.allCaughtUp}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {tn.allCaughtUpSub}
                </p>
              </div>
            ) : (
              notices.map((notice) => {
                const styles = SEVERITY_STYLES[notice.severity];
                const Icon =
                  notice.category === 'hanging'
                    ? Clock
                    : notice.category === 'pending'
                    ? ShoppingBag
                    : AlertTriangle;
                return (
                  <button
                    key={notice.id}
                    type="button"
                    onClick={notice.onClick}
                    className="group flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 cursor-pointer"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${styles.icon}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1" style={{ overflowWrap: 'anywhere' }}>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium leading-snug text-slate-900">
                          {notice.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{notice.description}</p>
                      <span
                        className={`mt-1.5 inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ${styles.badge}`}
                      >
                        {notice.badge}
                      </span>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
