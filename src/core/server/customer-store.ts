import type { CustomerProfile } from '@/core/models/customer.model';
import type { DeliveryZone } from '@/core/models/order.model';

/**
 * Server-only access to `public.customers`, used by the `/api/customer/*` routes.
 * Uses `SUPABASE_SERVICE_ROLE_KEY` (never sent to the browser). Until that key is set it
 * falls back to the public key, which works only while the table's policies are still open.
 * Never import this from browser code.
 */

interface CustomerRow {
  id: string;
  phone: string;
  email: string | null;
  full_name: string;
  password: string | null;
  default_address: string | null;
  delivery_zone: DeliveryZone;
  total_orders: number | null;
  total_spent: number | null;
  saved_trx_ids: string[] | null;
  created_at: string;
}

const COLUMNS =
  'id,phone,email,full_name,password,default_address,delivery_zone,total_orders,total_spent,saved_trx_ids,created_at';

function config(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  return url && key ? { url, key } : null;
}

export const isCustomerStoreConfigured = (): boolean => config() !== null;

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const cfg = config();
  if (!cfg) throw new Error('Customer store is not configured');
  return fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      Prefer: 'return=representation',
      ...init.headers,
    },
  });
}

/** Profile without the password, safe to return to the browser. */
export function toProfile(row: CustomerRow): CustomerProfile {
  return {
    id: row.id,
    phone: row.phone,
    email: row.email || undefined,
    fullName: row.full_name,
    defaultAddress: row.default_address || '',
    deliveryZone: row.delivery_zone || 'inside_dhaka',
    totalOrders: row.total_orders ?? 0,
    totalSpent: row.total_spent ?? 0,
    savedTrxIds: Array.isArray(row.saved_trx_ids) ? row.saved_trx_ids : [],
    createdAt: row.created_at,
  };
}

async function findOne(filter: string): Promise<CustomerRow | null> {
  const res = await request(`customers?${filter}&select=${COLUMNS}&limit=1`);
  if (!res.ok) throw new Error(`Customer lookup failed (${res.status})`);
  const rows = (await res.json()) as CustomerRow[];
  return rows[0] ?? null;
}

export const findCustomerByPhone = (phone: string) => findOne(`phone=eq.${encodeURIComponent(phone)}`);

/** Emails were saved as typed before they were lower-cased, so match without case. */
export const findCustomerByEmail = (email: string) =>
  findOne(`email=ilike.${encodeURIComponent(email.replace(/[\\%_]/g, (c) => `\\${c}`))}`);

export interface CustomerWrite {
  phone?: string;
  email?: string | null;
  full_name?: string;
  password?: string;
  default_address?: string;
  delivery_zone?: DeliveryZone;
}

export async function insertCustomer(values: CustomerWrite): Promise<CustomerRow> {
  const res = await request('customers', { method: 'POST', body: JSON.stringify(values) });
  if (!res.ok) throw new Error(`Customer insert failed (${res.status})`);
  const rows = (await res.json()) as CustomerRow[];
  if (!rows[0]) throw new Error('Customer insert returned no row');
  return rows[0];
}

export async function updateCustomer(id: string, values: CustomerWrite): Promise<CustomerRow> {
  const res = await request(`customers?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...values, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`Customer update failed (${res.status})`);
  const rows = (await res.json()) as CustomerRow[];
  if (!rows[0]) throw new Error('Customer update returned no row');
  return rows[0];
}
