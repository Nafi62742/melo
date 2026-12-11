/** Unit tests for server-side customer login, registration, and legacy password upgrades. */

import { loginCustomer, registerCustomer } from './customer-auth';
import { isPasswordHash } from './passwords';

/** Tiny in-memory stand-in for the PostgREST `customers` endpoints the routes use. */
type Row = Record<string, unknown> & { id: string; phone: string; email: string | null; password: string | null };
let rows: Row[] = [];

function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const method = init?.method ?? 'GET';
  const json = (data: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(data), { status }));
  const phone = url.searchParams.get('phone')?.replace(/^eq\./, '');
  const email = url.searchParams.get('email')?.replace(/^ilike\./, '');
  const id = url.searchParams.get('id')?.replace(/^eq\./, '');

  if (method === 'GET') {
    const found = rows.filter(
      (r) => (phone && r.phone === phone) || (email && r.email?.toLowerCase() === email.toLowerCase())
    );
    return json(found.slice(0, 1));
  }
  const body = JSON.parse(String(init?.body)) as Partial<Row>;
  if (method === 'POST') {
    const row = { id: `id-${rows.length + 1}`, created_at: '2026-12-09T00:00:00Z', email: null, password: null, ...body } as Row;
    rows.push(row);
    return json([row], 201);
  }
  if (method === 'PATCH') {
    const row = rows.find((r) => r.id === id);
    if (!row) return json([]);
    Object.assign(row, body);
    return json([row]);
  }
  return json({}, 405);
}

const valid = {
  fullName: 'Rahim Uddin',
  phone: '01712345678',
  password: 'secret123',
  email: 'Rahim@Mail.com',
  address: 'Road 5, Mirpur 10, Dhaka',
  deliveryZone: 'inside_dhaka',
};

beforeEach(() => {
  rows = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  global.fetch = jest.fn(fakeFetch) as typeof fetch;
});

describe('registerCustomer', () => {
  it('stores a hash, never the password, and returns no password', async () => {
    const result = await registerCustomer(valid);
    expect(result.status).toBe('ok');
    expect(isPasswordHash(String(rows[0].password))).toBe(true);
    expect(rows[0].email).toBe('rahim@mail.com');
    if (result.status === 'ok') expect(result.customer).not.toHaveProperty('password');
  });

  it('refuses to take over an existing account', async () => {
    await registerCustomer(valid);
    const again = await registerCustomer({ ...valid, password: 'attacker99', email: '' });
    expect(again).toEqual({ status: 'conflict', errors: { phone: expect.stringMatching(/already exists/) } });
    expect((await loginCustomer('01712345678', 'secret123')).status).toBe('ok');
  });

  it('lets a guest who ordered before claim their profile', async () => {
    rows.push({ id: 'guest', phone: '01712345678', email: null, password: null, full_name: 'Guest' });
    const result = await registerCustomer(valid);
    expect(result.status).toBe('ok');
    expect(rows).toHaveLength(1);
    expect(isPasswordHash(String(rows[0].password))).toBe(true);
  });

  it('rejects an email that belongs to another account', async () => {
    await registerCustomer(valid);
    const other = await registerCustomer({ ...valid, phone: '01812345678', email: 'rahim@mail.com' });
    expect(other.status).toBe('conflict');
  });

  it('validates on the server too', async () => {
    const result = await registerCustomer({ ...valid, password: 'short', phone: '123' });
    expect(result.status).toBe('invalid');
  });
});

describe('loginCustomer', () => {
  it('signs in by phone or by email in any case', async () => {
    await registerCustomer(valid);
    expect((await loginCustomer('+8801712345678', 'secret123')).status).toBe('ok');
    expect((await loginCustomer('RAHIM@mail.com', 'secret123')).status).toBe('ok');
    expect((await loginCustomer('01712345678', 'wrong123')).status).toBe('unauthorized');
  });

  it('upgrades an old plain-text password to a hash on the next sign-in', async () => {
    rows.push({ id: 'old', phone: '01912345678', email: null, password: 'oldpass', full_name: 'Old User' });
    expect((await loginCustomer('01912345678', 'oldpass')).status).toBe('ok');
    expect(isPasswordHash(String(rows[0].password))).toBe(true);
    expect((await loginCustomer('01912345678', 'oldpass')).status).toBe('ok');
  });

  it('keeps the shared demo account working when it has no database row', async () => {
    const result = await loginCustomer('customer@melo.com', 'melo1234');
    expect(result.status).toBe('ok');
    expect((await loginCustomer('customer@melo.com', 'wrong')).status).toBe('unauthorized');
  });

  it('works offline only for the demo account', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect((await loginCustomer('customer@melo.com', 'melo1234')).status).toBe('ok');
    expect((await loginCustomer('01712345678', 'secret123')).status).toBe('offline');
  });
});
