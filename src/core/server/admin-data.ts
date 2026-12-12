/**
 * Server-side reads and writes behind the `/api/admin/*` data routes.
 * Every write is checked against a fixed list of columns and types before it reaches Supabase,
 * so a request can only change what the admin dashboard is meant to change. Server-only.
 */

import { normalizeDeliverySettings } from '@/core/utils/delivery.util';
import { supabaseRequest } from './supabase-admin';
import { linkOrderToCustomer, refreshStatsForOrder } from './customer-orders';
import type { Order } from '@/core/models/order.model';

/** Result of an admin data call. `status` is the HTTP status the route should answer with. */
export type AdminDataResult<T = never> = { ok: true; data?: T } | { ok: false; status: number; error: string };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const dbFail = (what: string, res: Response) => fail(502, `${what} failed in the database (${res.status}).`);

// ---------- Field checks ----------

type FieldKind =
  | { type: 'string'; max: number; required?: boolean; nullable?: boolean }
  | { type: 'int'; min?: number; nullable?: boolean; required?: boolean }
  | { type: 'number'; min?: number; nullable?: boolean }
  | { type: 'bool'; nullable?: boolean }
  | { type: 'stringArray'; maxItems: number; maxLength: number; nullable?: boolean }
  | { type: 'enum'; values: readonly string[]; required?: boolean }
  | { type: 'timestamp'; nullable?: boolean }
  | { type: 'uuid'; nullable?: boolean }
  | { type: 'url'; max: number; required?: boolean; nullable?: boolean };

type Spec = Record<string, FieldKind>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Links are shown on the storefront, so script and data URLs are never stored.
const UNSAFE_URL = /^\s*(javascript|data|vbscript):/i;

function checkField(key: string, kind: FieldKind, value: unknown): string | null {
  const nullable = 'nullable' in kind && kind.nullable;
  if (value === null && nullable) return null;
  switch (kind.type) {
    case 'string':
    case 'url':
      if (typeof value !== 'string') return `${key} must be text.`;
      if (value.length > kind.max) return `${key} is too long.`;
      if (kind.type === 'url' && UNSAFE_URL.test(value)) return `${key} is not an allowed link.`;
      return null;
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) return `${key} must be a whole number.`;
      if (kind.min !== undefined && value < kind.min) return `${key} is too small.`;
      return null;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${key} must be a number.`;
      if (kind.min !== undefined && value < kind.min) return `${key} is too small.`;
      return null;
    case 'bool':
      return typeof value === 'boolean' ? null : `${key} must be true or false.`;
    case 'stringArray':
      if (!Array.isArray(value) || value.length > kind.maxItems) return `${key} must be a short list.`;
      return value.every((v) => typeof v === 'string' && v.length <= kind.maxLength) ? null : `${key} has an invalid item.`;
    case 'enum':
      return typeof value === 'string' && kind.values.includes(value) ? null : `${key} is not an allowed value.`;
    case 'timestamp':
      return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value))
        ? null
        : `${key} must be a date.`;
    case 'uuid':
      return typeof value === 'string' && UUID.test(value) ? null : `${key} must be an id.`;
  }
}

/**
 * Keeps only the columns in `spec`, checks their types, and reports the first problem.
 * With `partial`, required columns may be left out (for PATCH).
 */
export function cleanRow(
  raw: unknown,
  spec: Spec,
  partial = false
): { ok: true; row: Record<string, unknown> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Expected an object.' };
  const input = raw as Record<string, unknown>;
  const row: Record<string, unknown> = {};
  for (const [key, kind] of Object.entries(spec)) {
    if (!(key in input) || input[key] === undefined) {
      if (!partial && 'required' in kind && kind.required) return { ok: false, error: `${key} is required.` };
      continue;
    }
    const problem = checkField(key, kind, input[key]);
    if (problem) return { ok: false, error: problem };
    row[key] = input[key];
  }
  return { ok: true, row };
}

function cleanRows(raw: unknown, spec: Spec, max: number) {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false as const, error: 'Expected a list of rows.' };
  if (raw.length > max) return { ok: false as const, error: `At most ${max} rows can be saved at once.` };
  const rows: Record<string, unknown>[] = [];
  for (const item of raw) {
    const result = cleanRow(item, spec);
    if (!result.ok) return result;
    rows.push(result.row);
  }
  return { ok: true as const, rows };
}

// ---------- Column lists ----------

const ID = { type: 'string', max: 100, required: true } as const;

/** Columns of `public.products` the admin may write (quoted camelCase names, as in the table). */
export const PRODUCT_SPEC: Spec = {
  id: ID,
  name: { type: 'string', max: 200, required: true },
  slug: { type: 'string', max: 200, required: true },
  description: { type: 'string', max: 5000, required: true },
  category: { type: 'string', max: 100, required: true },
  categoryName: { type: 'string', max: 200, required: true },
  priceBDT: { type: 'int', min: 0, required: true },
  originalPriceBDT: { type: 'int', min: 0, nullable: true },
  costPriceCNY: { type: 'number', min: 0, nullable: true },
  stock: { type: 'int', min: 0 },
  imageUrl: { type: 'url', max: 1000, required: true },
  images: { type: 'stringArray', maxItems: 30, maxLength: 1000, nullable: true },
  isNew: { type: 'bool', nullable: true },
  isFeatured: { type: 'bool', nullable: true },
  tags: { type: 'stringArray', maxItems: 50, maxLength: 100, nullable: true },
};

/** Columns of `public.product_types` the admin may write. */
export const PRODUCT_TYPE_SPEC: Spec = {
  slug: ID,
  name: { type: 'string', max: 200, required: true },
  description: { type: 'string', max: 2000, nullable: true },
};

/** Columns of `public.store_links` the admin may write. */
export const STORE_LINK_SPEC: Spec = {
  key: ID,
  label: { type: 'string', max: 200, required: true },
  url: { type: 'url', max: 1000, required: true },
  category: { type: 'enum', values: ['chat', 'social', 'other'], required: true },
  is_active: { type: 'bool' },
};

/** Columns of `public.orders` the admin may change on an existing order. */
export const ORDER_PATCH_SPEC: Spec = {
  status: { type: 'enum', values: ['pending', 'confirmed', 'dispatched', 'delivered', 'cancelled'] },
  paymentStatus: { type: 'enum', values: ['pending', 'verified', 'failed'] },
  trackingNumber: { type: 'string', max: 200, nullable: true },
  courierName: { type: 'string', max: 200, nullable: true },
  courierTrackingUrl: { type: 'url', max: 1000, nullable: true },
  estimatedDelivery: { type: 'string', max: 200, nullable: true },
  dispatchedAt: { type: 'timestamp', nullable: true },
  deliveredAt: { type: 'timestamp', nullable: true },
  courierCost: { type: 'int', min: 0, nullable: true },
  customerId: { type: 'uuid', nullable: true },
};

const MAX_BATCH = 1000;
const MAX_CONTENT_BYTES = 200_000;
const MERGE = { Prefer: 'resolution=merge-duplicates,return=minimal' };
const byKey = (column: string, value: string) => `${column}=eq.${encodeURIComponent(value)}`;

// ---------- Writes ----------

async function upsert(table: string, raw: unknown, spec: Spec, extra?: () => Record<string, unknown>) {
  const cleaned = cleanRows(raw, spec, MAX_BATCH);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const rows = extra ? cleaned.rows.map((r) => ({ ...r, ...extra() })) : cleaned.rows;
  const res = await supabaseRequest(table, { method: 'POST', headers: MERGE, body: JSON.stringify(rows) });
  return res.ok ? { ok: true as const } : dbFail('Saving', res);
}

async function remove(table: string, column: string, value: string) {
  if (!value || value.length > 200) return fail(400, 'Invalid id.');
  const res = await supabaseRequest(`${table}?${byKey(column, value)}`, { method: 'DELETE' });
  return res.ok ? { ok: true as const } : dbFail('Deleting', res);
}

/** Inserts or replaces products by `id`. Rows sent without `stock` leave the stored stock alone. */
export const upsertProducts = (rows: unknown) => upsert('products', rows, PRODUCT_SPEC);
export const deleteProduct = (id: string) => remove('products', 'id', id);

/** Changes only the given product columns. `data` is false when no product has this id. */
export async function patchProduct(id: string, raw: unknown): Promise<AdminDataResult<{ found: boolean }>> {
  const cleaned = cleanRow(raw, PRODUCT_SPEC, true);
  if (!cleaned.ok) return fail(400, cleaned.error);
  delete cleaned.row.id;
  if (Object.keys(cleaned.row).length === 0) return { ok: true, data: { found: true } };
  const res = await supabaseRequest(`products?${byKey('id', id)}&select=id`, {
    method: 'PATCH',
    body: JSON.stringify(cleaned.row),
  });
  if (!res.ok) return dbFail('Saving', res);
  const rows = (await res.json()) as unknown[];
  return { ok: true, data: { found: Array.isArray(rows) && rows.length > 0 } };
}

const STOCK_RETRY_LIMIT = 5;
const MAX_STOCK_DELTA = 1_000_000;

/**
 * Changes stock by `delta` with compare-and-set, so a change made at the same time is never lost.
 * Stock never goes below 0. `data.stock` is null when no product has this id.
 */
export async function adjustProductStock(id: string, delta: unknown): Promise<AdminDataResult<{ stock: number | null }>> {
  if (typeof delta !== 'number' || !Number.isInteger(delta) || Math.abs(delta) > MAX_STOCK_DELTA) {
    return fail(400, 'delta must be a whole number.');
  }
  for (let attempt = 0; attempt < STOCK_RETRY_LIMIT; attempt++) {
    const read = await supabaseRequest(`products?select=stock&${byKey('id', id)}`);
    if (!read.ok) return dbFail('Reading stock', read);
    const rows = (await read.json()) as Array<{ stock: number }>;
    if (!rows.length) return { ok: true, data: { stock: null } };

    const current = Number(rows[0].stock) || 0;
    const next = Math.max(0, current + delta);
    if (next === current) return { ok: true, data: { stock: current } };

    const write = await supabaseRequest(`products?${byKey('id', id)}&stock=eq.${current}&select=id`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: next }),
    });
    if (!write.ok) return dbFail('Saving stock', write);
    const written = (await write.json()) as unknown[];
    if (written.length > 0) {
      // Stock history (06_secure_orders.sql); never blocks the change itself.
      await supabaseRequest('stock_movements', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ product_id: id, delta: next - current, stock_after: next, reason: 'admin' }),
      }).catch(() => undefined);
      return { ok: true, data: { stock: next } };
    }
    // Changed since it was read: try again with the fresh value.
  }
  return fail(409, 'Stock kept changing. Please try again.');
}

export const upsertProductTypes = (rows: unknown) => upsert('product_types', rows, PRODUCT_TYPE_SPEC);
export const deleteProductType = (slug: string) => remove('product_types', 'slug', slug);

export const upsertStoreLinks = (rows: unknown) =>
  upsert('store_links', rows, STORE_LINK_SPEC, () => ({ updated_at: new Date().toISOString() }));
export const deleteStoreLink = (key: string) => remove('store_links', 'key', key);

/** Saves the homepage content JSON (`store_content`, key `home_content`). */
export async function saveStoreContent(content: unknown): Promise<AdminDataResult> {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return fail(400, 'Expected content.');
  if (!('hero' in content)) return fail(400, 'Content needs a hero section.');
  if (JSON.stringify(content).length > MAX_CONTENT_BYTES) return fail(400, 'Content is too large.');
  const res = await supabaseRequest('store_content', {
    method: 'POST',
    headers: MERGE,
    body: JSON.stringify({ key: 'home_content', content, updated_at: new Date().toISOString() }),
  });
  return res.ok ? { ok: true } : dbFail('Saving', res);
}

/** Saves the delivery settings JSON (`store_content`, key `delivery_settings`), cleaned to known fields. */
export async function saveDeliverySettings(raw: unknown): Promise<AdminDataResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail(400, 'Expected settings.');
  if (JSON.stringify(raw).length > MAX_CONTENT_BYTES) return fail(400, 'Settings are too large.');
  const content = normalizeDeliverySettings(raw);
  const res = await supabaseRequest('store_content', {
    method: 'POST',
    headers: MERGE,
    body: JSON.stringify({ key: 'delivery_settings', content, updated_at: new Date().toISOString() }),
  });
  return res.ok ? { ok: true } : dbFail('Saving', res);
}

const ORDER_STATUSES = ['pending', 'confirmed', 'dispatched', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'verified', 'failed'];
const PAYMENT_METHODS = ['bkash', 'cod', 'card'];
const ORDER_SOURCES = ['website', 'whatsapp', 'messenger'];
const ZONES = ['inside_dhaka', 'outside_dhaka'];

/**
 * Saves an order the admin typed in (WhatsApp / Messenger). The admin is trusted with the
 * prices; stock is changed separately through the stock route. Also fills `order_items`
 * when that table exists (06_secure_orders.sql).
 */
export async function insertAdminOrder(raw: unknown): Promise<AdminDataResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail(400, 'Expected an order.');
  const o = raw as Record<string, unknown>;
  const c = (o.customer ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  const items = Array.isArray(o.items) ? (o.items as Array<{ product?: Record<string, unknown>; quantity?: unknown }>) : [];
  const subtotal = int(o.subtotal);
  const deliveryFee = int(o.deliveryFee);
  const total = int(o.total);
  if (!str(o.id, 60) || !str(o.orderNumber, 30)) return fail(400, 'Order id and number are required.');
  if (!str(c.fullName, 30) || !str(c.phone, 20) || !ZONES.includes(String(c.deliveryZone))) return fail(400, 'Customer details are incomplete.');
  if (items.length === 0 || items.some((i) => !i.product || typeof i.product.id !== 'string' || int(i.quantity) === null)) {
    return fail(400, 'Order items are invalid.');
  }
  if (subtotal === null || deliveryFee === null || total === null) return fail(400, 'Totals must be whole numbers.');
  if (!ORDER_STATUSES.includes(String(o.status)) || !PAYMENT_STATUSES.includes(String(o.paymentStatus))) return fail(400, 'Invalid status.');
  if (!PAYMENT_METHODS.includes(String(o.paymentMethod))) return fail(400, 'Invalid payment method.');
  if (JSON.stringify(raw).length > MAX_CONTENT_BYTES) return fail(400, 'Order is too large.');

  const customer = {
    fullName: str(c.fullName, 30),
    phone: str(c.phone, 20),
    address: str(c.address, 250),
    deliveryZone: String(c.deliveryZone),
    notes: str(c.notes, 200) || undefined,
    orderSource: ORDER_SOURCES.includes(String(c.orderSource)) ? String(c.orderSource) : 'whatsapp',
  };
  const row = {
    id: str(o.id, 60),
    orderNumber: str(o.orderNumber, 30),
    createdAt: str(o.createdAt, 40) || new Date().toISOString(),
    customerPhone: customer.phone,
    customerName: customer.fullName,
    deliveryAddress: customer.address,
    deliveryZone: customer.deliveryZone,
    orderSource: customer.orderSource,
    customer,
    items,
    subtotal,
    deliveryFee,
    total,
    paymentMethod: String(o.paymentMethod),
    status: String(o.status),
    paymentStatus: String(o.paymentStatus),
    trxId: str(o.trxId, 15) || null,
    bkashSenderNumber: str(o.bkashSenderNumber, 14) || null,
    estimatedDelivery: str(o.estimatedDelivery, 40) || null,
  };
  const res = await supabaseRequest('orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  if (!res.ok) return dbFail('Saving the order', res);

  // Best effort: the order is saved even if order_items does not exist yet.
  await supabaseRequest('order_items', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(
      items.map((i) => ({
        order_id: row.id,
        product_id: String(i.product!.id),
        product_name: str(i.product!.name, 200) || 'Product',
        quantity: int(i.quantity),
        unit_price: int(i.product!.priceBDT) ?? 0,
        unit_cost: typeof i.product!.costPriceCNY === 'number' ? i.product!.costPriceCNY : null,
      }))
    ),
  }).catch(() => undefined);
  // Link the customer (or create a guest profile) and recount their stats.
  await linkOrderToCustomer(row as unknown as Order);
  return { ok: true };
}

/** Changes the allowed columns of one order. */
export async function patchOrder(id: string, raw: unknown): Promise<AdminDataResult<{ found: boolean }>> {
  if (!id || id.length > 200) return fail(400, 'Invalid id.');
  const cleaned = cleanRow(raw, ORDER_PATCH_SPEC, true);
  if (!cleaned.ok) return fail(400, cleaned.error);
  if (Object.keys(cleaned.row).length === 0) return fail(400, 'Nothing to change.');
  const res = await supabaseRequest(`orders?${byKey('id', id)}&select=id`, {
    method: 'PATCH',
    body: JSON.stringify(cleaned.row),
  });
  if (!res.ok) return dbFail('Saving', res);
  const rows = (await res.json()) as unknown[];
  // Cancelling (or un-cancelling) changes the customer's order count and money spent.
  if ('status' in cleaned.row && rows.length > 0) await refreshStatsForOrder(id);
  return { ok: true, data: { found: rows.length > 0 } };
}

// ---------- Reads ----------

const PAGE_SIZE = 1000;
const MAX_ROWS = 50_000;

/** Reads every row page by page, so the 1,000-row PostgREST limit no longer cuts the list short. */
async function readAll<T>(path: string): Promise<AdminDataResult<T[]>> {
  const all: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const res = await supabaseRequest(path, { headers: { Range: `${from}-${from + PAGE_SIZE - 1}` } });
    if (!res.ok) return dbFail('Reading', res);
    const page = (await res.json()) as T[];
    all.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return { ok: true, data: all };
}

/** Every order, newest first. */
export const listOrders = () => readAll<Record<string, unknown>>('orders?select=*&order=createdAt.desc,id.asc');

/** Columns of `public.customers` the dashboard shows. Never `password`. */
export const CUSTOMER_COLUMNS =
  'id,phone,email,full_name,default_address,delivery_zone,total_orders,total_spent,saved_trx_ids,created_at';

/** Every customer, newest first, without passwords. */
export const listCustomers = () =>
  readAll<Record<string, unknown>>(`customers?select=${CUSTOMER_COLUMNS}&order=created_at.desc,id.asc`);
