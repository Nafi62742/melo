/** Storefront catalogue route (`/shop`), supporting `?category=<slug>` filtering inside `CatalogFeature`. */

import { Suspense } from 'react';
import { CatalogFeature } from '@/features/catalog/catalog.feature';
import { ORDER_LINE_BN } from '@/core/utils/site.util';

export const metadata = {
  title: 'Shop All Curated Finds, Gadgets & Gifts | MELO Bangladesh',
  description: `Browse our full collection of lifestyle wonders, aesthetic gadgets, ear clips, and accessories. গয়না, কানের দুল, আংটি, ব্রেসলেট ও গ্যাজেট কিনুন। ${ORDER_LINE_BN}`,
  alternates: { canonical: '/shop' },
};

/** Mounts `CatalogFeature` inside a Suspense boundary for query-string reading. */
export default function ShopPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-neutral-400">Loading collection...</div>}>
      <CatalogFeature />
    </Suspense>
  );
}

