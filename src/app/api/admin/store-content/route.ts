/**
 * Admin homepage content save (`PUT /api/admin/store-content`, admin cookie required).
 * Body `{ content }`: replaces the `home_content` row in `public.store_content`.
 */

import { saveStoreContent } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** PUT /api/admin/store-content  { content } → `{ ok: true }`. */
export function PUT(request: Request) {
  return adminRoute(request, (body) => saveStoreContent(field(body, 'content')), { readBody: true });
}
