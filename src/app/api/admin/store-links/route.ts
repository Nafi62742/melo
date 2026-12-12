/**
 * Admin chat and social link saves (`POST /api/admin/store-links`, admin cookie required).
 * Body `{ links: [{ key, label, url, category, is_active }] }`: inserts or replaces each row by `key`.
 */

import { upsertStoreLinks } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/admin/store-links  { links } → `{ ok: true }`. */
export function POST(request: Request) {
  return adminRoute(request, (body) => upsertStoreLinks(field(body, 'links')), { readBody: true });
}
