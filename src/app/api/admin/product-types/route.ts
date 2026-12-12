/**
 * Admin product-type saves (`POST /api/admin/product-types`, admin cookie required).
 * Body `{ productTypes: [{ slug, name, description }] }`: inserts or replaces each row by `slug`.
 */

import { upsertProductTypes } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/admin/product-types  { productTypes } → `{ ok: true }`. */
export function POST(request: Request) {
  return adminRoute(request, (body) => upsertProductTypes(field(body, 'productTypes')), { readBody: true });
}
