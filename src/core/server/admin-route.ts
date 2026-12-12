/**
 * Shared wrapper for the `/api/admin/*` data routes: checks the admin session cookie, reads the
 * JSON body, turns an `AdminDataResult` into a response, and answers 503 when the database is
 * unreachable or not configured. Server-only.
 */

import { NextResponse } from 'next/server';
import type { AdminDataResult } from './admin-data';
import { requireAdmin } from './guards';
import { isSupabaseServerConfigured } from './supabase-admin';

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY_BYTES = 2_000_000;

/** Runs `handler` for a signed-in admin. `body` is the parsed JSON body (undefined for GET/DELETE). */
export async function adminRoute(
  request: Request,
  handler: (body: unknown) => Promise<AdminDataResult<unknown>>,
  options: { readBody?: boolean } = {}
): Promise<NextResponse> {
  const auth = requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: 'The database is not configured.' }, { status: 503 });
  }

  let body: unknown;
  if (options.readBody) {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 });
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }
  }

  try {
    const result = await handler(body);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
    const data = result.data;
    return NextResponse.json(data === undefined ? { ok: true } : { ok: true, data }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'The database is unavailable right now. Please try again.' }, { status: 503 });
  }
}

/** Reads a named field of a JSON object body (`{ products: [...] }` → the array). */
export const field = (body: unknown, name: string): unknown =>
  body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>)[name] : undefined;
