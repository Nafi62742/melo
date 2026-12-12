/**
 * Order repository: persists orders and the bKash collection number in `localStorage` and `public.orders`.
 * New order inserts prefer `/api/orders` and fall back to direct Supabase PostgREST calls.
 * Admin reads and status/payment/tracking changes go through `/api/admin/orders` (admin cookie required).
 */

import { Order, OrderStatus, OrderTrackingUpdate, PaymentStatus } from '../models/order.model';
import { adminApi, adminPath } from './admin-api.client';
import { adminRepository } from './admin.repository';
import { supabaseClient } from './supabase.client';

const ORDERS_STORAGE_KEY = 'melo_orders';
const BKASH_NUMBER_KEY = 'melo_bkash_number';
const DEFAULT_BKASH_NUMBER = process.env.NEXT_PUBLIC_BKASH_NUMBER || '01760887297';

/** Returns true when `val` matches the standard 36-character UUID format. */
export const isValidUuid = (val?: string | null): boolean =>
  Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

/**
 * OrderRepository — Handles all database (`public.orders`) and local storage
 * persistence for customer & manual orders.
 */
export type SubmitOrderRejection = 'missing_product' | 'out_of_stock' | 'price_changed' | 'total_changed';
/** Outcome of a customer checkout. `offline`: no database (offline copy), the order stays on this device. */
export type SubmitOrderResult =
  | { status: 'ok'; order: Order; stock: Record<string, number> }
  | { status: 'offline' }
  | { status: 'rejected'; code: SubmitOrderRejection; productId?: string }
  | { status: 'error' };

export class OrderRepository {
  private memoryOrders: Order[] = [];

  /** Reads cached orders from `localStorage`, falling back to an in-memory copy on SSR. */
  loadLocal(): Order[] {
    if (typeof window === 'undefined') return this.memoryOrders;
    try {
      const stored = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored) as Order[];
      }
    } catch {
      // ignore storage errors
    }
    return this.memoryOrders;
  }

  /** Updates the in-memory copy and writes orders to `localStorage`. */
  saveLocal(orders: Order[]): void {
    this.memoryOrders = orders;
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // ignore storage errors
    }
  }

  /** Returns the admin-configured bKash number from `localStorage`, or `NEXT_PUBLIC_BKASH_NUMBER`. */
  getBkashNumber(): string {
    if (typeof window === 'undefined') return DEFAULT_BKASH_NUMBER;
    try {
      return localStorage.getItem(BKASH_NUMBER_KEY) || DEFAULT_BKASH_NUMBER;
    } catch {
      return DEFAULT_BKASH_NUMBER;
    }
  }

  /** Saves the bKash collection number in `localStorage` (falls back to default if blank). */
  setBkashNumber(phone: string): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(BKASH_NUMBER_KEY, phone.trim() || DEFAULT_BKASH_NUMBER);
    } catch {
      // ignore storage errors
    }
  }

  /** Every order, newest first, through `/api/admin/orders` (admin only), or `null`. */
  async fetchAllFromDb(): Promise<Order[] | null> {
    if (!supabaseClient.isConfigured() || !adminRepository.isSessionAuthenticated()) return null;
    const res = await adminApi<Order[]>('/api/admin/orders', 'GET');
    return res.ok && Array.isArray(res.data) ? res.data : null;
  }

  /** The signed-in customer's own orders through `/api/customer/orders`. */
  async fetchMyOrdersFromDb(): Promise<Order[] | 'offline' | null> {
    try {
      const res = await fetch('/api/customer/orders', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as { orders?: Order[]; offline?: boolean };
      if (data.offline) return 'offline';
      return Array.isArray(data.orders) ? data.orders : null;
    } catch {
      return null;
    }
  }

  /** Public tracking by order number or courier tracking number (customer details come back masked). */
  async trackInDb(query: string): Promise<{ status: 'ok'; order: Order | null } | { status: 'offline' } | { status: 'error' }> {
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      if (!res.ok) return { status: 'error' };
      const data = (await res.json()) as { order?: Order | null; offline?: boolean };
      return data.offline ? { status: 'offline' } : { status: 'ok', order: data.order ?? null };
    } catch {
      return { status: 'error' };
    }
  }

  /**
   * Sends a customer's order to `/api/orders`, which recalculates the totals and takes the stock.
   * The browser never writes orders to the database itself.
   */
  async submitOrder(order: Order): Promise<SubmitOrderResult> {
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        offline?: boolean;
        order?: Order;
        stock?: Record<string, number>;
        code?: SubmitOrderRejection;
        productId?: string;
      };
      if (res.ok && data.success) {
        return data.offline || !data.order
          ? { status: 'offline' }
          : { status: 'ok', order: data.order, stock: data.stock ?? {} };
      }
      if (res.status === 409 && data.code) return { status: 'rejected', code: data.code, productId: data.productId };
      return { status: 'error' };
    } catch {
      return { status: 'error' };
    }
  }

  /** Saves an order the admin typed in (manual WhatsApp / Messenger order) through `/api/admin/orders`. */
  async insertInDb(order: Order): Promise<boolean> {
    if (!supabaseClient.isConfigured() || !adminRepository.isSessionAuthenticated()) return false;
    return (await adminApi('/api/admin/orders', 'POST', { order })).ok;
  }

  /** Changes the order status through `/api/admin/orders/[id]`, stamping `dispatchedAt` or `deliveredAt` when applicable. */
  async updateStatusInDb(orderId: string, status: OrderStatus): Promise<boolean> {
    const patch: Record<string, unknown> = { status };
    if (status === 'dispatched') {
      patch.dispatchedAt = new Date().toISOString();
    } else if (status === 'delivered') {
      patch.deliveredAt = new Date().toISOString();
    }
    if (!supabaseClient.isConfigured()) return false;
    return (await adminApi(adminPath('orders', orderId), 'PATCH', { fields: patch })).ok;
  }

  /** Saves courier tracking through `/api/admin/orders/[id]`, stamping `dispatchedAt` if status is `'dispatched'`. */
  async updateTrackingInDb(
    orderId: string,
    tracking: OrderTrackingUpdate
  ): Promise<boolean> {
    const patch: Record<string, unknown> = {
      trackingNumber: tracking.trackingNumber,
      ...(tracking.courierName ? { courierName: tracking.courierName } : {}),
      ...(tracking.courierTrackingUrl ? { courierTrackingUrl: tracking.courierTrackingUrl } : {}),
      ...(tracking.estimatedDelivery ? { estimatedDelivery: tracking.estimatedDelivery } : {}),
      ...(tracking.status ? { status: tracking.status } : {}),
      ...(tracking.courierCost !== undefined ? { courierCost: tracking.courierCost } : {}),
    };
    if (tracking.status === 'dispatched') {
      patch.dispatchedAt = new Date().toISOString();
    }
    if (!supabaseClient.isConfigured()) return false;
    if ((await adminApi(adminPath('orders', orderId), 'PATCH', { fields: patch })).ok) return true;
    // Databases without the "courierCost" column (supabase/sql/05_delivery.sql not run yet): save the rest.
    if (!('courierCost' in patch)) return false;
    delete patch.courierCost;
    return (await adminApi(adminPath('orders', orderId), 'PATCH', { fields: patch })).ok;
  }

  /** Changes `paymentStatus` through `/api/admin/orders/[id]`. */
  async updatePaymentStatusInDb(orderId: string, paymentStatus: PaymentStatus): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    return (await adminApi(adminPath('orders', orderId), 'PATCH', { fields: { paymentStatus } })).ok;
  }

  /** Adds a bKash TrxID through `/api/orders/payment` (the server checks who may change it). */
  async submitTrxId(orderNumber: string, trxId: string): Promise<'ok' | 'offline' | 'not_allowed' | 'error'> {
    try {
      const res = await fetch('/api/orders/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, trxId }),
      });
      if (res.status === 403 || res.status === 404) return 'not_allowed';
      if (!res.ok) return 'error';
      const data = (await res.json()) as { offline?: boolean };
      return data.offline ? 'offline' : 'ok';
    } catch {
      return 'error';
    }
  }
}

export const orderRepository = new OrderRepository();

