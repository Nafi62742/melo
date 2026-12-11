/**
 * Admin product-type removal (`DELETE /api/admin/product-types/[slug]`, admin cookie required).
 */

import { deleteProductType } from '@/core/server/admin-data';
import { adminRoute } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

/** DELETE /api/admin/product-types/[slug] → `{ ok: true }`. */
export async function DELETE(request: Request, { params }: Params) {
  const { slug } = await params;
  return adminRoute(request, () => deleteProductType(slug));
}
