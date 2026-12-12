/**
 * Signed-in customer's own orders (`GET /api/customer/orders`, customer cookie required).
 * Answers `{ orders }` (newest first), `{ offline: true }` without a database, 401 or 503.
 */

import { NextResponse } from 'next/server';
import { requireCustomer } from '@/core/server/guards';
import { getCustomerProfile } from '@/core/server/customer-auth';
import { listCustomerOrders } from '@/core/server/customer-orders';
import { isSupabaseServerConfigured } from '@/core/server/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const auth = requireCustomer(request);
  if (!auth.ok) return auth.response;
  if (!isSupabaseServerConfigured()) return NextResponse.json({ offline: true });
  try {
    const profile = await getCustomerProfile(auth.session.sub);
    if (!profile) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
    const orders = await listCustomerOrders(UUID.test(profile.id) ? profile.id : null, profile.phone);
    return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Your orders are unavailable right now.' }, { status: 503 });
  }
}
