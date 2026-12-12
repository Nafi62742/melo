/**
 * Customer checkout (`POST /api/orders`). Body `{ order }`.
 * The server recalculates every price and total and takes the stock (see `core/server/place-order.ts`).
 * Answers:
 * - 200 `{ success: true, order, stock }` — saved; `order` holds the server's totals.
 * - 200 `{ success: true, offline: true }` — no database configured (offline copy).
 * - 409 `{ success: false, code, productId?, totals? }` — price, stock or total changed.
 * - 400 / 502 `{ success: false, code }` — bad request or database problem.
 */

import { NextResponse } from 'next/server';
import { placeOrder } from '@/core/server/place-order';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 200_000;

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, code: 'bad_request' }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ success: false, code: 'bad_request' }, { status: 400 });
  }
  const result = await placeOrder((body as { order?: unknown } | null)?.order);
  if (!result.ok) {
    const { status, ...rest } = result;
    return NextResponse.json({ success: false, ...rest }, { status });
  }
  return NextResponse.json({ success: true, ...result });
}
