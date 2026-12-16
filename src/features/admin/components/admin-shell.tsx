'use client';

/**
 * Client-only layout shell for the admin dashboard: collapsible grouped sidebar,
 * mobile slide-out drawer, sticky top bar, and persisted nav state in localStorage.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { SafeImage } from '@/shared/safe-image/safe-image.component';
import { useI18n } from '@/core/i18n/i18n.context';
import {
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  type LucideIcon,
} from 'lucide-react';

/** Colour used for a nav item's icon tile. */
export type AdminNavTone = 'emerald' | 'sky' | 'violet' | 'fuchsia' | 'amber' | 'teal' | 'indigo' | 'orange';

/** Leaf navigation entry in the admin sidebar. */
export interface AdminNavItem<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
  /** Colour of the icon tile. Defaults to slate. */
  tone?: AdminNavTone;
  /** Optional count shown on the right of the item. */
  badge?: number;
  /** `alert` draws attention (e.g. orders waiting); `neutral` is a plain count. */
  badgeTone?: 'alert' | 'neutral';
}

/** An entry that opens a sub-list of pages (e.g. Products → Pricing, Stock). */
export interface AdminNavParent<K extends string> {
  /** Stable id, used to remember whether the sub-list is open. */
  id: string;
  label: string;
  icon: LucideIcon;
  tone?: AdminNavTone;
  badge?: number;
  children: AdminNavItem<K>[];
}

/** Collapsible section of related sidebar items (e.g. Sales, Catalogue). */
export interface AdminNavGroup<K extends string> {
  label: string;
  items: Array<AdminNavItem<K> | AdminNavParent<K>>;
}

const isNavParent = <K extends string>(
  item: AdminNavItem<K> | AdminNavParent<K>,
): item is AdminNavParent<K> => 'children' in item;

const flattenNavItems = <K extends string>(items: AdminNavGroup<K>['items']): AdminNavItem<K>[] =>
  items.flatMap((item) => (isNavParent(item) ? item.children : [item]));

interface AdminShellProps<K extends string> {
  groups: AdminNavGroup<K>[];
  activeKey: K;
  onNavigate: (key: K) => void;
  title: string;
  description?: string;
  /** Buttons shown on the right of the top bar. */
  actions?: React.ReactNode;
  /** Extra controls in the sidebar's account area, shown on small phones only (e.g. language). */
  menuExtras?: React.ReactNode;
  /**
   * Table pages: on large screens the page fills the window and does not scroll; the page's own
   * table area (marked with `flex-1 min-h-0 overflow-auto`) scrolls instead.
   */
  fill?: boolean;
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

// Full class strings so Tailwind can see them.
const TONE_TILE: Record<AdminNavTone | 'slate', string> = {
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  sky: 'bg-sky-50 text-sky-600 ring-sky-100',
  violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  fuchsia: 'bg-fuchsia-50 text-fuchsia-600 ring-fuchsia-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  teal: 'bg-teal-50 text-teal-600 ring-teal-100',
  indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
  orange: 'bg-orange-50 text-orange-600 ring-orange-100',
  slate: 'bg-slate-100 text-slate-500 ring-slate-200',
};

const TONE_TILE_ACTIVE: Record<AdminNavTone | 'slate', string> = {
  emerald: 'bg-emerald-500 text-white ring-emerald-500',
  sky: 'bg-sky-500 text-white ring-sky-500',
  violet: 'bg-violet-500 text-white ring-violet-500',
  fuchsia: 'bg-fuchsia-500 text-white ring-fuchsia-500',
  amber: 'bg-amber-500 text-white ring-amber-500',
  teal: 'bg-teal-500 text-white ring-teal-500',
  indigo: 'bg-indigo-500 text-white ring-indigo-500',
  orange: 'bg-orange-500 text-white ring-orange-500',
  slate: 'bg-slate-700 text-white ring-slate-700',
};

const SIDEBAR_COLLAPSED_KEY = 'melo_admin_sidebar_collapsed';
const CLOSED_GROUPS_KEY = 'melo_admin_nav_closed_groups';

function readStoredBoolean(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function readStoredList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the setting just won't persist.
  }
}

/**
 * Admin application frame:
 * - a grouped sidebar whose sections open and close like dropdowns,
 * - on desktop the sidebar collapses to an icon rail (remembered in localStorage),
 * - below `lg` the sidebar is a slide-out drawer,
 * - a top bar with the page title and actions, and a fixed-width content column.
 * - from `lg` the window itself never scrolls: the content area scrolls, or (with `fill`) the
 *   page's table scrolls inside it, ERP-style.
 *
 * Rendered client-only (the admin is loaded with `ssr: false`), so reading localStorage
 * in the state initialisers is safe.
 */
export function AdminShell<K extends string>({
  groups,
  activeKey,
  onNavigate,
  title,
  description,
  actions,
  menuExtras,
  fill = false,
  adminEmail,
  onSignOut,
  labels,
  children,
}: AdminShellProps<K>) {
  const { t } = useI18n();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => readStoredBoolean(SIDEBAR_COLLAPSED_KEY));
  const [closedGroups, setClosedGroups] = useState<string[]>(() => readStoredList(CLOSED_GROUPS_KEY));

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

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      writeStored(SIDEBAR_COLLAPSED_KEY, String(!prev));
      return !prev;
    });
  };

  const toggleGroup = (label: string) => {
    setClosedGroups((prev) => {
      const next = prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label];
      writeStored(CLOSED_GROUPS_KEY, JSON.stringify(next));
      return next;
    });
  };

  // `c` = classes applied only when the desktop sidebar is collapsed. The mobile drawer
  // is always full width, so every collapsed style is scoped to `lg:`.
  const c = (collapsed: string, expanded = '') => (isCollapsed ? collapsed : expanded);

  const renderItem = (item: AdminNavItem<K>, groupOpen: boolean, nested = false) => {
    const isActive = item.key === activeKey;
    const Icon = item.icon;
    const tone = item.tone ?? 'slate';
    const showBadge = item.badge !== undefined && item.badge > 0;
    return (
      <button
        type="button"
        onClick={() => handleNavigate(item.key)}
        aria-current={isActive ? 'page' : undefined}
        title={isCollapsed ? item.label : undefined}
        tabIndex={groupOpen || isCollapsed ? undefined : -1}
        className={`relative flex w-full items-center rounded-lg px-2 text-sm transition cursor-pointer ${
          nested ? 'gap-2.5 py-1' : 'gap-3 py-1.5'
        } ${c('lg:justify-center lg:px-0 lg:py-1.5')} ${
          isActive
            ? 'bg-slate-100 font-semibold text-slate-900'
            : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <span
          className={`flex shrink-0 items-center justify-center rounded-md ring-1 transition ${
            nested ? `h-6 w-6 ${c('lg:h-7 lg:w-7')}` : 'h-7 w-7'
          } ${isActive ? TONE_TILE_ACTIVE[tone] : TONE_TILE[tone]}`}
        >
          <Icon className={nested ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        </span>
        <span className={`wrap-anywhere ${c('lg:hidden')}`}>{item.label}</span>
        {showBadge && (
          <>
            <span
              className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${c('lg:hidden')} ${
                item.badgeTone === 'alert'
                  ? 'bg-rose-500 text-white'
                  : isActive
                    ? 'bg-white text-slate-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {item.badge}
            </span>
            {/* Dot on the collapsed rail */}
            {isCollapsed && item.badgeTone === 'alert' && (
              <span
                className="absolute right-1.5 top-0.5 hidden min-w-[16px] rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-white lg:block"
                aria-hidden="true"
              >
                {item.badge}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  // A parent opens and closes its sub-list. On the collapsed rail the parent is hidden
  // and its pages show as plain icons.
  const renderParent = (item: AdminNavParent<K>, groupOpen: boolean) => {
    const subId = `sub:${item.id}`;
    const subOpen = !closedGroups.includes(subId);
    const hasActiveChild = item.children.some((child) => child.key === activeKey);
    const Icon = item.icon;
    const tone = item.tone ?? 'slate';
    const listId = `admin-nav-sub-${item.id}`;
    return (
      <>
        <button
          type="button"
          onClick={() => toggleGroup(subId)}
          aria-expanded={subOpen}
          aria-controls={listId}
          tabIndex={groupOpen ? undefined : -1}
          className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition cursor-pointer ${c('lg:hidden')} ${
            hasActiveChild ? 'font-semibold text-slate-900' : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 transition ${
              hasActiveChild ? TONE_TILE_ACTIVE[tone] : TONE_TILE[tone]
            }`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <span className="flex-1 wrap-anywhere text-left">{item.label}</span>
          {item.badge !== undefined && item.badge > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
              {item.badge}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${subOpen ? '' : '-rotate-90'}`}
          />
        </button>
        <div
          id={listId}
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${
            subOpen ? 'grid-rows-[1fr]' : `grid-rows-[0fr] ${c('lg:grid-rows-[1fr]')}`
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <ul
              className={`ml-[22px] space-y-0.5 border-l border-slate-200 py-0.5 pl-2 ${c('lg:ml-0 lg:space-y-0.5 lg:border-l-0 lg:py-0 lg:pl-0')}`}
            >
              {item.children.map((child) => (
                <li key={child.key}>{renderItem(child, groupOpen && subOpen, true)}</li>
              ))}
            </ul>
          </div>
        </div>
      </>
    );
  };
  const initial = adminEmail.trim().charAt(0).toUpperCase() || 'A';

  return (
    <div
      className={`min-h-screen bg-slate-50 text-slate-900 transition-[padding] duration-200 lg:flex lg:h-dvh lg:min-h-0 lg:flex-col lg:overflow-hidden ${c('lg:pl-[76px]', 'lg:pl-64')}`}
    >
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-[transform,width] duration-200 lg:translate-x-0 ${c('lg:w-[76px]')} ${
          isMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        aria-label={t.admin.shell.navLabel}
      >
        {/* Brand */}
        <div
          className={`flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 ${c('lg:justify-center lg:px-0')}`}
        >
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
              <SafeImage
                src="/melo_icon_192x192.png"
                alt="MELO"
                width={32}
                height={32}
                className="h-full w-full object-contain p-0.5"
              />
            </div>
            <div className={`leading-tight ${c('lg:hidden')}`}>
              <div className="text-sm font-semibold tracking-[0.18em] text-slate-900">MELO</div>
              <div className="text-[11px] text-slate-500">{t.admin.shell.admin}</div>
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

        {/* Navigation */}
        <nav className={`flex-1 space-y-1 overflow-y-auto px-3 py-4 ${c('lg:px-2.5')}`}>
          {groups.map((group, groupIndex) => {
            const isOpen = !closedGroups.includes(group.label);
            const flatItems = flattenNavItems(group.items);
            const hasActive = flatItems.some((item) => item.key === activeKey);
            const alertTotal = flatItems.reduce(
              (sum, item) => sum + (item.badgeTone === 'alert' && item.badge ? item.badge : 0),
              0,
            );
            const groupId = `admin-nav-group-${groupIndex}`;

            return (
              <div
                key={group.label}
                className={groupIndex > 0 ? c('lg:border-t lg:border-slate-100 lg:pt-1') : ''}
              >
                {/* Section header (dropdown toggle); hidden on the collapsed rail */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={isOpen}
                  aria-controls={groupId}
                  className={`group flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 transition hover:bg-slate-50 hover:text-slate-600 cursor-pointer ${c('lg:hidden')}`}
                >
                  <span className="flex-1 text-left">{group.label}</span>
                  {!isOpen && (hasActive || alertTotal > 0) && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${alertTotal > 0 ? 'bg-rose-500' : 'bg-slate-400'}`}
                      aria-hidden="true"
                    />
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`}
                  />
                </button>

                {/* Items: animated open/close; always shown on the collapsed rail */}
                <div
                  id={groupId}
                  className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                    isOpen ? 'grid-rows-[1fr]' : `grid-rows-[0fr] ${c('lg:grid-rows-[1fr]')}`
                  }`}
                >
                  <div className="min-h-0 overflow-hidden">
                    <ul className="space-y-0.5 pb-2 pt-0.5">
                      {group.items.map((item) =>
                        isNavParent(item) ? (
                          <li key={item.id}>{renderParent(item, isOpen)}</li>
                        ) : (
                          <li key={item.key}>{renderItem(item, isOpen)}</li>
                        ),
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        {/* Account */}
        <div className={`shrink-0 space-y-2 border-t border-slate-200 p-3 ${c('lg:px-2.5')}`}>
          <div
            className={`flex items-center gap-2.5 px-1 ${c('lg:justify-center lg:px-0')}`}
            title={isCollapsed ? adminEmail : undefined}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-xs font-semibold text-white">
              {initial}
            </div>
            <div className={`min-w-0 ${c('lg:hidden')}`}>
              <div className="text-[11px] text-slate-400">{labels.signedInAs}</div>
              <div className="wrap-anywhere text-sm font-medium text-slate-700" title={adminEmail}>
                {adminEmail}
              </div>
            </div>
          </div>

          {menuExtras && <div className="sm:hidden">{menuExtras}</div>}

          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            title={labels.viewStorefront}
            className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 ${c('lg:justify-center lg:px-0')}`}
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
            <span className={`wrap-anywhere ${c('lg:hidden')}`}>{labels.viewStorefront}</span>
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            title={labels.signOut}
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 shadow-2xs transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer ${c('lg:px-0')}`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className={c('lg:hidden')}>{labels.signOut}</span>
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
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur lg:shrink-0">
        <div className="flex min-h-16 items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            className="-ml-1 rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            aria-label={labels.openMenu}
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="-ml-2 hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-flex cursor-pointer"
            aria-label={isCollapsed ? t.admin.shell.expandSidebar : t.admin.shell.collapseSidebar}
            aria-pressed={isCollapsed}
            title={isCollapsed ? t.admin.shell.expandSidebar : t.admin.shell.collapseSidebar}
          >
            {isCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="wrap-anywhere text-base font-semibold text-slate-900 sm:text-lg">{title}</h1>
            {description && <p className="hidden text-xs text-slate-500 md:block">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </header>

      <main
        className={`px-4 py-6 sm:px-6 lg:min-h-0 lg:flex-1 lg:px-8 ${fill ? 'lg:flex lg:flex-col lg:overflow-hidden lg:py-5' : 'lg:overflow-y-auto'}`}
      >
        <div className={`mx-auto w-full max-w-7xl ${fill ? 'lg:flex lg:min-h-0 lg:flex-1 lg:flex-col' : ''}`}>{children}</div>
      </main>
    </div>
  );
}
