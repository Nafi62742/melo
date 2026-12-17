/**
 * Forgot-password API route (`POST /api/customer/password/forgot`, Node runtime).
 * `{ identifier, language }` → `{ sent: true }` whether or not an account matched (plus `devLink`
 * in local development without email), `{ offline: true }`, or 429/503 errors.
 */

import { NextResponse } from 'next/server';
import { EN } from '@/core/i18n/en';
import { RESET_MESSAGES, requestPasswordReset } from '@/core/server/password-reset';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: EN.messages.invalidRequest }, { status: 400 });
  }
  const identifier = typeof body.identifier === 'string' ? body.identifier.slice(0, 200) : '';
  const language = body.language === 'bn' ? 'bn' : 'en';

  try {
    const result = await requestPasswordReset(identifier, language);
    switch (result.status) {
      case 'sent':
        return NextResponse.json({ sent: true, devLink: result.devLink });
      case 'offline':
        return NextResponse.json({ offline: true });
      case 'too_soon':
        return NextResponse.json({ error: RESET_MESSAGES.tooSoon }, { status: 429 });
      default:
        return NextResponse.json({ unavailable: true }, { status: 503 });
    }
  } catch (error) {
    console.error('[password-reset] Forgot-password failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: RESET_MESSAGES.unavailable }, { status: 503 });
  }
}
