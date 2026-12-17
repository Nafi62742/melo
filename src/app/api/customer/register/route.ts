/**
 * Customer registration API route (`POST /api/customer/register`, Node runtime).
 * Delegates to `registerCustomer` and returns 201 `{ customer }` (setting the `melo_customer_session` cookie), `{ offline: true }`, or 400/409/503 errors.
 */

import { NextResponse } from 'next/server';
import { EN } from '@/core/i18n/en';
import { signedInResponse } from '@/core/server/customer-session';
import { registerCustomer } from '@/core/server/customer-auth';

export const runtime = 'nodejs';

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * POST /api/customer/register  { fullName, phone, password, email?, address, deliveryZone }
 * Validates every field, hashes the password, and refuses to overwrite an existing account.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: EN.messages.invalidRequest }, { status: 400 });
  }

  try {
    const result = await registerCustomer({
      fullName: str(body.fullName, 200),
      phone: str(body.phone, 40),
      password: str(body.password, 200),
      email: str(body.email, 200),
      address: str(body.address, 500),
      deliveryZone: str(body.deliveryZone, 20),
    });
    switch (result.status) {
      case 'ok':
        return signedInResponse(result.customer, { status: 201 });
      case 'offline':
        return NextResponse.json({ offline: true });
      case 'invalid':
        return NextResponse.json({ errors: result.errors }, { status: 400 });
      case 'conflict':
        return NextResponse.json({ errors: result.errors }, { status: 409 });
      default:
        return NextResponse.json({ error: EN.messages.registerFailed }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: EN.messages.registerUnavailable }, { status: 503 });
  }
}
