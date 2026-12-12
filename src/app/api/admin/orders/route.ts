/**
 * Admin order list (`GET /api/admin/orders`) and manual order save (`POST`), admin cookie required.
 * Returns every order, newest first, read page by page so the list is no longer capped at 1,000.
 */

import { insertAdminOrder, listOrders } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/orders → `{ ok: true, data: Order[] }`. */
export function GET(request: Request) {
  return adminRoute(request, () => listOrders());
}

/** POST /api/admin/orders  { order } → `{ ok: true }`. Manual WhatsApp / Messenger orders. */
export function POST(request: Request) {
  return adminRoute(request, (body) => insertAdminOrder(field(body, 'order')), { readBody: true });
}
