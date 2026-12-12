/** Unit tests for server-side admin sign-in (`loginAdmin`). */

import { loginAdmin } from './admin-auth';
import { hashPassword, isPasswordHash } from './passwords';

type Row = { id: string; email: string; password: string | null; role: string | null };
let rows: Row[] = [];
let requests: string[] = [];

/** In-memory stand-in for the PostgREST `admins` endpoint. */
function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  requests.push(url.toString());
  const method = init?.method ?? 'GET';
  const json = (data: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(data), { status }));
  if (method === 'GET') {
    const email = url.searchParams.get('email')?.replace(/^eq\./, '');
    return json(rows.filter((r) => r.email === email).slice(0, 1));
  }
  if (method === 'PATCH') {
    const id = url.searchParams.get('id')?.replace(/^eq\./, '');
    const row = rows.find((r) => r.id === id);
    if (row) Object.assign(row, JSON.parse(String(init?.body)));
    return json(row ? [row] : []);
  }
  return json({}, 405);
}

beforeEach(() => {
  rows = [];
  requests = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  global.fetch = jest.fn(fakeFetch) as typeof fetch;
});

describe('loginAdmin', () => {
  it('signs in with a hashed password and never sends the password in the URL', async () => {
    rows.push({ id: 'a1', email: 'owner@melo.com', password: await hashPassword('n3w-Secret'), role: 'superadmin' });
    const result = await loginAdmin(' Owner@Melo.com ', 'n3w-Secret');
    expect(result).toEqual({ status: 'ok', admin: { email: 'owner@melo.com', role: 'superadmin' } });
    expect(requests.some((u) => u.includes('n3w-Secret'))).toBe(false);
  });

  it('replaces an old plain-text password with a hash', async () => {
    rows.push({ id: 'a1', email: 'owner@melo.com', password: 'plain-pass', role: 'superadmin' });
    expect((await loginAdmin('owner@melo.com', 'plain-pass')).status).toBe('ok');
    expect(isPasswordHash(String(rows[0].password))).toBe(true);
    expect((await loginAdmin('owner@melo.com', 'plain-pass')).status).toBe('ok');
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    rows.push({ id: 'a1', email: 'owner@melo.com', password: await hashPassword('right-one'), role: null });
    expect(await loginAdmin('owner@melo.com', 'wrong-one')).toEqual({ status: 'unauthorized' });
    expect(await loginAdmin('nobody@melo.com', 'right-one')).toEqual({ status: 'unauthorized' });
  });

  it('does not accept the old built-in password when a database is configured', async () => {
    rows.push({ id: 'a1', email: 'melo@gmail.com', password: await hashPassword('changed-pass1'), role: null });
    expect(await loginAdmin('melo@gmail.com', 'hippo#aurora')).toEqual({ status: 'unauthorized' });
  });

  it('accepts the built-in login only when no database is configured', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    expect((await loginAdmin('melo@gmail.com', 'hippo#aurora')).status).toBe('ok');
    expect((await loginAdmin('melo@gmail.com', 'guess')).status).toBe('unauthorized');
  });

  it('reports the database as unavailable instead of signing in when it errors (production build)', async () => {
    const env = process.env as Record<string, string | undefined>;
    const previous = env.NODE_ENV;
    env.NODE_ENV = 'production';
    try {
      global.fetch = jest.fn(() => Promise.resolve(new Response('boom', { status: 500 }))) as typeof fetch;
      expect(await loginAdmin('melo@gmail.com', 'hippo#aurora')).toEqual({ status: 'unavailable' });
    } finally {
      env.NODE_ENV = previous;
    }
  });

  it('falls back to the offline login in local development when the database errors', async () => {
    global.fetch = jest.fn(() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch;
    expect((await loginAdmin('melo@gmail.com', 'hippo#aurora')).status).toBe('ok');
    expect(await loginAdmin('melo@gmail.com', 'guess')).toEqual({ status: 'unavailable' });
    expect(await loginAdmin('someone@example.com', 'hippo#aurora')).toEqual({ status: 'unavailable' });
  });

  it('rejects empty input without calling the database', async () => {
    expect(await loginAdmin('', 'x')).toEqual({ status: 'invalid' });
    expect(requests).toHaveLength(0);
  });
});
