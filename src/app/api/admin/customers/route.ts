/**
 * Admin customer list (`GET /api/admin/customers`, admin cookie required).
 * Returns every customer, newest first, without passwords.
 */

import { listCustomers } from '@/core/server/admin-data';
import { adminRoute } from '@/core/server/admin-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/customers → `{ ok: true, data: CustomerRow[] }`. */
export function GET(request: Request) {
  return adminRoute(request, () => listCustomers());
}
