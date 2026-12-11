/**
 * Admin order update (`PATCH /api/admin/orders/[id]`, admin cookie required).
 * Body `{ fields }`: status, payment status, courier tracking, dispatch/delivery times and the linked customer only.
 */

import { patchOrder } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/admin/orders/[id]  { fields } → `{ ok: true, data: { found } }`. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return adminRoute(request, (body) => patchOrder(id, field(body, 'fields')), { readBody: true });
}
