/**
 * Signed-in customer profile (`GET /api/customer/me`, Node runtime).
 * Reads the `melo_customer_session` cookie and returns that customer's profile, never the password.
 */

import { NextResponse } from 'next/server';
import { getCustomerProfile } from '@/core/server/customer-auth';
import { requireCustomer } from '@/core/server/guards';
import { clearSessionCookie } from '@/core/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/customer/me → `{ customer }`, 401 without a valid session or account, or 503. */
export async function GET(request: Request) {
  const auth = requireCustomer(request);
  if (!auth.ok) return auth.response;

  try {
    const customer = await getCustomerProfile(auth.session.sub);
    if (!customer) {
      // The account was removed: end the session too.
      const response = NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
      clearSessionCookie(response, 'customer');
      return response;
    }
    return NextResponse.json({ customer }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Your account is unavailable right now. Please try again.' }, { status: 503 });
  }
}
