/**
 * Customer repository: persists customer profiles in `public.customers` and `localStorage`,
 * and delegates login/registration to `/api/customer/*`. Never selects or sends `customers.password`.
 */

import { CustomerProfile } from '../models/customer.model';
import { DeliveryZone } from '../models/order.model';
import { supabaseClient } from './supabase.client';

const CURRENT_CUSTOMER_KEY = 'melo_current_customer';
const CUSTOMERS_LIST_KEY = 'melo_customers_list';

/** Columns the browser may read. `password` is never selected or sent from the browser. */
const PUBLIC_COLUMNS =
  'id,phone,email,full_name,default_address,delivery_zone,total_orders,total_spent,saved_trx_ids,created_at';

interface CustomerRow {
  id?: string;
  phone: string;
  email?: string | null;
  full_name: string;
  default_address: string;
  delivery_zone: DeliveryZone;
  total_orders?: number;
  total_spent?: number;
  saved_trx_ids: string[];
  created_at?: string;
  updated_at?: string;
}

/**
 * Saved in the browser only when no database is configured (local development).
 * `passwordHash` is a salted PBKDF2 hash; plain-text passwords are never stored.
 */
export type LocalCustomerRecord = CustomerProfile & { passwordHash?: string };

/** Field-keyed validation error messages returned by the customer auth API. */
export type FieldErrorMap = Partial<Record<string, string>>;

/** Outcome of a `/api/customer/login` or `/api/customer/register` call (`offline` means no DB configured). */
export type AuthApiResult =
  | { status: 'ok'; customer: CustomerProfile }
  | { status: 'offline' }
  | { status: 'error'; error?: string; errors?: FieldErrorMap };

function fromRow(row: CustomerRow, fallback?: Partial<CustomerProfile>): CustomerProfile {
  return {
    id: row.id || fallback?.id || `cust-${row.phone}`,
    phone: row.phone,
    email: row.email || undefined,
    fullName: row.full_name,
    defaultAddress: row.default_address || '',
    deliveryZone: row.delivery_zone,
    totalOrders: row.total_orders ?? fallback?.totalOrders ?? 0,
    totalSpent: row.total_spent ?? fallback?.totalSpent ?? 0,
    savedTrxIds: Array.isArray(row.saved_trx_ids) ? row.saved_trx_ids : [],
    createdAt: row.created_at || fallback?.createdAt || new Date().toISOString(),
  };
}

let legacyPasswordsCleared = false;

/** Removes any plain-text `password` an older version of the site saved in the browser. */
function withoutPassword<T extends object>(value: T): { clean: T; changed: boolean } {
  if (!('password' in value)) return { clean: value, changed: false };
  const copy = { ...value } as T & { password?: unknown };
  delete copy.password;
  return { clean: copy, changed: true };
}

async function postAuth(path: string, body: Record<string, unknown>): Promise<AuthApiResult> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as {
      customer?: CustomerProfile;
      offline?: boolean;
      error?: string;
      errors?: FieldErrorMap;
    };
    if (res.ok && data.customer) return { status: 'ok', customer: data.customer };
    if (res.ok && data.offline) return { status: 'offline' };
    return { status: 'error', error: data.error, errors: data.errors };
  } catch {
    return { status: 'error', error: 'Could not reach the server. Check your connection and try again.' };
  }
}

/**
 * CustomerRepository — Handles all database (`public.customers`) and local storage
 * persistence for customer accounts and sessions. Sign-in and registration go through
 * the `/api/customer/*` routes, which hash and check passwords on the server.
 */
export class CustomerRepository {
  /** Authenticates via `POST /api/customer/login`; returns `'offline'` when Supabase is unconfigured. */
  loginViaApi(identifier: string, password: string): Promise<AuthApiResult> {
    return postAuth('/api/customer/login', { identifier, password });
  }

  /** Expires the customer session cookie through `POST /api/customer/logout`. Errors are ignored. */
  async logoutOnServer(): Promise<void> {
    try {
      await fetch('/api/customer/logout', { method: 'POST', cache: 'no-store' });
    } catch {
      // The cookie expires on its own.
    }
  }

  /** Registers via `POST /api/customer/register`; returns `'offline'` when Supabase is unconfigured. */
  registerViaApi(params: {
    fullName: string;
    phone: string;
    password: string;
    email?: string;
    address: string;
    deliveryZone: DeliveryZone;
  }): Promise<AuthApiResult> {
    return postAuth('/api/customer/register', params);
  }

  /** Reads cached customers from `localStorage` and strips any legacy plain-text `password` fields. */
  loadAllLocal(): LocalCustomerRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CUSTOMERS_LIST_KEY);
      if (!raw) return [];
      let changed = false;
      const list = (JSON.parse(raw) as LocalCustomerRecord[]).map((c) => {
        const result = withoutPassword(c);
        changed ||= result.changed;
        return result.clean;
      });
      if (changed) localStorage.setItem(CUSTOMERS_LIST_KEY, JSON.stringify(list));
      return list;
    } catch {
      return [];
    }
  }

  /** Upserts a customer by phone in `localStorage`, stripping any plain-text `password` field. */
  saveLocalCustomer(customer: LocalCustomerRecord): void {
    if (typeof window === 'undefined') return;
    try {
      const all = this.loadAllLocal();
      const { clean } = withoutPassword(customer);
      const idx = all.findIndex((c) => c.phone === clean.phone);
      if (idx >= 0) {
        all[idx] = { ...all[idx], ...clean };
      } else {
        all.push(clean);
      }
      localStorage.setItem(CUSTOMERS_LIST_KEY, JSON.stringify(all));
    } catch {
      // ignore
    }
  }

  /** Reads the signed-in customer from `localStorage` and runs one-time legacy password cleanup. */
  loadCurrentLocal(): CustomerProfile | null {
    if (typeof window === 'undefined') return null;
    // Runs on every page, so plain-text passwords from older versions are cleared on the first visit.
    if (!legacyPasswordsCleared) {
      legacyPasswordsCleared = true;
      this.loadAllLocal();
    }
    try {
      const raw = localStorage.getItem(CURRENT_CUSTOMER_KEY);
      if (!raw) return null;
      const { clean, changed } = withoutPassword(JSON.parse(raw) as CustomerProfile);
      if (changed) localStorage.setItem(CURRENT_CUSTOMER_KEY, JSON.stringify(clean));
      return clean;
    } catch {
      return null;
    }
  }

  /** Saves or clears the signed-in customer in `localStorage`, stripping any `password` field. */
  saveCurrentLocal(customer: CustomerProfile | null): void {
    if (typeof window === 'undefined') return;
    try {
      if (customer) {
        localStorage.setItem(CURRENT_CUSTOMER_KEY, JSON.stringify(withoutPassword(customer).clean));
      } else {
        localStorage.removeItem(CURRENT_CUSTOMER_KEY);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Saves profile fields and order stats. The password column is left out of the payload,
   * so an existing password is never changed or cleared from here.
   */
  async upsertInDb(customer: CustomerProfile): Promise<CustomerProfile | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const payload: CustomerRow = {
        phone: customer.phone,
        email: customer.email || null,
        full_name: customer.fullName,
        default_address: customer.defaultAddress,
        delivery_zone: customer.deliveryZone,
        total_orders: customer.totalOrders ?? 0,
        total_spent: customer.totalSpent ?? 0,
        saved_trx_ids: customer.savedTrxIds,
        updated_at: new Date().toISOString(),
      };
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/customers?on_conflict=phone&select=${PUBLIC_COLUMNS}`,
        {
          method: 'POST',
          headers: supabaseClient.getHeaders({
            Prefer: 'resolution=merge-duplicates,return=representation',
          }),
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as CustomerRow[];
      return rows[0] ? fromRow(rows[0], customer) : null;
    } catch {
      return null;
    }
  }

  /** Fetches all customer profiles (excluding `password`) from Supabase, newest first, or `null` if unavailable. */
  async fetchAllFromDb(): Promise<CustomerProfile[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/customers?select=${PUBLIC_COLUMNS}&order=created_at.desc`,
        {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as CustomerRow[];
      return rows.map((r) => fromRow(r));
    } catch {
      return null;
    }
  }

  /** Fetches one customer profile by phone (excluding `password`) from Supabase, or `null` if missing/unavailable. */
  async findByPhoneInDb(phone: string): Promise<CustomerProfile | null> {
    if (!supabaseClient.isConfigured()) return null;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/customers?phone=eq.${encodeURIComponent(
          phone.trim()
        )}&select=${PUBLIC_COLUMNS}`,
        {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as CustomerRow[];
      return rows[0] ? fromRow(rows[0]) : null;
    } catch {
      return null;
    }
  }
}

export const customerRepository = new CustomerRepository();
