/**
 * Signed session cookies for admins and customers (`melo_admin_session`, `melo_customer_session`).
 * A token is `<base64url JSON payload>.<base64url HMAC-SHA256>` signed with `SESSION_SECRET`, or,
 * when that is not set, with a key derived from `SUPABASE_SERVICE_ROLE_KEY` (so no extra setting
 * is needed in Vercel).
 * The cookies are httpOnly, so browser scripts can neither read nor forge them. Server-only.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export type SessionRole = 'admin' | 'customer';

/** What a valid session cookie says about who is signed in. */
export interface SessionPayload {
  role: SessionRole;
  /** Admin email, or customer row id. */
  sub: string;
  /** Expiry, in seconds since the epoch. */
  exp: number;
}

export const ADMIN_SESSION_COOKIE = 'melo_admin_session';
export const CUSTOMER_SESSION_COOKIE = 'melo_customer_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const COOKIE_FOR: Record<SessionRole, string> = {
  admin: ADMIN_SESSION_COOKIE,
  customer: CUSTOMER_SESSION_COOKIE,
};

const MIN_SECRET_LENGTH = 16;
// Used only outside production when no server secret is set, so `npm run dev` works without
// setup. Production refuses to create or accept sessions without a real secret.
const DEV_SECRET = 'melo-local-development-session-secret';

function secret(): string | null {
  const value = process.env.SESSION_SECRET || '';
  if (value.length >= MIN_SECRET_LENGTH) return value;
  // No SESSION_SECRET: use a key derived from the Supabase secret key, which the server already
  // needs and which never leaves it. Deriving (rather than using it as-is) keeps the two uses apart.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (serviceKey.length >= MIN_SECRET_LENGTH) {
    return createHmac('sha256', serviceKey).update('melo-session-signing-v1').digest('base64url');
  }
  return process.env.NODE_ENV === 'production' ? null : DEV_SECRET;
}

/** True when sessions can be signed (`SESSION_SECRET`, the Supabase secret key, or local development). */
export const isSessionConfigured = (): boolean => secret() !== null;

const sign = (data: string, key: string): string => createHmac('sha256', key).update(data).digest('base64url');

/**
 * A signing key for something other than sessions (e.g. password-reset links), derived from the
 * session secret so the two kinds of token can never be swapped. Null when no secret is set.
 */
export function purposeKey(purpose: string): string | null {
  const key = secret();
  return key ? createHmac('sha256', key).update(`melo-purpose:${purpose}`).digest('base64url') : null;
}

/** Signs a session token for `role`/`sub`; returns null when no secret is configured. */
export function createSessionToken(role: SessionRole, sub: string, now = Date.now()): string | null {
  const key = secret();
  if (!key) return null;
  const payload: SessionPayload = { role, sub, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, key)}`;
}

/** Returns the payload of a valid, unexpired token for `role`, or null. */
export function verifySessionToken(token: string | undefined, role: SessionRole, now = Date.now()): SessionPayload | null {
  const key = secret();
  if (!key || !token || token.length > 2048) return null;
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return null;

  const expected = Buffer.from(sign(body, key));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (payload.role !== role || typeof payload.sub !== 'string' || !payload.sub) return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return null;
    return { role: payload.role, sub: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

/** Reads one cookie from a request's `Cookie` header. */
export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

/** The session for `role` carried by this request, or null. */
export const readSession = (request: Request, role: SessionRole): SessionPayload | null =>
  verifySessionToken(readCookie(request, COOKIE_FOR[role]), role);

interface CookieSetter {
  cookies: {
    set: (
      name: string,
      value: string,
      options: { httpOnly: boolean; secure: boolean; sameSite: 'lax'; path: string; maxAge: number }
    ) => unknown;
  };
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});

/** Sets the session cookie for `role` on a response. Returns false when no secret is configured. */
export function setSessionCookie(response: CookieSetter, role: SessionRole, sub: string): boolean {
  const token = createSessionToken(role, sub);
  if (!token) return false;
  response.cookies.set(COOKIE_FOR[role], token, cookieOptions(SESSION_MAX_AGE_SECONDS));
  return true;
}

/** Expires the session cookie for `role` on a response. */
export function clearSessionCookie(response: CookieSetter, role: SessionRole): void {
  response.cookies.set(COOKIE_FOR[role], '', cookieOptions(0));
}
