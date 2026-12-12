/**
 * Customer sign-out API route (`POST /api/customer/logout`, Node runtime).
 * Expires the `melo_customer_session` cookie. Always succeeds, even without a session.
 */

import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/core/server/session';

export const runtime = 'nodejs';

/** POST /api/customer/logout → `{ ok: true }` and an expired customer cookie. */
export function POST() {
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, 'customer');
  return response;
}
