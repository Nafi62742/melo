/**
 * Admin changes to one product (`/api/admin/products/[id]`, admin cookie required).
 * `PATCH { fields }` changes only the given columns; `DELETE` removes the product.
 */

import { deleteProduct, patchProduct } from '@/core/server/admin-data';
import { adminRoute, field } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/admin/products/[id]  { fields } → `{ ok: true, data: { found } }`. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return adminRoute(request, (body) => patchProduct(id, field(body, 'fields')), { readBody: true });
}

/** DELETE /api/admin/products/[id] → `{ ok: true }`. */
export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params;
  return adminRoute(request, () => deleteProduct(id));
}
