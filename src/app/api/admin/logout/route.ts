/**
 * Admin sign-out API route (`POST /api/admin/logout`, Node runtime).
 * Expires the `melo_admin_session` cookie. Always succeeds, even without a session.
 */

import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/core/server/session';

export const runtime = 'nodejs';

/** POST /api/admin/logout → `{ ok: true }` and an expired admin cookie. */
export function POST() {
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, 'admin');
  return response;
}
