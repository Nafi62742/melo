/**
 * Server-side customer data for orders: links an order to its customer, keeps the customer's order
 * stats right, and answers the account page's order questions. The browser never reads the
 * `orders` or `customers` tables itself. Server-only.
 */
import { Order } from '@/core/models/order.model';
import { supabaseRequest } from './supabase-admin';
import { findCustomerByPhone, insertCustomer, updateCustomer } from './customer-store';

const enc = encodeURIComponent;
const MAX_CUSTOMER_ORDERS = 200;

async function rows<T>(path: string): Promise<T[]> {
  const res = await supabaseRequest(path);
  if (!res.ok) throw new Error(`Database read failed (${res.status})`);
  return (await res.json()) as T[];
}

/** PostgREST filter for "orders placed by this customer" (account link or phone, old rows included). */
const ownerFilter = (customerId: string | null, phone: string) =>
  `or=(${[
    customerId ? `customerId.eq.${customerId}` : '',
    `customerPhone.eq.${phone}`,
    `customer->>phone.eq.${phone}`,
  ]
    .filter(Boolean)
    .join(',')})`;

/** Recounts orders and money spent from the orders themselves (cancelled orders do not count). */
export async function refreshCustomerStats(customerId: string, phone: string): Promise<void> {
  const list = await rows<{ total: number; status: string }>(
    `orders?select=total,status&${ownerFilter(customerId, phone)}`
  );
  const counted = list.filter((o) => o.status !== 'cancelled');
  await supabaseRequest(`customers?id=eq.${enc(customerId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      total_orders: counted.length,
      total_spent: counted.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      updated_at: new Date().toISOString(),
    }),
  });
}

/**
 * After an order is saved: finds the customer by phone (or creates a guest profile), links the
 * order to them, remembers a bKash TrxID, and recounts their stats. Best effort — the order is
 * already saved, so a failure here only logs.
 */
export async function linkOrderToCustomer(order: Order): Promise<string | undefined> {
  try {
    const phone = order.customerPhone || order.customer.phone;
    let customer = await findCustomerByPhone(phone);
    if (!customer) {
      const base = {
        phone,
        full_name: order.customer.fullName,
        default_address: order.customer.address,
        delivery_zone: order.customer.deliveryZone,
      };
      try {
        customer = await insertCustomer({ ...base, email: order.customer.email || null });
      } catch {
        // The email may belong to another account: create the profile without it.
        customer = await insertCustomer(base);
      }
    } else if (order.customer.orderSource === 'website') {
      customer = await updateCustomer(customer.id, {
        full_name: order.customer.fullName || customer.full_name,
        default_address: order.customer.address || customer.default_address || '',
        delivery_zone: order.customer.deliveryZone,
      });
    }
    if (order.trxId && !(customer.saved_trx_ids ?? []).includes(order.trxId)) {
      await updateCustomerTrxIds(customer.id, [order.trxId, ...(customer.saved_trx_ids ?? [])]);
    }
    if (order.customerId !== customer.id) {
      await supabaseRequest(`orders?id=eq.${enc(order.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ customerId: customer.id }),
      });
    }
    await refreshCustomerStats(customer.id, phone);
    return customer.id;
  } catch (err) {
    console.error(`[orders] Linking ${order.orderNumber} to its customer failed:`, err instanceof Error ? err.message : err);
    return undefined;
  }
}

/** Recounts the stats of the customer who placed this order (after an admin changes its status). */
export async function refreshStatsForOrder(orderId: string): Promise<void> {
  try {
    const [order] = await rows<{ customerId: string | null; customerPhone: string | null }>(
      `orders?id=eq.${enc(orderId)}&select=customerId,customerPhone`
    );
    if (!order?.customerPhone) return;
    const customer = order.customerId ? { id: order.customerId } : await findCustomerByPhone(order.customerPhone);
    if (customer) await refreshCustomerStats(customer.id, order.customerPhone);
  } catch {
    // Stats are a convenience; the admin change itself already succeeded.
  }
}

/** Every order of one signed-in customer, newest first. */
export async function listCustomerOrders(customerId: string | null, phone: string): Promise<Order[]> {
  const filter = ownerFilter(customerId, phone);
  return rows<Order>(`orders?select=*&${filter}&order=createdAt.desc&limit=${MAX_CUSTOMER_ORDERS}`);
}

const maskPhone = (phone: string) => (phone.length > 6 ? `${phone.slice(0, 3)}${'•'.repeat(phone.length - 6)}${phone.slice(-3)}` : '•••');
const maskTrx = (trx?: string) => (trx ? `••••${trx.slice(-4)}` : undefined);

/**
 * Public order tracking by order number or courier tracking number. Only what a parcel tracker
 * needs is returned: the customer's first name, a masked phone and no address.
 */
export async function trackOrder(query: string): Promise<Order | null> {
  const q = query.trim().replace(/[^A-Za-z0-9-]/g, '');
  if (q.length < 6 || q.length > 40) return null;
  const [order] = await rows<Order>(`orders?select=*&or=(orderNumber.ilike.${q},trackingNumber.ilike.${q})&limit=1`);
  if (!order) return null;
  const phone = order.customerPhone || order.customer?.phone || '';
  return {
    ...order,
    customerId: undefined,
    customerPhone: maskPhone(phone),
    trxId: maskTrx(order.trxId),
    bkashSenderNumber: undefined,
    courierCost: undefined,
    customer: {
      fullName: (order.customer?.fullName || '').split(/\s+/)[0] || '',
      phone: maskPhone(phone),
      address: '',
      deliveryZone: order.customer?.deliveryZone || 'inside_dhaka',
      orderSource: order.customer?.orderSource,
    },
  };
}

export type PaymentUpdateResult = 'ok' | 'not_found' | 'not_allowed';

/**
 * Adds a bKash TrxID to an unpaid bKash order. The customer who owns the order may change it;
 * anyone else (tracking by order number) may only add one when none is saved yet.
 */
export async function addPaymentDetails(
  orderNumber: string,
  trxId: string,
  owner: { customerId: string | null; phone: string } | null
): Promise<PaymentUpdateResult> {
  const [order] = await rows<Order>(
    `orders?orderNumber=eq.${enc(orderNumber)}&select=id,orderNumber,customerId,customerPhone,customer,paymentMethod,paymentStatus,trxId&limit=1`
  );
  if (!order) return 'not_found';
  const phone = order.customerPhone || order.customer?.phone;
  const isOwner = Boolean(owner && ((owner.customerId && order.customerId === owner.customerId) || phone === owner.phone));
  if (order.paymentMethod !== 'bkash' || order.paymentStatus === 'verified') return 'not_allowed';
  if (order.trxId && !isOwner) return 'not_allowed';
  const res = await supabaseRequest(`orders?id=eq.${enc(order.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ trxId, ...(order.paymentStatus === 'failed' ? { paymentStatus: 'pending' } : {}) }),
  });
  if (!res.ok) throw new Error(`Saving the TrxID failed (${res.status})`);
  if (isOwner && owner?.customerId) {
    const customer = await findCustomerByPhone(owner.phone);
    if (customer && !(customer.saved_trx_ids ?? []).includes(trxId)) {
      await updateCustomerTrxIds(customer.id, [trxId, ...(customer.saved_trx_ids ?? [])]);
    }
  }
  return 'ok';
}

async function updateCustomerTrxIds(id: string, ids: string[]): Promise<void> {
  await supabaseRequest(`customers?id=eq.${enc(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ saved_trx_ids: ids.slice(0, 50) }),
  });
}
