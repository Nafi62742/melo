/**
 * Admin product saves (`POST /api/admin/products`, admin cookie required).
 * Body `{ products: Product[] }`: inserts or replaces each row by `id`. Rows without `stock` keep the stored stock.
 */

import { upsertProducts } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/admin/products  { products } → `{ ok: true }`, or 400/401/502/503. */
export function POST(request: Request) {
  return adminRoute(request, (body) => upsertProducts(field(body, 'products')), { readBody: true });
}
