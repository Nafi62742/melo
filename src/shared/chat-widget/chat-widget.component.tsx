'use client';

/**
 * Floating storefront chat launcher mounted in the root layout (hidden on `/admin` routes).
 * Syncs WhatsApp, Messenger, Facebook, and custom chat links from `storeLinkService` (Supabase/localStorage).
 */

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/core/i18n/i18n.context';
import { MessageCircle, Send, X, Sparkles, PhoneCall, ExternalLink } from 'lucide-react';
import { storeLinkService, STORE_LINKS_UPDATED_EVENT } from '@/core/services/store-link.service';
import { StoreLink, DEFAULT_STORE_LINKS } from '@/core/models/store-link.model';

/** Renders the bottom-right chat launcher and hover/tap popup card with active support channels. */
export function ChatWidget() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);

  // Mobile: the card opens with a tap, so a tap anywhere else closes it.
  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideTap = (event: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideTap);
    return () => document.removeEventListener('pointerdown', closeOnOutsideTap);
  }, [isOpen]);
  const [links, setLinks] = useState<StoreLink[]>(DEFAULT_STORE_LINKS);

  useEffect(() => {
    const refreshLinks = () => {
      setLinks([...storeLinkService.getAllLinks()]);
    };

    refreshLinks();
    void storeLinkService.syncFromDatabase().then((remote) => {
      setLinks([...remote]);
    });

    window.addEventListener(STORE_LINKS_UPDATED_EVENT, refreshLinks);
    return () => {
      window.removeEventListener(STORE_LINKS_UPDATED_EVENT, refreshLinks);
    };
  }, []);

  const whatsappLink = links.find((l) => l.key === 'whatsapp' && l.isActive && l.url);
  const messengerLink = links.find((l) => l.key === 'messenger' && l.isActive && l.url);
  const facebookLink = links.find((l) => l.key === 'facebook' && l.isActive && l.url);
  const customChatLinks = links.filter(
    (l) => l.category === 'chat' && l.isActive && l.url && l.key !== 'whatsapp' && l.key !== 'messenger'
  );

  const whatsappUrl = whatsappLink
    ? whatsappLink.url.includes('?')
      ? whatsappLink.url
      : `${whatsappLink.url}?text=${encodeURIComponent(
          t.chatWidget.waPrefill
        )}`
    : '';
  const facebookUrl = facebookLink?.url || messengerLink?.url || 'https://www.facebook.com/profile.php?id=61596527274952';
  const messengerUrl = messengerLink?.url || facebookUrl;

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  if (!whatsappUrl && !messengerUrl && !facebookUrl && customChatLinks.length === 0) {
    return null;
  }

  return (
    <div
      ref={widgetRef}
      // The wrapper is as big as the (hidden) card, so it must not catch taps itself: otherwise an
      // invisible box over the lower right of a phone screen swallows taps on the page below.
      // z-30: below the sticky header (z-40), so the open mobile menu inside it covers the chat button.
      className="pointer-events-none fixed bottom-4 right-4 lg:bottom-6 lg:right-6 z-30 flex flex-col items-end"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setIsOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setIsOpen(false)}
    >
      {/* Hover / Click Popup Card */}
      <div
        inert={!isOpen}
        className={`mb-3 w-72 sm:w-80 max-w-[calc(100vw-2rem)] border border-accent bg-canvas shadow-2xl transition-all duration-300 origin-bottom-right ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 scale-95 translate-y-2 pointer-events-none'
        }`}
      >
        {/* Popup Header */}
        <div className="bg-night px-4 py-3.5 text-canvas flex items-center justify-between border-b border-night-line">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <div>
              <div className="font-serif-display text-base font-medium tracking-wide text-canvas leading-none">
                {t.chatWidget.title}
              </div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-accent mt-1">
                {t.chatWidget.subtitle}
              </div>
            </div>
          </div>

          <button
            onClick={() => setIsOpen(false)}
            className="-m-2 flex h-10 w-10 cursor-pointer items-center justify-center text-ink-subtle transition hover:text-white"
            aria-label={t.chatWidget.closePopup}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Popup Body */}
        <div className="p-4 space-y-3 bg-white">
          <div className="flex items-start gap-2 text-xs text-ink-muted bg-canvas border border-line p-3">
            <Sparkles className="w-4 h-4 text-accent flex-shrink-0 mt-0.5" />
            <span>
              {t.chatWidget.intro}
            </span>
          </div>

          {/* WhatsApp Chat Option */}
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between border border-line bg-white p-3 hover:border-emerald-600 hover:bg-emerald-50/30 transition group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink group-hover:text-emerald-800">
                    {whatsappLink?.label || t.chatWidget.chatWhatsApp}
                  </div>
                  <div className="text-[10px] text-ink-muted">{t.chatWidget.waReplies}</div>
                </div>
              </div>
              <Send className="w-3.5 h-3.5 text-ink-subtle group-hover:text-emerald-700 group-hover:translate-x-0.5 transition" />
            </a>
          )}

          {/* Facebook Messenger Option */}
          {messengerUrl && (
            <a
              href={messengerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between border border-line bg-white p-3 hover:border-blue-600 hover:bg-blue-50/30 transition group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0084FF] text-white shadow-xs">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink group-hover:text-blue-800">
                    {messengerLink?.label || t.chatWidget.chatMessenger}
                  </div>
                  <div className="text-[10px] text-ink-muted">{t.chatWidget.fbOfficial}</div>
                </div>
              </div>
              <Send className="w-3.5 h-3.5 text-ink-subtle group-hover:text-blue-600 group-hover:translate-x-0.5 transition" />
            </a>
          )}

          {/* Any Additional Custom Chat Channels Added in Admin */}
          {customChatLinks.map((custom) => (
            <a
              key={custom.key}
              href={custom.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between border border-line bg-white p-3 hover:border-accent hover:bg-canvas transition group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-night text-accent shadow-xs">
                  <ExternalLink className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink group-hover:text-accent-strong">
                    {custom.label}
                  </div>
                  <div className="text-[10px] text-ink-muted">{t.chatWidget.directLink}</div>
                </div>
              </div>
              <Send className="w-3.5 h-3.5 text-ink-subtle group-hover:text-accent-strong group-hover:translate-x-0.5 transition" />
            </a>
          ))}
        </div>
      </div>

      {/* Floating Bottom-Right Hovering Action Buttons */}
      <div className="pointer-events-auto flex items-center gap-2.5">
        {/* Quick Direct WhatsApp Floating Circle */}
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.chatWidget.chatWhatsApp}
            title={t.chatWidget.chatWhatsApp}
            className="hidden lg:flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 hover:scale-105 transition-all"
          >
            <PhoneCall className="w-4 h-4" />
          </a>
        )}

        {/* Quick Direct Messenger Floating Circle */}
        {messengerUrl && (
          <a
            href={messengerUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.chatWidget.chatFacebook}
            title={t.chatWidget.chatFacebook}
            className="hidden lg:flex h-11 w-11 items-center justify-center rounded-full bg-[#0084FF] text-white shadow-lg hover:bg-blue-600 hover:scale-105 transition-all"
          >
            <MessageCircle className="w-4 h-4" />
          </a>
        )}

        {/* Mobile: one button that opens the card with every chat option */}
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-label={isOpen ? t.chatWidget.closeOptions : t.chatWidget.chatWithUs}
          className="lg:hidden flex h-12 w-12 items-center justify-center rounded-full border border-accent bg-night text-canvas shadow-xl active:scale-95 transition cursor-pointer"
        >
          {isOpen ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5 text-accent" />}
        </button>

        {/* Desktop: Main Boutique Chat Direct Button */}
        <a
          href={facebookUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.chatWidget.chatWithUsFacebook}
          title={t.chatWidget.chatWithUsFacebook}
          className="hidden lg:flex items-center gap-2 rounded-full border border-accent bg-night px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-canvas shadow-xl hover:bg-accent-strong hover:border-accent-strong transition-all cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 text-accent" />
          <span className="hidden sm:inline">{t.chatWidget.chatWithUsShort}</span>
        </a>
      </div>
    </div>
  );
}
