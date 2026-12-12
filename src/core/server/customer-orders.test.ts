/** Customer order routes: own orders only, masked public tracking, TrxID rules, server-side stats. */

import { GET as myOrdersGET } from '@/app/api/customer/orders/route';
import { POST as trackPOST } from '@/app/api/orders/track/route';
import { POST as paymentPOST } from '@/app/api/orders/payment/route';
import { CUSTOMER_SESSION_COOKIE, createSessionToken } from './session';
import { linkOrderToCustomer } from './customer-orders';
import { Order } from '@/core/models/order.model';

const env = process.env as Record<string, string | undefined>;
const ORIGINAL_ENV = { ...process.env };

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let reply: (call: Call) => Response;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const CUSTOMER_ID = '11111111-2222-4333-8444-555555555555';
const customerRow = {
  id: CUSTOMER_ID,
  phone: '01712345678',
  email: null,
  full_name: 'Rina Akter',
  password: 'x',
  default_address: 'House 1, Dhanmondi',
  delivery_zone: 'inside_dhaka',
  total_orders: 0,
  total_spent: 0,
  saved_trx_ids: [],
  created_at: '2026-12-01T00:00:00Z',
};
const order = {
  id: 'ord-1',
  orderNumber: 'MELO-261212-ABCDE',
  createdAt: '2026-12-12T00:00:00Z',
  customerId: CUSTOMER_ID,
  customerPhone: '01712345678',
  customer: { fullName: 'Rina Akter', phone: '01712345678', address: 'House 1, Dhanmondi', deliveryZone: 'inside_dhaka' },
  items: [],
  subtotal: 480,
  deliveryFee: 60,
  total: 540,
  paymentMethod: 'bkash',
  status: 'pending',
  paymentStatus: 'pending',
  trxId: 'ABCD123456',
  bkashSenderNumber: '01712345678',
  courierCost: 72,
};

const signedIn = () => `${CUSTOMER_SESSION_COOKIE}=${createSessionToken('customer', CUSTOMER_ID)}`;
const post = (handler: (r: Request) => Promise<Response>, body: unknown, cookie = '') =>
  handler(new Request('http://localhost/api/x', { method: 'POST', headers: { cookie }, body: JSON.stringify(body) }));

beforeEach(() => {
  env.NODE_ENV = 'test';
  env.SESSION_SECRET = 'test-secret-that-is-long-enough';
  env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  calls = [];
  reply = (call) => {
    if (call.url.includes('/customers?')) return json([customerRow]);
    if (call.url.includes('/orders?')) return json(call.method === 'GET' ? [order] : []);
    return json([]);
  };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: decodeURIComponent(String(input)), method: init?.method || 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('GET /api/customer/orders', () => {
  it('needs a signed-in customer', async () => {
    expect((await myOrdersGET(new Request('http://localhost/api/customer/orders'))).status).toBe(401);
  });

  it("asks only for that customer's orders", async () => {
    const res = await myOrdersGET(new Request('http://localhost/api/customer/orders', { headers: { cookie: signedIn() } }));
    expect(res.status).toBe(200);
    expect((await res.json()).orders).toHaveLength(1);
    const read = calls.find((c) => c.url.includes('/orders?'))!;
    expect(read.url).toContain(`customerId.eq.${CUSTOMER_ID}`);
    expect(read.url).toContain('customerPhone.eq.01712345678');
  });
});

describe('POST /api/orders/track', () => {
  it('returns one order with the personal details masked', async () => {
    const res = await post(trackPOST, { query: 'MELO-261212-ABCDE' });
    const { order: tracked } = await res.json();
    expect(tracked.customer).toEqual({ fullName: 'Rina', phone: '017•••••678', address: '', deliveryZone: 'inside_dhaka' });
    expect(tracked.customerPhone).toBe('017•••••678');
    expect(tracked.trxId).toBe('••••3456');
    expect(tracked.bkashSenderNumber).toBeUndefined();
    expect(tracked.courierCost).toBeUndefined();
    expect(tracked.customerId).toBeUndefined();
  });

  it('does not search by phone number', async () => {
    reply = () => json([]);
    const res = await post(trackPOST, { query: '01712345678' });
    expect((await res.json()).order).toBeNull();
    expect(calls[0].url).toContain('orderNumber.ilike.01712345678');
  });
});

describe('POST /api/orders/payment', () => {
  it('lets a stranger add a TrxID only when none is saved', async () => {
    const res = await post(paymentPOST, { orderNumber: 'MELO-261212-ABCDE', trxId: 'NEW1234567' });
    expect(res.status).toBe(403);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('lets the signed-in owner change it', async () => {
    const res = await post(paymentPOST, { orderNumber: 'MELO-261212-ABCDE', trxId: 'NEW1234567' }, signedIn());
    expect(res.status).toBe(200);
    const patch = calls.find((c) => c.method === 'PATCH' && c.url.includes('/orders?'))!;
    expect(patch.body).toEqual({ trxId: 'NEW1234567' });
  });

  it('never changes a verified payment', async () => {
    reply = (call) => (call.url.includes('/orders?') ? json([{ ...order, paymentStatus: 'verified' }]) : json([customerRow]));
    const res = await post(paymentPOST, { orderNumber: 'MELO-261212-ABCDE', trxId: 'NEW1234567' }, signedIn());
    expect(res.status).toBe(403);
  });
});

describe('linkOrderToCustomer', () => {
  it('recounts stats from the orders, leaving out cancelled ones', async () => {
    reply = (call) => {
      if (call.url.includes('/customers?')) return json([customerRow]);
      if (call.url.includes('orders?select=total,status')) return json([{ total: 540, status: 'pending' }, { total: 999, status: 'cancelled' }]);
      return json([]);
    };
    await linkOrderToCustomer({ ...order, customer: { ...order.customer, orderSource: 'website' } } as unknown as Order);
    const stats = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/customers?')).map((c) => c.body as Record<string, unknown>);
    expect(stats.some((b) => b.total_orders === 1 && b.total_spent === 540)).toBe(true);
    expect(stats.some((b) => Array.isArray(b.saved_trx_ids) && (b.saved_trx_ids as string[])[0] === 'ABCD123456')).toBe(true);
  });
});
