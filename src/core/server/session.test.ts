/** Unit tests for signed session cookies, the route guards and the session routes. */

import { NextResponse } from 'next/server';
import { requireAdmin, requireCustomer } from './guards';
import {
  ADMIN_SESSION_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  clearSessionCookie,
  createSessionToken,
  isSessionConfigured,
  readCookie,
  setSessionCookie,
  verifySessionToken,
} from './session';
import { GET as adminSessionGET } from '@/app/api/admin/session/route';
import { POST as adminLogoutPOST } from '@/app/api/admin/logout/route';
import { POST as adminLoginPOST } from '@/app/api/admin/login/route';

const env = process.env as Record<string, string | undefined>;
const ORIGINAL_ENV = { ...process.env };

const withCookie = (cookie: string) => new Request('http://localhost/api/test', { headers: { cookie } });

beforeEach(() => {
  env.NODE_ENV = 'test';
  env.SESSION_SECRET = 'test-secret-that-is-long-enough';
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('session tokens', () => {
  it('accepts a token it signed, for the same role only', () => {
    const token = createSessionToken('admin', 'owner@example.com') as string;
    expect(verifySessionToken(token, 'admin')).toMatchObject({ role: 'admin', sub: 'owner@example.com' });
    expect(verifySessionToken(token, 'customer')).toBeNull();
  });

  it('rejects a changed payload, a changed signature and junk', () => {
    const token = createSessionToken('customer', 'cust-1') as string;
    const [body, mac] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ role: 'admin', sub: 'x', exp: 9999999999 })).toString('base64url');
    expect(verifySessionToken(`${forged}.${mac}`, 'admin')).toBeNull();
    expect(verifySessionToken(`${body}.${mac.slice(0, -2)}AA`, 'customer')).toBeNull();
    expect(verifySessionToken('true', 'admin')).toBeNull();
    expect(verifySessionToken(`${token}.extra`, 'customer')).toBeNull();
    expect(verifySessionToken(undefined, 'admin')).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = createSessionToken('admin', 'owner@example.com') as string;
    env.SESSION_SECRET = 'a-completely-different-secret';
    expect(verifySessionToken(token, 'admin')).toBeNull();
  });

  it('expires after the session lifetime', () => {
    const start = Date.UTC(2026, 0, 1);
    const token = createSessionToken('admin', 'owner@example.com', start) as string;
    expect(verifySessionToken(token, 'admin', start + 1000)).not.toBeNull();
    expect(verifySessionToken(token, 'admin', start + SESSION_MAX_AGE_SECONDS * 1000)).toBeNull();
  });

  it('refuses to sign or accept sessions in production without a real secret', () => {
    const token = createSessionToken('admin', 'owner@example.com') as string;
    env.NODE_ENV = 'production';
    env.SESSION_SECRET = 'short';
    delete env.SUPABASE_SERVICE_ROLE_KEY;
    expect(isSessionConfigured()).toBe(false);
    expect(createSessionToken('admin', 'owner@example.com')).toBeNull();
    expect(verifySessionToken(token, 'admin')).toBeNull();
  });

  it('signs with a key derived from the Supabase secret key when SESSION_SECRET is unset', () => {
    env.NODE_ENV = 'production';
    delete env.SESSION_SECRET;
    env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key-for-tests';
    const token = createSessionToken('admin', 'owner@example.com') as string;
    expect(token).toBeTruthy();
    expect(verifySessionToken(token, 'admin')).not.toBeNull();
    env.SUPABASE_SERVICE_ROLE_KEY = 'a-different-service-role-key';
    expect(verifySessionToken(token, 'admin')).toBeNull();
    // An explicit SESSION_SECRET still wins.
    env.SESSION_SECRET = 'test-secret-that-is-long-enough';
    expect(verifySessionToken(createSessionToken('admin', 'a@b.c') as string, 'admin')).not.toBeNull();
  });

  it('uses a development secret outside production', () => {
    delete env.SUPABASE_SERVICE_ROLE_KEY;
    delete env.SESSION_SECRET;
    const token = createSessionToken('customer', 'cust-1') as string;
    expect(verifySessionToken(token, 'customer')).not.toBeNull();
  });
});

describe('cookies', () => {
  it('reads one cookie out of the header', () => {
    const request = withCookie(`a=1; ${ADMIN_SESSION_COOKIE}=abc.def; b=2`);
    expect(readCookie(request, ADMIN_SESSION_COOKIE)).toBe('abc.def');
    expect(readCookie(request, CUSTOMER_SESSION_COOKIE)).toBeUndefined();
  });

  it('sets an httpOnly cookie and clears it', () => {
    const response = NextResponse.json({});
    expect(setSessionCookie(response, 'admin', 'owner@example.com')).toBe(true);
    const set = response.cookies.get(ADMIN_SESSION_COOKIE);
    expect(set?.httpOnly).toBe(true);
    expect(set?.sameSite).toBe('lax');
    expect(verifySessionToken(set?.value, 'admin')?.sub).toBe('owner@example.com');

    clearSessionCookie(response, 'admin');
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)?.value).toBe('');
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)?.maxAge).toBe(0);
  });
});

describe('guards and session routes', () => {
  it('lets a valid admin cookie through and answers 401 otherwise', async () => {
    const token = createSessionToken('admin', 'owner@example.com') as string;
    const allowed = requireAdmin(withCookie(`${ADMIN_SESSION_COOKIE}=${token}`));
    expect(allowed.ok).toBe(true);

    const denied = requireAdmin(withCookie(`${CUSTOMER_SESSION_COOKIE}=${token}`));
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.response.status).toBe(401);

    // The old browser flag is not a session.
    expect(requireAdmin(withCookie('melo_admin_authenticated=true')).ok).toBe(false);
  });

  it('never accepts a customer cookie as an admin one or the other way round', () => {
    const customer = createSessionToken('customer', 'cust-1') as string;
    expect(requireAdmin(withCookie(`${ADMIN_SESSION_COOKIE}=${customer}`)).ok).toBe(false);
    expect(requireCustomer(withCookie(`${CUSTOMER_SESSION_COOKIE}=${customer}`)).ok).toBe(true);
  });

  it('GET /api/admin/session reports the signed-in admin', async () => {
    const token = createSessionToken('admin', 'owner@example.com') as string;
    const ok = adminSessionGET(withCookie(`${ADMIN_SESSION_COOKIE}=${token}`));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ admin: { email: 'owner@example.com' } });
    expect(adminSessionGET(withCookie('')).status).toBe(401);
  });

  it('POST /api/admin/logout expires the cookie', () => {
    const response = adminLogoutPOST();
    expect(response.cookies.get(ADMIN_SESSION_COOKIE)?.maxAge).toBe(0);
  });

  it('POST /api/admin/login sets the admin cookie and ends a customer session', async () => {
    // No database: only the offline development login is accepted.
    delete env.SUPABASE_URL;
    delete env.NEXT_PUBLIC_SUPABASE_URL;
    const login = (password: string) =>
      adminLoginPOST(
        new Request('http://localhost/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ email: 'melo@gmail.com', password }),
        })
      );

    const ok = await login('hippo#aurora');
    expect(ok.status).toBe(200);
    expect(verifySessionToken(ok.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin')?.sub).toBe('melo@gmail.com');
    expect(ok.cookies.get(CUSTOMER_SESSION_COOKIE)?.maxAge).toBe(0);

    const wrong = await login('wrong-password');
    expect(wrong.status).toBe(401);
    expect(wrong.cookies.get(ADMIN_SESSION_COOKIE)).toBeUndefined();
  });

  it('POST /api/admin/login refuses in production without any server secret', async () => {
    delete env.SUPABASE_SERVICE_ROLE_KEY;
    delete env.SUPABASE_URL;
    delete env.NEXT_PUBLIC_SUPABASE_URL;
    env.NODE_ENV = 'production';
    delete env.SESSION_SECRET;
    const res = await adminLoginPOST(
      new Request('http://localhost/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'melo@gmail.com', password: 'hippo#aurora' }),
      })
    );
    expect(res.status).toBe(503);
  });
});
