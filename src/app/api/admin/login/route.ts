/**
 * Admin sign-in API route (`POST /api/admin/login`, Node runtime).
 * Delegates to `loginAdmin`, which checks `public.admins` on the server, so no admin
 * password or password query ever reaches the browser.
 */

import { NextResponse } from 'next/server';
import { loginAdmin } from '@/core/server/admin-auth';

export const runtime = 'nodejs';

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** POST /api/admin/login  { email, password } → `{ admin }`, or 400/401/503. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const result = await loginAdmin(str(body.email, 201), str(body.password, 201));
  switch (result.status) {
    case 'ok':
      return NextResponse.json({ admin: result.admin });
    case 'invalid':
      return NextResponse.json({ error: 'Enter your admin email and password.' }, { status: 400 });
    case 'unavailable':
      return NextResponse.json({ error: 'Admin sign-in is unavailable right now. Please try again.' }, { status: 503 });
    default:
      return NextResponse.json({ error: 'Incorrect admin email or password.' }, { status: 401 });
  }
}
