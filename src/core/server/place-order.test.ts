/** Server checkout: totals come from the database, the stock is taken safely, tampering is refused. */

import { POST as ordersPOST } from '@/app/api/orders/route';
import { priceOrder } from './order-pricing';
import { cleanOrderRequest } from './place-order';
import { DEFAULT_DELIVERY_SETTINGS } from '@/core/data/delivery.data';
import { Product } from '@/core/models/product.model';

const env = process.env as Record<string, string | undefined>;
const ORIGINAL_ENV = { ...process.env };

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let reply: (call: Call) => Response;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const bud: Product = {
  id: 'p1',
  name: 'Bud',
  slug: 'bud',
  description: '',
  category: 'earrings',
  categoryName: 'Earrings',
  priceBDT: 240,
  costPriceCNY: 66,
  stock: 3,
  imageUrl: '/x.webp',
};

const order = (over: Record<string, unknown> = {}) => ({
  id: 'ord-1765500000000',
  orderNumber: 'MELO-261212-ABCDE',
  customer: { fullName: 'Rina', phone: '01712345678', address: 'House 1, Dhanmondi', deliveryZone: 'inside_dhaka' },
  // A tampered price and total: the server must ignore the price and refuse the total.
  items: [{ product: { ...bud, priceBDT: 1 }, quantity: 2 }],
  subtotal: 2,
  deliveryFee: 0,
  total: 480 + 60 + 10,
  paymentMethod: 'cod',
  ...over,
});

const post = (body: unknown) =>
  ordersPOST(new Request('http://localhost/api/orders', { method: 'POST', body: JSON.stringify({ order: body }) }));

beforeEach(() => {
  env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  calls = [];
  reply = (call) => {
    if (call.url.includes('/products?select=*')) return json([bud]);
    if (call.url.includes('store_content')) return json([]);
    if (call.url.includes('rpc/place_order')) return json({ stock: { p1: 1 } });
    return json([]);
  };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), method: init?.method || 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('priceOrder', () => {
  const s = DEFAULT_DELIVERY_SETTINGS;
  it('uses database prices, delivery and COD fee', () => {
    const r = priceOrder([{ productId: 'p1', quantity: 2 }], [bud], s, 'inside_dhaka', 'cod');
    expect(r).toMatchObject({ ok: true, subtotal: 480, deliveryFee: 60, codFee: 10, total: 550 });
  });
  it('merges repeated lines before checking stock', () => {
    const r = priceOrder([{ productId: 'p1', quantity: 2 }, { productId: 'p1', quantity: 2 }], [bud], s, 'inside_dhaka', 'bkash');
    expect(r).toEqual({ ok: false, code: 'out_of_stock', productId: 'p1' });
  });
  it('refuses unknown products and silly quantities', () => {
    expect(priceOrder([{ productId: 'nope', quantity: 1 }], [bud], s, 'inside_dhaka', 'cod')).toMatchObject({ code: 'missing_product' });
    expect(priceOrder([{ productId: 'p1', quantity: 0 }], [bud], s, 'inside_dhaka', 'cod')).toMatchObject({ code: 'bad_request' });
    expect(priceOrder([{ productId: 'p1', quantity: 1.5 }], [bud], s, 'inside_dhaka', 'cod')).toMatchObject({ code: 'bad_request' });
  });
});

describe('cleanOrderRequest', () => {
  it('accepts a normal order and drops a card payment or bad phone', () => {
    expect(cleanOrderRequest(order())).not.toBeNull();
    expect(cleanOrderRequest(order({ paymentMethod: 'card' }))).toBeNull();
    expect(cleanOrderRequest(order({ customer: { ...order().customer, phone: 'abc' } }))).toBeNull();
  });
});

describe('POST /api/orders', () => {
  it('saves with server totals through place_order', async () => {
    const res = await post(order());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.order).toMatchObject({ subtotal: 480, deliveryFee: 60, total: 550, status: 'pending' });
    expect(body.order.items[0].product.priceBDT).toBe(240);
    expect(body.stock).toEqual({ p1: 1 });
    const rpc = calls.find((c) => c.url.endsWith('rpc/place_order'))!.body as { p_items: unknown[]; p_order: { total: number } };
    expect(rpc.p_items).toEqual([{ productId: 'p1', quantity: 2, unitPrice: 240 }]);
    expect(rpc.p_order.total).toBe(550);
  });

  it('refuses a total that does not match, and tells the browser the real one', async () => {
    const res = await post(order({ total: 70 }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'total_changed', totals: { total: 550 } });
    expect(calls.some((c) => c.url.includes('rpc/'))).toBe(false);
  });

  it('passes on stock and price errors raised inside the database', async () => {
    reply = (call) =>
      call.url.includes('rpc/place_order')
        ? json({ code: 'P0001', message: 'out_of_stock:p1' }, 400)
        : call.url.includes('/products?select=*')
        ? json([bud])
        : json([]);
    const res = await post(order());
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'out_of_stock', productId: 'p1' });
  });

  it('falls back to compare-and-set stock before 06_secure_orders.sql, and gives stock back if saving fails', async () => {
    let stock = 3;
    reply = (call) => {
      if (call.url.includes('rpc/place_order')) return json({ code: 'PGRST202', message: 'not found' }, 404);
      if (call.url.includes('/products?select=*')) return json([bud]);
      if (call.url.includes('products?select=stock')) return json([{ stock }]);
      if (call.method === 'PATCH') {
        stock = (call.body as { stock: number }).stock;
        return json([{ stock }]);
      }
      if (call.url.endsWith('/orders')) return json({ message: 'down' }, 500);
      return json([]);
    };
    const res = await post(order());
    expect(res.status).toBe(502);
    expect(stock).toBe(3); // taken (3 → 1) and given back
  });

  it('rejects junk', async () => {
    expect((await post({ hello: 1 })).status).toBe(400);
  });
});
