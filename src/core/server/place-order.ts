/**
 * Server-side checkout (`POST /api/orders`). The browser only says *what* the customer wants;
 * this file decides what it costs:
 * - checks the customer details,
 * - reads current prices, stock and delivery settings from the database,
 * - recalculates subtotal, delivery, COD fee and total, and refuses the order if the total the
 *   customer saw is different,
 * - links the order to the customer (creating a guest profile if needed) and recounts their stats,
 * - sends the invoice email when that feature is on,
 * - takes the stock and saves the order in one locked database step (`place_order`, from
 *   `supabase/sql/06_secure_orders.sql`). Until that script has run, it falls back to taking the
 *   stock product by product (compare-and-set, undone if anything fails) and inserting the order.
 * Server-only.
 */
import { Order, DeliveryZone, PaymentMethod } from '@/core/models/order.model';
import { Product } from '@/core/models/product.model';
import { normalizeDeliverySettings } from '@/core/utils/delivery.util';
import { ORDER_NUMBER_PATTERN } from '@/core/utils/order-number.util';
import { priceOrder, RequestedLine, MAX_ORDER_LINES } from './order-pricing';
import { isSupabaseServerConfigured, supabaseRequest } from './supabase-admin';
import { normalizeBdPhone } from '@/core/utils/customer-validation.util';
import { linkOrderToCustomer } from './customer-orders';
import { sendOrderInvoice } from './order-invoice';

export type OrderRejection = 'bad_request' | 'missing_product' | 'out_of_stock' | 'price_changed' | 'total_changed' | 'server_error';

export type PlaceOrderResult =
  | { ok: true; offline: true }
  | { ok: true; offline?: false; order: Order; stock: Record<string, number> }
  | {
      ok: false;
      status: number;
      code: OrderRejection;
      productId?: string;
      totals?: { subtotal: number; deliveryFee: number; codFee: number; total: number };
    };

const reject = (status: number, code: OrderRejection, extra: Partial<Extract<PlaceOrderResult, { ok: false }>> = {}) =>
  ({ ok: false as const, status, code, ...extra });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER_ID = /^ord-[0-9a-z-]{6,40}$/i;
const ZONES: DeliveryZone[] = ['inside_dhaka', 'outside_dhaka'];
const METHODS: PaymentMethod[] = ['bkash', 'cod'];
const STOCK_RETRIES = 5;

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

interface CleanRequest {
  id: string;
  orderNumber: string;
  customer: Order['customer'];
  customerId?: string;
  paymentMethod: PaymentMethod;
  trxId?: string;
  bkashSenderNumber?: string;
  lines: RequestedLine[];
  expectedTotal: number;
}

/** Checks the shape of the browser's order. Prices in it are ignored, except the total it showed. */
export function cleanOrderRequest(raw: unknown): CleanRequest | null {
  if (!isObject(raw) || !isObject(raw.customer) || !Array.isArray(raw.items)) return null;
  const c = raw.customer;
  const id = text(raw.id, 60);
  const orderNumber = text(raw.orderNumber, 30);
  const fullName = text(c.fullName, 30);
  const phone = normalizeBdPhone(text(c.phone, 20)) ?? '';
  const address = text(c.address, 250);
  const deliveryZone = c.deliveryZone as DeliveryZone;
  const paymentMethod = raw.paymentMethod as PaymentMethod;
  const expectedTotal = raw.total;
  if (!ORDER_ID.test(id) || !ORDER_NUMBER_PATTERN.test(orderNumber)) return null;
  if (!fullName || !phone || address.length < 5) return null;
  if (!ZONES.includes(deliveryZone) || !METHODS.includes(paymentMethod)) return null;
  if (typeof expectedTotal !== 'number' || !Number.isFinite(expectedTotal)) return null;
  if (raw.items.length === 0 || raw.items.length > MAX_ORDER_LINES) return null;

  const lines: RequestedLine[] = [];
  for (const item of raw.items) {
    if (!isObject(item) || !isObject(item.product)) return null;
    const productId = text(item.product.id, 100);
    if (!productId || typeof item.quantity !== 'number') return null;
    lines.push({ productId, quantity: item.quantity });
  }

  const email = text(c.email, 100);
  const customerId = [raw.customerId, c.customerId].find((v): v is string => typeof v === 'string' && UUID.test(v));
  const trxId = paymentMethod === 'bkash' ? text(raw.trxId, 15).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  const sender = paymentMethod === 'bkash' ? text(raw.bkashSenderNumber, 14).replace(/[^\d+]/g, '') : '';
  return {
    id,
    orderNumber,
    customer: {
      fullName,
      phone,
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
      address,
      deliveryZone,
      notes: text(c.notes, 200) || undefined,
      orderSource: 'website',
      customerId,
    },
    customerId,
    paymentMethod,
    trxId: trxId || undefined,
    bkashSenderNumber: sender || undefined,
    lines,
    expectedTotal,
  };
}

async function readProducts(ids: string[]): Promise<Product[] | null> {
  const list = ids.map((id) => `"${id.replace(/["\\]/g, '')}"`).join(',');
  const res = await supabaseRequest(`products?select=*&id=in.(${encodeURIComponent(list)})`);
  return res.ok ? ((await res.json()) as Product[]) : null;
}

async function readDeliverySettings() {
  try {
    const res = await supabaseRequest('store_content?key=eq.delivery_settings&select=content');
    if (res.ok) {
      const rows = (await res.json()) as Array<{ content: unknown }>;
      return normalizeDeliverySettings(rows[0]?.content);
    }
  } catch {
    // fall through to the defaults
  }
  return normalizeDeliverySettings(null);
}

/** The order row as the `orders` table stores it (camelCase columns). */
function toRow(order: Order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    customerId: order.customerId ?? null,
    customerPhone: order.customerPhone,
    customerName: order.customer.fullName,
    deliveryAddress: order.customer.address,
    deliveryZone: order.customer.deliveryZone,
    orderSource: 'website',
    customer: order.customer,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    paymentMethod: order.paymentMethod,
    status: order.status,
    paymentStatus: order.paymentStatus,
    trxId: order.trxId ?? null,
    bkashSenderNumber: order.bkashSenderNumber ?? null,
    estimatedDelivery: order.estimatedDelivery ?? null,
  };
}

const BASE_COLUMNS = [
  'id', 'orderNumber', 'createdAt', 'customer', 'items', 'subtotal', 'deliveryFee', 'total',
  'paymentMethod', 'status', 'paymentStatus', 'trxId', 'bkashSenderNumber',
] as const;

/** Reads `missing_product:<id>` style errors raised by `place_order`. */
function parseDbRejection(message: string): { code: OrderRejection; productId?: string } | null {
  const match = /^(missing_product|price_changed|out_of_stock):(.+)$/.exec(message.trim());
  return match ? { code: match[1] as OrderRejection, productId: match[2] } : null;
}

/** Takes `quantity` units only if at least that many are left; retries if someone else changed the stock. */
async function takeStock(id: string, quantity: number): Promise<number | 'out_of_stock' | 'error'> {
  for (let attempt = 0; attempt < STOCK_RETRIES; attempt++) {
    const read = await supabaseRequest(`products?select=stock&id=eq.${encodeURIComponent(id)}`);
    if (!read.ok) return 'error';
    const rows = (await read.json()) as Array<{ stock: number }>;
    const current = Number(rows[0]?.stock) || 0;
    if (current < quantity) return 'out_of_stock';
    const write = await supabaseRequest(`products?id=eq.${encodeURIComponent(id)}&stock=eq.${current}&select=stock`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: current - quantity }),
    });
    if (!write.ok) return 'error';
    if (((await write.json()) as unknown[]).length > 0) return current - quantity;
  }
  return 'error';
}

async function giveStockBack(id: string, quantity: number): Promise<void> {
  for (let attempt = 0; attempt < STOCK_RETRIES; attempt++) {
    const read = await supabaseRequest(`products?select=stock&id=eq.${encodeURIComponent(id)}`);
    if (!read.ok) return;
    const current = Number(((await read.json()) as Array<{ stock: number }>)[0]?.stock) || 0;
    const write = await supabaseRequest(`products?id=eq.${encodeURIComponent(id)}&stock=eq.${current}&select=stock`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: current + quantity }),
    });
    if (write.ok && ((await write.json()) as unknown[]).length > 0) return;
  }
  console.error(`[orders] Could not give back ${quantity} of ${id}; fix its stock in admin.`);
}

/** Used only until 06_secure_orders.sql has run. */
async function placeWithoutDbFunction(order: Order): Promise<PlaceOrderResult> {
  const taken: Array<{ id: string; quantity: number }> = [];
  const stock: Record<string, number> = {};
  const undo = async () => {
    for (const t of taken) await giveStockBack(t.id, t.quantity);
  };
  for (const item of order.items) {
    const result = await takeStock(item.product.id, item.quantity);
    if (result === 'out_of_stock' || result === 'error') {
      await undo();
      return result === 'out_of_stock'
        ? reject(409, 'out_of_stock', { productId: item.product.id })
        : reject(502, 'server_error');
    }
    taken.push({ id: item.product.id, quantity: item.quantity });
    stock[item.product.id] = result;
  }

  const row = toRow(order);
  let res = await supabaseRequest('orders', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } });
  if (!res.ok) {
    // Databases without the tracking columns from 02_customers_and_tracking.sql.
    const base = Object.fromEntries(BASE_COLUMNS.map((k) => [k, row[k]]));
    res = await supabaseRequest('orders', { method: 'POST', body: JSON.stringify(base), headers: { Prefer: 'return=minimal' } });
  }
  if (!res.ok) {
    console.error(`[orders] Saving order ${order.orderNumber} failed (${res.status}): ${await res.text()}`);
    await undo();
    return reject(502, 'server_error');
  }
  return { ok: true, order, stock };
}

/** Prices, checks and saves one customer order. */
export async function placeOrder(raw: unknown): Promise<PlaceOrderResult> {
  const req = cleanOrderRequest(raw);
  if (!req) return reject(400, 'bad_request');
  // Offline copy (no database): the browser keeps the order on the device, as before.
  if (!isSupabaseServerConfigured()) return { ok: true, offline: true };

  try {
    const [products, settings] = await Promise.all([
      readProducts([...new Set(req.lines.map((l) => l.productId))]),
      readDeliverySettings(),
    ]);
    if (!products) return reject(502, 'server_error');

    const priced = priceOrder(req.lines, products, settings, req.customer.deliveryZone, req.paymentMethod);
    if (!priced.ok) return reject(priced.code === 'bad_request' ? 400 : 409, priced.code, { productId: priced.productId });
    const totals = { subtotal: priced.subtotal, deliveryFee: priced.deliveryFee, codFee: priced.codFee, total: priced.total };
    if (Math.round(req.expectedTotal) !== priced.total) return reject(409, 'total_changed', { totals });

    const order: Order = {
      id: req.id,
      orderNumber: req.orderNumber,
      createdAt: new Date().toISOString(),
      customerId: req.customerId,
      customerPhone: req.customer.phone,
      customer: req.customer,
      items: priced.lines.map((l) => ({ product: l.product, quantity: l.quantity })),
      subtotal: priced.subtotal,
      deliveryFee: priced.deliveryFee,
      total: priced.total,
      paymentMethod: req.paymentMethod,
      status: 'pending',
      paymentStatus: 'pending',
      trxId: req.trxId,
      bkashSenderNumber: req.bkashSenderNumber,
      estimatedDelivery: settings.zones[req.customer.deliveryZone].days,
    };

    const rpc = await supabaseRequest('rpc/place_order', {
      method: 'POST',
      body: JSON.stringify({
        p_order: toRow(order),
        p_items: priced.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity, unitPrice: l.product.priceBDT })),
      }),
    });
    let placed: PlaceOrderResult;
    if (rpc.ok) {
      const data = (await rpc.json()) as { stock?: Record<string, number> };
      placed = { ok: true, order, stock: data.stock ?? {} };
    } else {
      const body = (await rpc.json().catch(() => ({}))) as { code?: string; message?: string };
      // PGRST202: the function does not exist yet (06_secure_orders.sql not run).
      if (rpc.status === 404 || body.code === 'PGRST202') {
        placed = await placeWithoutDbFunction(order);
      } else {
        const known = body.message ? parseDbRejection(body.message) : null;
        if (known) return reject(409, known.code, { productId: known.productId });
        console.error(`[orders] place_order failed (${rpc.status}): ${body.message ?? ''}`);
        return reject(502, 'server_error');
      }
    }
    if (placed.ok && !placed.offline) {
      const customerId = await linkOrderToCustomer(placed.order);
      if (customerId) placed.order.customerId = customerId;
      await sendOrderInvoice(placed.order);
    }
    return placed;
  } catch (err) {
    console.error('[orders] Unexpected error:', err instanceof Error ? err.message : err);
    return reject(502, 'server_error');
  }
}
