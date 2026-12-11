/**
 * Response helper shared by `/api/customer/login` and `/api/customer/register`: returns the
 * profile and starts a customer session cookie. Server-only.
 */

import { NextResponse } from 'next/server';
import type { CustomerProfile } from '@/core/models/customer.model';
import { clearSessionCookie, setSessionCookie } from './session';

/** `{ customer }` with the `melo_customer_session` cookie set and any admin session cleared. */
export function signedInResponse(customer: CustomerProfile, init?: { status?: number }): NextResponse {
  const response = NextResponse.json({ customer }, init);
  // Without SESSION_SECRET the cookie is skipped: the customer is still signed in on this
  // device, but routes that need the cookie answer 401 until the secret is set.
  setSessionCookie(response, 'customer', customer.id);
  // Admin and customer sessions never run in the same browser at the same time.
  clearSessionCookie(response, 'admin');
  return response;
}
