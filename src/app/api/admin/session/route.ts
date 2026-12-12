/**
 * Admin session check (`GET /api/admin/session`, Node runtime).
 * The admin dashboard asks this on load: the httpOnly cookie, not a browser storage flag,
 * decides whether someone is signed in as admin.
 */

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/core/server/guards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/session → `{ admin: { email } }`, or 401 without a valid admin cookie. */
export function GET(request: Request) {
  const auth = requireAdmin(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ admin: { email: auth.session.sub } }, { headers: { 'Cache-Control': 'no-store' } });
}
