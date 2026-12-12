/** Unit tests for the admin data routes: the cookie check, the column allow-lists, stock and paging. */

import { cleanRow, PRODUCT_SPEC } from './admin-data';
import { ADMIN_SESSION_COOKIE, CUSTOMER_SESSION_COOKIE, createSessionToken } from './session';
import { POST as productsPOST } from '@/app/api/admin/products/route';
import { PATCH as productPATCH, DELETE as productDELETE } from '@/app/api/admin/products/[id]/route';
import { POST as stockPOST } from '@/app/api/admin/products/[id]/stock/route';
import { POST as linksPOST } from '@/app/api/admin/store-links/route';
import { PUT as contentPUT } from '@/app/api/admin/store-content/route';
import { GET as ordersGET } from '@/app/api/admin/orders/route';
import { PATCH as orderPATCH } from '@/app/api/admin/orders/[id]/route';
import { GET as customersGET } from '@/app/api/admin/customers/route';

const env = process.env as Record<string, string | undefined>;
const ORIGINAL_ENV = { ...process.env };

type Call = { url: string; method: string; body: unknown; headers: Record<string, string> };
let calls: Call[] = [];
let reply: (call: Call) => Response;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  env.NODE_ENV = 'test';
  env.SESSION_SECRET = 'test-secret-that-is-long-enough';
  env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  calls = [];
  reply = () => json([]);
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method || 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      headers: (init?.headers || {}) as Record<string, string>,
    };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

const adminCookie = () => `${ADMIN_SESSION_COOKIE}=${createSessionToken('admin', 'owner@example.com')}`;

function req(method: string, body?: unknown, cookie = adminCookie()): Request {
  return new Request('http://localhost/api/admin/x', {
    method,
    headers: { cookie, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

const product = {
  id: 'p1',
  name: 'Bud',
  slug: 'bud',
  description: 'Small stud',
  category: 'earrings',
  categoryName: 'Earrings',
  priceBDT: 990,
  stock: 4,
  imageUrl: '/products/bud.webp',
};

describe('admin session required', () => {
  it('answers 401 without a cookie, with a customer cookie, or with the old browser flag', async () => {
    const customer = `${CUSTOMER_SESSION_COOKIE}=${createSessionToken('customer', 'cust-1')}`;
    for (const cookie of ['', customer, 'melo_admin_authenticated=true', `${ADMIN_SESSION_COOKIE}=forged.value`]) {
      expect((await productsPOST(req('POST', { products: [product] }, cookie))).status).toBe(401);
      expect((await ordersGET(req('GET', undefined, cookie))).status).toBe(401);
      expect((await customersGET(req('GET', undefined, cookie))).status).toBe(401);
    }
    expect(calls).toHaveLength(0);
  });

  it('answers 503 when no database is configured', async () => {
    delete env.NEXT_PUBLIC_SUPABASE_URL;
    delete env.SUPABASE_URL;
    expect((await ordersGET(req('GET'))).status).toBe(503);
  });
});

describe('products', () => {
  it('saves only known columns, with the server key', async () => {
    const res = await productsPOST(req('POST', { products: [{ ...product, created_at: 'x', password: 'y' }] }));
    expect(res.status).toBe(200);
    expect(calls[0].url).toBe('https://example.supabase.co/rest/v1/products');
    expect(calls[0].headers.apikey).toBe('service-key');
    expect(calls[0].body).toEqual([product]);
  });

  it('rejects wrong types, missing columns and script links before touching the database', async () => {
    for (const bad of [
      { ...product, priceBDT: '990' },
      { ...product, stock: -1 },
      { ...product, name: undefined },
      { ...product, imageUrl: 'javascript:alert(1)' },
    ]) {
      expect((await productsPOST(req('POST', { products: [bad] }))).status).toBe(400);
    }
    expect((await productsPOST(req('POST', { products: [] }))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('PATCH changes only the given columns and never the id', async () => {
    reply = () => json([{ id: 'p1' }]);
    const res = await productPATCH(req('PATCH', { fields: { name: 'Bud II', id: 'p2' } }), params({ id: 'p1' }));
    expect(await res.json()).toEqual({ ok: true, data: { found: true } });
    expect(calls[0].url).toBe('https://example.supabase.co/rest/v1/products?id=eq.p1&select=id');
    expect(calls[0].body).toEqual({ name: 'Bud II' });
  });

  it('DELETE removes one product by id', async () => {
    expect((await productDELETE(req('DELETE'), params({ id: 'p 1' }))).status).toBe(200);
    expect(calls[0]).toMatchObject({ method: 'DELETE', url: 'https://example.supabase.co/rest/v1/products?id=eq.p%201' });
  });

  it('stock changes use compare-and-set and retry when someone else got there first', async () => {
    const replies = [json([{ stock: 5 }]), json([]), json([{ stock: 3 }]), json([{ id: 'p1' }])];
    reply = () => replies.shift() as Response;
    const res = await stockPOST(req('POST', { delta: -1 }), params({ id: 'p1' }));
    expect(await res.json()).toEqual({ ok: true, data: { stock: 2 } });
    const writes = calls.filter((c) => c.method === 'PATCH');
    expect(writes.map((c) => c.url)).toEqual([
      'https://example.supabase.co/rest/v1/products?id=eq.p1&stock=eq.5&select=id',
      'https://example.supabase.co/rest/v1/products?id=eq.p1&stock=eq.3&select=id',
    ]);
    expect(writes[1].body).toEqual({ stock: 2 });
  });

  it('rejects a stock change that is not a whole number', async () => {
    expect((await stockPOST(req('POST', { delta: 1.5 }), params({ id: 'p1' }))).status).toBe(400);
  });
});

describe('links and content', () => {
  it('stamps updated_at on links and refuses unknown categories', async () => {
    const link = { key: 'whatsapp', label: 'WhatsApp', url: 'https://wa.me/880', category: 'chat', is_active: true };
    expect((await linksPOST(req('POST', { links: [link] }))).status).toBe(200);
    expect((calls[0].body as Array<Record<string, unknown>>)[0]).toMatchObject({ ...link, updated_at: expect.any(String) });
    expect((await linksPOST(req('POST', { links: [{ ...link, category: 'ads' }] }))).status).toBe(400);
  });

  it('saves homepage content only when it has a hero section', async () => {
    expect((await contentPUT(req('PUT', { content: { hero: { title: 'Hi' } } }))).status).toBe(200);
    expect(calls[0].body).toMatchObject({ key: 'home_content', content: { hero: { title: 'Hi' } } });
    expect((await contentPUT(req('PUT', { content: 'x' }))).status).toBe(400);
  });
});

describe('orders and customers', () => {
  it('lets the admin change status and tracking but not prices or items', async () => {
    reply = () => json([{ id: 'o1' }]);
    const ok = await orderPATCH(req('PATCH', { fields: { status: 'dispatched', trackingNumber: 'T1' } }), params({ id: 'o1' }));
    expect(ok.status).toBe(200);
    expect(calls[0].body).toEqual({ status: 'dispatched', trackingNumber: 'T1' });

    calls = [];
    const onlyPrice = await orderPATCH(req('PATCH', { fields: { total: 1, items: [] } }), params({ id: 'o1' }));
    expect(onlyPrice.status).toBe(400);
    const badStatus = await orderPATCH(req('PATCH', { fields: { status: 'refunded' } }), params({ id: 'o1' }));
    expect(badStatus.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('reads every order page by page, past the 1,000-row limit', async () => {
    const page = (n: number, start: number) => Array.from({ length: n }, (_, i) => ({ id: `o${start + i}` }));
    reply = (call) => (call.headers.Range === '0-999' ? json(page(1000, 0)) : json(page(5, 1000)));
    const res = await ordersGET(req('GET'));
    const body = (await res.json()) as { data: unknown[] };
    expect(body.data).toHaveLength(1005);
    expect(calls.map((c) => c.headers.Range)).toEqual(['0-999', '1000-1999']);
  });

  it('never asks for customer passwords', async () => {
    reply = () => json([{ id: 'c1', phone: '017' }]);
    const res = await customersGET(req('GET'));
    expect(res.status).toBe(200);
    expect(calls[0].url).not.toContain('password');
  });
});

describe('cleanRow', () => {
  it('allows nulls the database stores, and partial rows only when asked', () => {
    expect(cleanRow({ ...product, originalPriceBDT: null, images: null }, PRODUCT_SPEC).ok).toBe(true);
    expect(cleanRow({ name: 'x' }, PRODUCT_SPEC).ok).toBe(false);
    expect(cleanRow({ name: 'x' }, PRODUCT_SPEC, true)).toEqual({ ok: true, row: { name: 'x' } });
  });
});
