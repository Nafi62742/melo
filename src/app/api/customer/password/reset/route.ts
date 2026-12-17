/**
 * Reset-password API route (`POST /api/customer/password/reset`, Node runtime).
 * `{ token, password }` → `{ customer }` with the customer signed in, or 400/503 errors.
 */

import { NextResponse } from 'next/server';
import { EN } from '@/core/i18n/en';
import { signedInResponse } from '@/core/server/customer-session';
import { RESET_MESSAGES, resetPassword } from '@/core/server/password-reset';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: EN.messages.invalidRequest }, { status: 400 });
  }
  const token = typeof body.token === 'string' ? body.token.slice(0, 1024) : '';
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';

  try {
    const result = await resetPassword(token, password);
    if (result.status === 'ok') return signedInResponse(result.customer);
    if (result.status === 'invalid_password') {
      return NextResponse.json({ errors: { password: result.error } }, { status: 400 });
    }
    return NextResponse.json({ error: RESET_MESSAGES.invalidLink }, { status: 400 });
  } catch (error) {
    console.error('[password-reset] Reset failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: RESET_MESSAGES.unavailable }, { status: 503 });
  }
}
