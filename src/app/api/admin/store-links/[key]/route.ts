/**
 * Admin link removal (`DELETE /api/admin/store-links/[key]`, admin cookie required).
 */

import { deleteStoreLink } from '@/core/server/admin-data';
import { adminRoute } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ key: string }> };

/** DELETE /api/admin/store-links/[key] → `{ ok: true }`. */
export async function DELETE(request: Request, { params }: Params) {
  const { key } = await params;
  return adminRoute(request, () => deleteStoreLink(key));
}
