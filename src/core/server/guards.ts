/**
 * Route guards: read the signed session cookie and answer 401 when it is missing, forged or expired.
 *
 *   const auth = requireAdmin(request);
 *   if (!auth.ok) return auth.response;
 *   // auth.session.sub is the admin email
 */

import { NextResponse } from 'next/server';
import { readSession, type SessionPayload, type SessionRole } from './session';

export type GuardResult = { ok: true; session: SessionPayload } | { ok: false; response: NextResponse };

function requireRole(request: Request, role: SessionRole, message: string): GuardResult {
  const session = readSession(request, role);
  if (session) return { ok: true, session };
  return { ok: false, response: NextResponse.json({ error: message }, { status: 401 }) };
}

/** Allows the request only with a valid admin session cookie. */
export const requireAdmin = (request: Request): GuardResult =>
  requireRole(request, 'admin', 'Admin sign-in required.');

/** Allows the request only with a valid customer session cookie; `session.sub` is the customer id. */
export const requireCustomer = (request: Request): GuardResult =>
  requireRole(request, 'customer', 'Please sign in.');
