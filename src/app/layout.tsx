/**
 * Root App Router layout: loads the Plus Jakarta Sans font, configures global metadata,
 * and wraps all routes with I18n, Cart, Wishlist providers, storefront chrome, and Vercel Analytics.
 */

import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Suspense } from 'react';
import './globals.css';
import { I18nProvider } from '@/core/i18n/i18n.context';
import { CartProvider } from '@/core/services/cart.context';
import { WishlistProvider } from '@/core/services/wishlist.context';
import { Navbar } from '@/shared/navbar/navbar.component';
import { Footer } from '@/shared/footer/footer.component';
import { CartDrawer } from '@/shared/cart-drawer/cart-drawer.component';
import { WishlistDrawer } from '@/shared/wishlist-drawer/wishlist-drawer.component';
import { ChatWidget } from '@/shared/chat-widget/chat-widget.component';
import { Analytics } from '@vercel/analytics/next';
import { ORDER_LINE_BN, SITE_LOGO_PATH, SITE_URL } from '@/core/utils/site.util';

// One family for text and headings; headings use the heavier weights.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'MELO (ম্যালো) | Jewelry, Gadgets & Curated Finds — Dhaka, Bangladesh',
  // English first, then the Bangla words people search with: pages render in English for search
  // engines, so this is how a Bangla search finds the store.
  description: `MELO brings you everyday jewelry, handy gadgets and fun little finds in Bangladesh. bKash and Cash on Delivery nationwide. ম্যালো: গয়না, কানের দুল, আংটি, ব্রেসলেট ও গ্যাজেট। ${ORDER_LINE_BN}`,
  applicationName: 'MELO',
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/melo_icon_192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/melo_icon_512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon-32x32.png',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'MELO | Curated Lifestyle, Jewelry & Gadgets • Dhaka',
    description:
      'MELO is your modern destination for jewelry, aesthetic gadgets, toys, and curated lifestyle finds across Bangladesh.',
    images: [
      {
        url: '/melo-banner.png',
        width: 1200,
        height: 630,
        alt: 'MELO — Jewelry, Gadgets & Curated Finds',
      },
    ],
    type: 'website',
    siteName: 'MELO',
    locale: 'en_US',
    alternateLocale: ['bn_BD'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MELO | Curated Lifestyle, Jewelry & Gadgets • Dhaka',
    description:
      'MELO is your modern destination for jewelry, aesthetic gadgets, toys, and curated lifestyle finds across Bangladesh.',
    images: ['/melo-banner.png'],
  },
};

/**
 * Structured data for search engines: the store's name (also in Bangla) and its logo, which
 * Google can show next to results, plus the shop search so Google can offer a search box.
 */
const SITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'MELO',
      alternateName: ['ম্যালো', 'MELO Bangladesh'],
      url: SITE_URL,
      logo: `${SITE_URL}${SITE_LOGO_PATH}`,
      sameAs: ['https://www.facebook.com/profile.php?id=61596527274952', 'https://instagram.com/melobangladesh'],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'MELO',
      alternateName: ['ম্যালো', 'MELO Bangladesh'],
      url: SITE_URL,
      inLanguage: ['en', 'bn'],
      publisher: { '@id': `${SITE_URL}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/shop?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ],
};

/** Renders the document shell, context providers, persistent drawers/chrome, and page content. */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen flex flex-col bg-canvas text-ink antialiased selection:bg-accent/25 selection:text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD).replace(/</g, '\\u003c') }}
        />
        <I18nProvider>
          <CartProvider>
            <WishlistProvider>
              <Suspense fallback={<div className="h-24 bg-canvas border-b border-line" />}>
                <Navbar />
              </Suspense>
              <main className="flex-1">{children}</main>
              <Footer />
              <CartDrawer />
              <WishlistDrawer />
              <ChatWidget />
            </WishlistProvider>
          </CartProvider>
        </I18nProvider>
        <Analytics />
      </body>
    </html>
  );
}
