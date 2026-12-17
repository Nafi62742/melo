/**
 * Customer sign-in API route (`POST /api/customer/login`, Node runtime).
 * Delegates to `loginCustomer` and returns `{ customer }` (setting the `melo_customer_session` cookie),
 * `{ offline: true }`, or 400/401/503 errors.
 */

import { NextResponse } from 'next/server';
import { EN } from '@/core/i18n/en';
import { signedInResponse } from '@/core/server/customer-session';
import { loginCustomer } from '@/core/server/customer-auth';

export const runtime = 'nodejs';

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * POST /api/customer/login  { identifier, password }
 * Checks the password on the server against the hashed value. Never returns the password.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: EN.messages.invalidRequest }, { status: 400 });
  }

  try {
    const result = await loginCustomer(str(body.identifier, 200), str(body.password, 200));
    switch (result.status) {
      case 'ok':
        return signedInResponse(result.customer);
      case 'offline':
        return NextResponse.json({ offline: true });
      case 'invalid':
        return NextResponse.json({ errors: result.errors }, { status: 400 });
      default:
        // Same message whether the account or the password is wrong.
        return NextResponse.json({ error: EN.messages.wrongCredentials }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: EN.messages.signInUnavailable }, { status: 503 });
  }
}
