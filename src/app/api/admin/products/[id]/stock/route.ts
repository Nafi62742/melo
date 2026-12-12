/**
 * Admin stock change for one product (`POST /api/admin/products/[id]/stock`, admin cookie required).
 * Body `{ delta }`. Uses compare-and-set, so a change made at the same time is never lost.
 */

import { adjustProductStock } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

/** POST /api/admin/products/[id]/stock  { delta } → `{ ok: true, data: { stock } }` (`stock` null when the product is missing). */
export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  return adminRoute(request, (body) => adjustProductStock(id, field(body, 'delta')), { readBody: true });
}
