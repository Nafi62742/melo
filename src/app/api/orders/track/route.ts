/**
 * Public order tracking (`POST /api/orders/track`, body `{ query }`): one order by its MELO order
 * number or courier tracking number, with the customer's details masked.
 * Answers `{ order }`, `{ order: null }`, `{ offline: true }` without a database, or 503.
 */

import { NextResponse } from 'next/server';
import { trackOrder } from '@/core/server/customer-orders';
import { isSupabaseServerConfigured } from '@/core/server/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  const query = typeof body?.query === 'string' ? body.query.slice(0, 60) : '';
  if (!isSupabaseServerConfigured()) return NextResponse.json({ offline: true });
  try {
    return NextResponse.json({ order: query ? await trackOrder(query) : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Tracking is unavailable right now.' }, { status: 503 });
  }
}
