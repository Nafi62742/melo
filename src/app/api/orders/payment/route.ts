/**
 * Add a bKash TrxID to an order (`POST /api/orders/payment`, body `{ orderNumber, trxId }`).
 * The signed-in owner may change it; anyone tracking by order number may only add the first one.
 * Answers `{ ok: true }`, `{ offline: true }`, 400, 403, 404 or 503.
 */

import { NextResponse } from 'next/server';
import { addPaymentDetails } from '@/core/server/customer-orders';
import { getCustomerProfile } from '@/core/server/customer-auth';
import { readSession } from '@/core/server/session';
import { isSupabaseServerConfigured } from '@/core/server/supabase-admin';
import { ORDER_NUMBER_PATTERN } from '@/core/utils/order-number.util';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { orderNumber?: unknown; trxId?: unknown } | null;
  const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
  const trxId = typeof body?.trxId === 'string' ? body.trxId.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (!ORDER_NUMBER_PATTERN.test(orderNumber) || trxId.length < 6 || trxId.length > 15) {
    return NextResponse.json({ error: 'Please check the TrxID.' }, { status: 400 });
  }
  if (!isSupabaseServerConfigured()) return NextResponse.json({ offline: true });
  try {
    const session = readSession(request, 'customer');
    const profile = session ? await getCustomerProfile(session.sub) : null;
    const owner = profile ? { customerId: UUID.test(profile.id) ? profile.id : null, phone: profile.phone } : null;
    const result = await addPaymentDetails(orderNumber, trxId, owner);
    if (result === 'ok') return NextResponse.json({ ok: true });
    return NextResponse.json(
      { error: result === 'not_found' ? 'Order not found.' : 'This order’s payment can no longer be changed here. Please contact us.' },
      { status: result === 'not_found' ? 404 : 403 }
    );
  } catch {
    return NextResponse.json({ error: 'Saving the TrxID is unavailable right now.' }, { status: 503 });
  }
}
