/**
 * Admin delivery settings save (`PUT /api/admin/delivery-settings`, admin cookie required).
 * Body `{ settings }`: replaces the `delivery_settings` row in `public.store_content`.
 */

import { saveDeliverySettings } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** PUT /api/admin/delivery-settings  { settings } → `{ ok: true }`. */
export function PUT(request: Request) {
  return adminRoute(request, (body) => saveDeliverySettings(field(body, 'settings')), { readBody: true });
}
