/**
 * Server-side customer sign-in and registration used by `/api/customer/login` and `/api/customer/register`.
 * Validates inputs, hashes passwords with scrypt, upgrades legacy plain-text passwords, and never returns passwords.
 */

import type { CustomerProfile } from '@/core/models/customer.model';
import type { DeliveryZone } from '@/core/models/order.model';
import {
  type FieldErrors,
  type LoginField,
  type RegistrationField,
  hasErrors,
  normalizeBdPhone,
  normalizeEmail,
  validateLogin,
  validateRegistration,
} from '@/core/utils/customer-validation.util';
import { hashPassword, verifyPassword } from './passwords';
import {
  findCustomerByEmail,
  findCustomerById,
  findCustomerByPhone,
  insertCustomer,
  isCustomerStoreConfigured,
  toProfile,
  updateCustomer,
} from './customer-store';
import { isLocalDevelopment } from './supabase-admin';

/** Discriminated result of server-side login or registration (`offline` when Supabase is unconfigured). */
export type AuthOutcome<F extends string> =
  | { status: 'ok'; customer: CustomerProfile }
  | { status: 'offline' }
  | { status: 'invalid'; errors: FieldErrors<F> }
  | { status: 'conflict'; errors: FieldErrors<F> }
  | { status: 'unauthorized' };

// Shared demo account for checking the storefront. It signs in even when the database has
// no row for it; when the row exists, the normal password check below is used instead.
const DEMO_PHONE = '01700000000';
const DEMO_EMAIL = 'customer@melo.com';
const DEMO_PASSWORD = 'melo1234';
const DEMO_PROFILE: CustomerProfile = {
  id: 'cust-demo',
  phone: DEMO_PHONE,
  email: DEMO_EMAIL,
  fullName: 'Demo Customer',
  defaultAddress: 'Demo address, Dhaka',
  deliveryZone: 'inside_dhaka',
  savedTrxIds: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const isDemoLogin = (phone: string | null, email: string | null, password: string) =>
  (phone === DEMO_PHONE || email === DEMO_EMAIL) && password === DEMO_PASSWORD;

const zoneOf = (value: unknown): DeliveryZone => (value === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka');

/** Authenticates by phone or email against Supabase (with demo-account fallback) and re-hashes legacy passwords. */
export async function loginCustomer(identifier: string, password: string): Promise<AuthOutcome<LoginField>> {
  const errors = validateLogin({ identifier, password });
  if (hasErrors(errors)) return { status: 'invalid', errors };

  const id = identifier.trim();
  const email = id.includes('@') ? normalizeEmail(id) : null;
  const phone = email ? null : normalizeBdPhone(id);

  if (!isCustomerStoreConfigured()) {
    return isDemoLogin(phone, email, password) ? { status: 'ok', customer: DEMO_PROFILE } : { status: 'offline' };
  }

  let row: Awaited<ReturnType<typeof findCustomerByEmail>>;
  try {
    row = email ? await findCustomerByEmail(email) : phone ? await findCustomerByPhone(phone) : null;
  } catch (error) {
    // Local development without a database connection: behave as if no database is set up
    // (demo account, or accounts saved in this browser). A production build reports the error.
    if (!isLocalDevelopment()) throw error;
    return isDemoLogin(phone, email, password) ? { status: 'ok', customer: DEMO_PROFILE } : { status: 'offline' };
  }
  if (!row) {
    return isDemoLogin(phone, email, password) ? { status: 'ok', customer: DEMO_PROFILE } : { status: 'unauthorized' };
  }

  const check = await verifyPassword(password, row.password);
  if (!check.ok) return { status: 'unauthorized' };

  // Replace an old plain-text password with a hash as soon as it has been confirmed.
  const current = check.needsRehash ? await updateCustomer(row.id, { password: await hashPassword(password) }) : row;
  return { status: 'ok', customer: toProfile(current) };
}

/** Raw registration payload accepted by `registerCustomer` from `/api/customer/register`. */
export interface RegistrationRequest {
  fullName: string;
  phone: string;
  password: string;
  email?: string;
  address: string;
  deliveryZone?: string;
}

/** Validates input, hashes password, and inserts (or claims a passwordless guest row) in `public.customers`. */
export async function registerCustomer(input: RegistrationRequest): Promise<AuthOutcome<RegistrationField>> {
  const errors = validateRegistration(input);
  if (hasErrors(errors)) return { status: 'invalid', errors };
  if (!isCustomerStoreConfigured()) return { status: 'offline' };

  const phone = normalizeBdPhone(input.phone) as string;
  const email = input.email?.trim() ? normalizeEmail(input.email) : null;
  const values = {
    full_name: input.fullName.trim().replace(/\s+/g, ' '),
    email,
    default_address: input.address.trim(),
    delivery_zone: zoneOf(input.deliveryZone),
    password: await hashPassword(input.password),
  };

  let byPhone: Awaited<ReturnType<typeof findCustomerByPhone>>;
  try {
    byPhone = await findCustomerByPhone(phone);
  } catch (error) {
    // Local development without a database connection: register in this browser instead
    if (!isLocalDevelopment()) throw error;
    return { status: 'offline' };
  }
  // A row with a password is a real account: registering again must not take it over.
  // A row without one was created from a guest order, so the customer can claim it.
  if (byPhone?.password) {
    return {
      status: 'conflict',
      errors: { phone: 'An account with this mobile number already exists. Please sign in instead.' },
    };
  }

  if (email) {
    const byEmail = await findCustomerByEmail(email);
    if (byEmail && byEmail.id !== byPhone?.id) {
      return { status: 'conflict', errors: { email: 'This email is already used by another account.' } };
    }
  }

  const row = byPhone ? await updateCustomer(byPhone.id, values) : await insertCustomer({ phone, ...values });
  return { status: 'ok', customer: toProfile(row) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Loads the profile for a customer session (`session.sub`), for `GET /api/customer/me`.
 * Returns null when the account no longer exists. Throws when the database cannot be reached.
 */
export async function getCustomerProfile(id: string): Promise<CustomerProfile | null> {
  if (id === DEMO_PROFILE.id) {
    if (!isCustomerStoreConfigured()) return DEMO_PROFILE;
    const row = await findCustomerByPhone(DEMO_PHONE);
    return row ? toProfile(row) : DEMO_PROFILE;
  }
  if (!UUID.test(id) || !isCustomerStoreConfigured()) return null;
  const row = await findCustomerById(id);
  return row ? toProfile(row) : null;
}
