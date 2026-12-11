/**
 * Admin order list (`GET /api/admin/orders`, admin cookie required).
 * Returns every order, newest first, read page by page so the list is no longer capped at 1,000.
 */

import { listOrders } from '@/core/server/admin-data';
import { adminRoute } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/orders → `{ ok: true, data: Order[] }`. */
export function GET(request: Request) {
  return adminRoute(request, () => listOrders());
}
