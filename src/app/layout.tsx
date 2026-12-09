/**
 * Root App Router layout: loads Fraunces and Plus Jakarta Sans fonts, configures global metadata,
 * and wraps all routes with I18n, Cart, Wishlist providers, storefront chrome, and Vercel Analytics.
 */

import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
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

// Headings: Fraunces, a modern serif that stays readable at small sizes on phones.
// Variable font, so every weight is in one file; `opsz` tunes letter shapes to the size.
const fraunces = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-fraunces',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://melo-bd.vercel.app'),
  title: 'MELO | Curated Lifestyle, Accessories & Little Wonders — Dhaka, Bangladesh',
  description:
    'MELO is your boutique destination for curated lifestyle finds, aesthetic gadgets, French ear clips, and charming accessories in Bangladesh. Card, bKash & Cash on Delivery.',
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
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MELO | Curated Lifestyle, Jewelry & Gadgets • Dhaka',
    description:
      'MELO is your modern destination for jewelry, aesthetic gadgets, toys, and curated lifestyle finds across Bangladesh.',
    images: ['/melo-banner.png'],
  },
};

/** Renders the document shell, context providers, persistent drawers/chrome, and page content. */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jakarta.variable}`}>
      <body className="min-h-screen flex flex-col bg-canvas text-ink antialiased selection:bg-accent/25 selection:text-ink">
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
