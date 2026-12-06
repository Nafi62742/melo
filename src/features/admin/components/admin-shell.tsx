'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, LogOut, Menu, X, type LucideIcon } from 'lucide-react';

export interface AdminNavItem<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
  /** Optional count shown on the right of the item. */
  badge?: number;
  /** `alert` draws attention (e.g. orders waiting); `neutral` is a plain count. */
  badgeTone?: 'alert' | 'neutral';
}

export interface AdminNavGroup<K extends string> {
  label: string;
  items: AdminNavItem<K>[];
}

interface AdminShellProps<K extends string> {
  groups: AdminNavGroup<K>[];
  activeKey: K;
  onNavigate: (key: K) => void;
  title: string;
  description?: string;
  /** Buttons shown on the right of the top bar. */
  actions?: React.ReactNode;
  adminEmail: string;
  onSignOut: () => void;
  labels: {
    signedInAs: string;
    viewStorefront: string;
    signOut: string;
    openMenu: string;
    closeMenu: string;
  };
  children: React.ReactNode;
}

/**
 * Admin application frame: grouped sidebar navigation (a slide-out drawer below `lg`),
 * a sticky top bar with the page title and actions, and a fixed-width content column.
 */
export function AdminShell<K extends string>({
  groups,
  activeKey,
  onNavigate,
  title,
  description,
  actions,
  adminEmail,
  onSignOut,
  labels,
  children,
}: AdminShellProps<K>) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Close the mobile drawer with Escape and stop the page scrolling behind it.
  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  const handleNavigate = (key: K) => {
    setIsMenuOpen(false);
    onNavigate(key);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:pl-64">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          isMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        aria-label="Admin navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900">
              <span className="font-serif-display text-sm font-bold text-white">M</span>
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-[0.18em] text-slate-900">MELO</div>
              <div className="text-[11px] text-slate-500">Admin</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            aria-label={labels.closeMenu}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.key === activeKey;
                  const Icon = item.icon;
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleNavigate(item.key)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                        />
                        <span className="truncate">{item.label}</span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              item.badgeTone === 'alert'
                                ? 'bg-rose-500 text-white'
                                : isActive
                                ? 'bg-white/15 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-1 border-t border-slate-200 p-3">
          <div className="px-3 pb-2 pt-1">
            <div className="text-[11px] text-slate-400">{labels.signedInAs}</div>
            <div className="truncate text-sm font-medium text-slate-700" title={adminEmail}>
              {adminEmail}
            </div>
          </div>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ExternalLink className="h-4 w-4 text-slate-400" />
            {labels.viewStorefront}
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
          >
            <LogOut className="h-4 w-4 text-slate-400" />
            {labels.signOut}
          </button>
        </div>
      </aside>

      {/* Drawer backdrop (mobile) */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            className="-ml-1 rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            aria-label={labels.openMenu}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">{title}</h1>
            {description && (
              <p className="hidden truncate text-xs text-slate-500 md:block">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
