'use client';

/**
 * Client-only loader for `AdminFeature` (`ssr: false`), keeping admin storage/browser APIs
 * and dashboard bundles out of SSR. Used by `/admin` and `/admin/orders`.
 */

import dynamic from 'next/dynamic';

const AdminFeature = dynamic(
  () => import('@/features/admin/admin.feature').then((m) => m.AdminFeature),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-7 h-7 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
        <span className="text-sm text-slate-500">Loading admin…</span>
      </div>
    ),
  }
);

/** Dynamically renders `AdminFeature` in the browser, optionally starting on `orders` or `operations`. */
export function AdminClient({
  initialSection = 'store',
}: {
  initialSection?: 'store' | 'orders' | 'operations';
}) {
  return <AdminFeature initialSection={initialSection} />;
}
