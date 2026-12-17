'use client';

/**
 * Sticky storefront navigation header and mobile slide-out drawer mounted in the root layout (hidden on `/admin`).
 * Syncs categories from Supabase, listens for admin/customer auth events, and opens cart/wishlist drawers.
 */

import React, { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import { useCart } from '@/core/services/cart.context';
import { useWishlist } from '@/core/services/wishlist.context';
import {
  productTypeService,
  DEFAULT_PRODUCT_TYPES,
  PRODUCT_TYPES_UPDATED_EVENT,
} from '@/core/services/product-type.service';
import { adminService, ADMIN_AUTH_CHANGED_EVENT } from '@/core/services/admin.service';
import { customerService, CUSTOMER_AUTH_CHANGED_EVENT } from '@/core/services/customer.service';
import { CustomerProfile } from '@/core/models/customer.model';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { useDeliverySettings, useDeliveryText } from '@/core/services/delivery-settings.service';
import { ShopMenu, CategoryTiles, useShopCategories } from './shop-menu.component';
import {
  ShoppingBag,
  Search,
  Menu,
  X,
  Sparkles,
  User,
  Home,
  ShieldCheck,
  Heart,
  Globe,
  ChevronDown,
  ChevronRight,
  Check,
  Truck,
} from 'lucide-react';

const emptySubscribe = () => () => {};

const subscribeScroll = (callback: () => void) => {
  window.addEventListener('scroll', callback, { passive: true });
  return () => window.removeEventListener('scroll', callback);
};

/** Round icon button used across the header and drawer. */
const ICON_BUTTON =
  'relative flex h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-full text-ink transition hover:bg-muted hover:text-accent-strong active:scale-95 cursor-pointer';

const subscribeTypes = (callback: () => void) => {
  window.addEventListener(PRODUCT_TYPES_UPDATED_EVENT, callback);
  return () => window.removeEventListener(PRODUCT_TYPES_UPDATED_EVENT, callback);
};

/** Renders the announcement bar, category nav, search bar, language switcher, account/admin link, and bag/wishlist triggers. */
export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentCategory = searchParams.get('category');
  const { totalQuantity, setIsCartDrawerOpen } = useCart();
  const { totalWishlist, setIsWishlistDrawerOpen } = useWishlist();
  const { language, setLanguage, t } = useI18n();
  const { freeDeliveryFrom } = useDeliverySettings();
  const dt = useDeliveryText();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  // Starts as null on both server and client to avoid a hydration mismatch;
  // the auth effect below loads the signed-in customer right after mount.
  const [currentCustomer, setCurrentCustomer] = useState<CustomerProfile | null>(null);
  const headerSearchInputRef = useRef<HTMLInputElement>(null);
  const drawerSearchInputRef = useRef<HTMLInputElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isScrolled = useSyncExternalStore(subscribeScroll, () => window.scrollY > 8, () => false);
  const productTypes = useSyncExternalStore(
    subscribeTypes,
    () => productTypeService.getAllProductTypes(),
    () => DEFAULT_PRODUCT_TYPES
  );

  // Check admin & customer authentication states
  useEffect(() => {
    const checkAuth = () => {
      setIsAdminLoggedIn(adminService.isAuthenticated());
      setCurrentCustomer(customerService.getCurrentCustomer());
    };

    checkAuth();

    window.addEventListener(ADMIN_AUTH_CHANGED_EVENT, checkAuth);
    window.addEventListener(CUSTOMER_AUTH_CHANGED_EVENT, checkAuth);
    window.addEventListener('storage', checkAuth);
    return () => {
      window.removeEventListener(ADMIN_AUTH_CHANGED_EVENT, checkAuth);
      window.removeEventListener(CUSTOMER_AUTH_CHANGED_EVENT, checkAuth);
      window.removeEventListener('storage', checkAuth);
    };
  }, [pathname]);

  // Sync types from Supabase
  useEffect(() => {
    void productTypeService.syncFromDatabase();
  }, []);

  // Close language dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setLangDropdownOpen(false);
      }
    };
    if (langDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [langDropdownOpen]);

  // Lock body scroll when mobile menu is open; handle Escape key
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        if (langDropdownOpen) setLangDropdownOpen(false);
        if (mobileMenuOpen) setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen, searchOpen, langDropdownOpen]);

  const getTypeLabel = useCallback(
    (slug: string, fallbackName: string): string => {
      if (slug === 'earrings') return t.nav.earrings;
      if (slug === 'rings') return t.nav.rings;
      if (slug === 'bracelets') return t.nav.bracelets;
      return fallbackName;
    },
    [t]
  );
  const { categories: shopCategories, total: totalProducts } = useShopCategories(productTypes, getTypeLabel);

  // Hide storefront navbar on admin dashboard
  if (pathname?.startsWith('/admin')) {
    return null;
  }

  const isHome = pathname === '/';
  const isShop = pathname === '/shop';

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setMobileMenuOpen(false);
    setSearchOpen(false);
    if (!trimmed) {
      router.push('/shop');
      return;
    }
    router.push(`/shop?search=${encodeURIComponent(trimmed)}`);
  };

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => headerSearchInputRef.current?.focus(), 100);
      }
      return next;
    });
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full glass-nav transition-shadow duration-300 ${
        isScrolled ? 'shadow-[0_10px_30px_-18px_color-mix(in_srgb,var(--store-ink)_35%,transparent)]' : ''
      }`}
    >
      {/* Announcement bar */}
      <div className="relative bg-night text-canvas">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-[10px] font-medium uppercase leading-snug tracking-[0.12em] sm:gap-2.5 sm:text-[11px] sm:tracking-[0.18em]">
          <Sparkles className="w-3 h-3 text-accent shrink-0" />
          {/* Wraps onto a second line on narrow phones instead of cutting off the free-delivery offer. */}
          <span className="text-center text-balance">
            {t.nav.announcement}
            {freeDeliveryFrom > 0 && ` • ${dt(t.nav.freeDeliveryNote)}`}
          </span>
          <Sparkles className="hidden sm:inline w-3 h-3 text-accent shrink-0" />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      </div>

      {/* Main bar: links | logo | actions */}
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6 lg:px-8 h-16 lg:h-[76px]">
        {/* Left: hamburger (mobile) and collection links (desktop) */}
        <div className="flex items-center min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className={`${ICON_BUTTON} lg:hidden -ml-1`}
            aria-label={t.nav.openMenu}
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Phones: account (or admin) next to the menu, since the right side is full.
              Tablets and up show it on the right instead. */}
          {isAdminLoggedIn ? (
            <Link href="/admin" className={`${ICON_BUTTON} sm:hidden`} aria-label={t.nav.adminDashboard}>
              <ShieldCheck className="w-[18px] h-[18px] text-accent-strong" />
            </Link>
          ) : (
            <Link
              href="/account"
              className={`${ICON_BUTTON} sm:hidden ${pathname === '/account' ? 'bg-muted text-accent-strong' : ''}`}
              aria-label={
                currentCustomer
                  ? fill(t.nav.myAccountNamed, { name: currentCustomer.fullName })
                  : `${t.account.signIn} / ${t.account.register}`
              }
            >
              <User className="w-[18px] h-[18px]" />
              {currentCustomer && (
                <span className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-canvas" />
              )}
            </Link>
          )}

          <nav className="hidden lg:flex items-center gap-1 xl:gap-2" aria-label={t.nav.mainNav}>
            <Link
              href="/"
              aria-current={isHome ? 'page' : undefined}
              className={`group relative px-2.5 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap transition-colors ${
                isHome ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.nav.home}
              <span
                className={`absolute left-1/2 bottom-0.5 h-px -translate-x-1/2 bg-accent transition-all duration-300 ${
                  isHome ? 'w-[calc(100%-1.25rem)]' : 'w-0 group-hover:w-[calc(100%-1.25rem)]'
                }`}
              />
            </Link>
            <ShopMenu
              categories={shopCategories}
              total={totalProducts}
              activeSlug={currentCategory}
              isActive={isShop}
            />
          </nav>
        </div>

        {/* Center: wordmark */}
        <Link href="/" className="group flex items-center px-1" aria-label={t.nav.homeLink}>
          <span className="flex flex-col items-center leading-none">
            <span className="font-serif-display text-[26px] sm:text-[28px] lg:text-[30px] font-semibold tracking-[0.14em] text-ink transition-colors group-hover:text-accent-strong">
              MELO
            </span>
            <span className="hidden sm:block mt-1 text-[8.5px] lg:text-[9px] font-medium tracking-[0.28em] text-accent-muted uppercase whitespace-nowrap">
              {t.footer.brandTagline}
            </span>
          </span>
        </Link>

        {/* Right: search, language, account, wishlist, bag */}
        <div className="flex items-center justify-end gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={toggleSearch}
            className={`${ICON_BUTTON} ${searchOpen ? 'bg-muted text-accent-strong' : ''}`}
            aria-label={t.nav.searchCollection}
            aria-expanded={searchOpen}
            title={t.nav.searchCollection}
          >
            {searchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
          </button>

          {/* Language selector (tablet and desktop) */}
          <div ref={langDropdownRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setLangDropdownOpen((prev) => !prev)}
              className={`flex h-9 lg:h-10 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold tracking-wider transition cursor-pointer active:scale-95 ${
                langDropdownOpen ? 'bg-muted text-accent-strong' : 'text-ink hover:bg-muted'
              }`}
              aria-label="Select language / ভাষা নির্বাচন"
              aria-expanded={langDropdownOpen}
              title="Select Language / ভাষা নির্বাচন"
            >
              <Globe className="w-4 h-4 text-accent-muted" />
              <span>{language === 'en' ? 'EN' : 'বাং'}</span>
              <ChevronDown
                className={`w-3 h-3 text-ink-muted transition-transform duration-200 ${
                  langDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {langDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-44 rounded-2xl border border-line bg-white p-1.5 shadow-[0_18px_40px_-16px_color-mix(in_srgb,var(--store-ink)_30%,transparent)] animate-fadeIn z-50">
                <div className="px-2.5 pt-1.5 pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-accent-muted">
                  Language / ভাষা
                </div>
                {(
                  [
                    { code: 'en', short: 'EN', name: 'English' },
                    { code: 'bn', short: 'বাং', name: 'বাংলা' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => {
                      setLanguage(option.code);
                      setLangDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      language === option.code ? 'bg-muted text-accent-strong' : 'text-ink hover:bg-canvas'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-canvas px-1 text-[10px] font-bold text-accent-muted ring-1 ring-line">
                        {option.short}
                      </span>
                      <span>{option.name}</span>
                    </span>
                    {language === option.code && <Check className="w-3.5 h-3.5 text-accent-strong" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Admin dashboard when signed in as admin, otherwise the customer account */}
          {isAdminLoggedIn ? (
            <Link
              href="/admin"
              className="hidden sm:flex h-9 lg:h-10 items-center gap-1.5 rounded-full bg-brand px-3 text-[10px] font-semibold uppercase tracking-wider text-canvas hover:bg-accent-strong transition"
              title={t.nav.adminDashboard}
            >
              <ShieldCheck className="w-4 h-4 text-accent" />
              <span className="hidden xl:inline">{t.nav.admin}</span>
            </Link>
          ) : (
            <Link
              href="/account"
              className={`hidden sm:flex h-9 lg:h-10 items-center gap-2 rounded-full px-2.5 xl:px-3.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                pathname === '/account' ? 'bg-muted text-accent-strong' : 'text-ink hover:bg-muted'
              }`}
              title={
                currentCustomer
                  ? fill(t.nav.loggedInAs, { name: currentCustomer.fullName })
                  : t.nav.accountAndTracking
              }
            >
              <span className="relative">
                <User className="w-[18px] h-[18px]" />
                {currentCustomer && (
                  <span className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-canvas" />
                )}
              </span>
              <span className="hidden xl:inline">
                {currentCustomer ? currentCustomer.fullName.split(' ')[0] : t.nav.account}
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setIsWishlistDrawerOpen(true)}
            className={ICON_BUTTON}
            aria-label={t.nav.openWishlist}
            title={t.nav.savedPieces}
          >
            <Heart
              className={`w-[18px] h-[18px] ${
                isMounted && totalWishlist > 0 ? 'fill-accent-strong text-accent-strong' : ''
              }`}
            />
            {isMounted && totalWishlist > 0 && (
              <span
                suppressHydrationWarning
                className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-canvas ring-2 ring-canvas"
              >
                {totalWishlist}
              </span>
            )}
          </button>

          <span className="hidden sm:block mx-1 h-6 w-px bg-line" aria-hidden="true" />

          <button
            onClick={() => setIsCartDrawerOpen(true)}
            className="relative ml-0.5 flex h-9 lg:h-10 items-center gap-2 rounded-full bg-brand pl-2.5 sm:pl-3.5 pr-1.5 text-canvas shadow-[0_8px_20px_-10px_color-mix(in_srgb,var(--store-brand)_70%,transparent)] hover:bg-accent-strong active:scale-95 transition-all cursor-pointer"
            aria-label={t.nav.openBag}
          >
            <ShoppingBag className="w-4 h-4 stroke-[1.75]" />
            <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-[0.14em]">
              {t.nav.cart}
            </span>
            <span
              suppressHydrationWarning
              className="flex h-6 min-w-6 items-center justify-center rounded-full bg-canvas px-1.5 text-[11px] font-bold text-ink"
            >
              {isMounted ? totalQuantity : 0}
            </span>
          </button>
        </div>
      </div>

      {/* Search panel (desktop and mobile) */}
      {searchOpen && (
        <div className="border-t border-line bg-canvas/95 backdrop-blur-md animate-fadeIn">
          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto flex max-w-2xl items-center gap-2 sm:gap-3 px-4 sm:px-8 py-4"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-accent-strong" />
              <input
                ref={headerSearchInputRef}
                type="text"
                name="search"
                placeholder={t.nav.search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-11 w-full rounded-full border border-line-strong bg-white pl-11 pr-10 text-sm text-ink placeholder-ink-subtle transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-subtle hover:bg-muted hover:text-ink"
                  aria-label={t.common.clearSearch}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="h-11 shrink-0 rounded-full bg-brand px-5 sm:px-6 text-xs font-semibold uppercase tracking-wider text-canvas hover:bg-accent-strong active:scale-95 transition cursor-pointer"
            >
              {t.nav.searchButton}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className={`${ICON_BUTTON} hidden sm:flex`}
              aria-label={t.nav.closeSearch}
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile drawer and backdrop */}
      <div
        className={`fixed inset-0 z-50 bg-night/50 backdrop-blur-xs transition-opacity duration-300 lg:hidden ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      <aside
        // Closed, the drawer only slides off screen: keep its links out of tab order and screen readers.
        inert={!mobileMenuOpen}
        className={`fixed top-0 left-0 bottom-0 z-50 w-[86%] max-w-sm bg-canvas shadow-2xl flex flex-col transition-transform duration-300 ease-out lg:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label={t.nav.mobileNav}
      >
        {/* Drawer header */}
        <div className="relative flex items-center justify-between px-5 py-4 border-b border-line">
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center">
            <span className="flex flex-col leading-none">
              <span className="font-serif-display text-2xl font-semibold tracking-[0.14em] text-ink">MELO</span>
              <span className="mt-1 text-[8.5px] font-medium tracking-[0.26em] text-accent-muted uppercase">
                {t.footer.brandTagline}
              </span>
            </span>
          </Link>
          <button onClick={() => setMobileMenuOpen(false)} className={`${ICON_BUTTON} -mr-1`} aria-label={t.nav.closeMenu}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-7">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-accent-strong" />
            <input
              ref={drawerSearchInputRef}
              type="text"
              name="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.nav.search}
              className="h-11 w-full rounded-full border border-line-strong bg-white pl-11 pr-4 text-sm text-ink placeholder-ink-subtle transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </form>

          {/* Language first, so it is on screen without scrolling the menu on short phones */}
          <div className="rounded-2xl border border-line bg-white p-3">
            <div className="flex items-center gap-1.5 px-1 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-accent-muted">
              <Globe className="w-3.5 h-3.5 text-accent-strong" />
              <span>Language / ভাষা নির্বাচন</span>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
              {(
                [
                  { code: 'en', label: 'English (EN)' },
                  { code: 'bn', label: 'বাংলা (BN)' },
                ] as const
              ).map((option) => (
                <button
                  key={option.code}
                  type="button"
                  onClick={() => setLanguage(option.code)}
                  aria-pressed={language === option.code}
                  className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition cursor-pointer ${
                    language === option.code ? 'bg-brand text-canvas shadow-xs' : 'text-ink hover:bg-white/70'
                  }`}
                >
                  <span>{option.label}</span>
                  {language === option.code && <Check className="w-3.5 h-3.5 text-accent" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 px-1 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-accent-muted">
              <span className="h-px w-4 bg-accent" />
              {t.nav.shopByCategory}
            </div>
            <nav aria-label={t.nav.categoriesNav} className="space-y-2.5">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isHome ? 'page' : undefined}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-semibold transition ${
                  isHome ? 'border-accent/50 bg-muted text-accent-strong' : 'border-line bg-white text-ink hover:border-accent'
                }`}
              >
                <Home className="h-4 w-4 text-accent-strong" />
                {t.nav.home}
              </Link>
              <CategoryTiles
                categories={shopCategories}
                total={totalProducts}
                activeSlug={currentCategory}
                isActive={isShop}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-[0.2em] text-accent-muted">
              <span className="h-px w-4 bg-accent" />
              {t.nav.account}
            </div>

            {isAdminLoggedIn ? (
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3 text-xs font-semibold uppercase tracking-wider text-canvas"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas/10">
                    <ShieldCheck className="w-4 h-4 text-accent" />
                  </span>
                  <span>{t.nav.adminDashboard}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-accent" />
              </Link>
            ) : (
              <Link
                href="/account"
                onClick={() => setMobileMenuOpen(false)}
                className="group flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3 text-xs font-semibold uppercase tracking-wider text-ink hover:border-accent transition"
              >
                <span className="flex items-center gap-3">
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-muted text-accent-strong">
                    <User className="w-4 h-4" />
                    {currentCustomer && (
                      <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                  </span>
                  <span>
                    {currentCustomer
                      ? `Account (${currentCustomer.fullName.split(' ')[0]})`
                      : `${t.account.signIn} / ${t.account.register}`}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-ink-subtle transition-transform group-hover:translate-x-0.5" />
              </Link>
            )}

          </div>
        </div>

        {/* Drawer footer notice */}
        <div className="flex items-center justify-center gap-2 px-4 py-3.5 border-t border-line bg-muted/60 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
          <Truck className="w-3.5 h-3.5 text-accent-strong" />
          <span>{dt(t.nav.drawerNotice)}</span>
        </div>
      </aside>
    </header>
  );
}
