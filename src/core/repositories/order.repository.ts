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

  /**
   * Fetches all orders newest first, or `null` if unavailable. The admin dashboard reads them
   * through `/api/admin/orders`; the account page still reads them directly until
   * `/api/customer/orders` exists.
   */
  async fetchAllFromDb(): Promise<Order[] | null> {
    if (!supabaseClient.isConfigured()) return null;
    if (adminRepository.isSessionAuthenticated()) {
      const res = await adminApi<Order[]>('/api/admin/orders', 'GET');
      return res.ok && Array.isArray(res.data) ? res.data : null;
    }
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/orders?select=*&order=createdAt.desc`,
        {
          headers: supabaseClient.getHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) return null;
      return (await res.json()) as Order[];
    } catch {
      return null;
    }
  }

  /** Persists a new order via `/api/orders`, falling back to direct Supabase insert (full then base schema). */
  async insertInDb(order: Order): Promise<boolean> {
    // 1. Try our dedicated /api/orders server route first (runs server-side with direct env access)
    if (typeof window !== 'undefined') {
      try {
        const apiRes = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order }),
        });
        if (apiRes.ok) {
          const data = (await apiRes.json()) as { success?: boolean };
          if (data?.success) return true;
        }
      } catch {
        // Fallback to direct client call if API route is unreachable
      }
    }

    // 2. Direct client call to Supabase PostgREST
    if (!supabaseClient.isConfigured()) return false;
    try {
      const fullPayload = {
        id: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        customerId: isValidUuid(order.customerId) ? order.customerId : null,
        customerPhone: order.customerPhone || order.customer.phone,
        customerName: order.customer.fullName,
        deliveryAddress: order.customer.address,
        deliveryZone: order.customer.deliveryZone,
        orderSource: order.customer.orderSource || 'website',
        customer: order.customer,
        items: order.items,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        total: order.total,
        paymentMethod: order.paymentMethod,
        status: order.status,
        paymentStatus: order.paymentStatus,
        trxId: order.trxId || null,
        bkashSenderNumber: order.bkashSenderNumber || null,
        cardLast4: order.cardLast4 || null,
        trackingNumber: order.trackingNumber || null,
        courierName: order.courierName || null,
        courierTrackingUrl: order.courierTrackingUrl || null,
        estimatedDelivery: order.estimatedDelivery || null,
        dispatchedAt: order.dispatchedAt || null,
        deliveredAt: order.deliveredAt || null,
      };

      // Use standard representation preference, NOT resolution=merge-duplicates (which requires UPDATE RLS permission)
      let res = await fetch(`${supabaseClient.baseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: supabaseClient.getHeaders(),
        body: JSON.stringify(fullPayload),
      });

      if (res.ok) return true;

      // Tier 2 Fallback: If table in Supabase doesn't have tracking/courier columns, send standard base schema
      const basePayload = {
        id: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        customer: order.customer,
        items: order.items,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        total: order.total,
        paymentMethod: order.paymentMethod,
        status: order.status,
        paymentStatus: order.paymentStatus,
        trxId: order.trxId || null,
        bkashSenderNumber: order.bkashSenderNumber || null,
        cardLast4: order.cardLast4 || null,
      };

      res = await fetch(`${supabaseClient.baseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: supabaseClient.getHeaders(),
        body: JSON.stringify(basePayload),
      });

      return res.ok;
    } catch (err) {
      console.error('Direct Supabase insert error:', err);
      return false;
    }
  }

  /** Links a valid UUID customer record to an existing order row in Supabase. */
  async updateCustomerIdInDb(orderId: string, customerId: string): Promise<boolean> {
    if (!supabaseClient.isConfigured() || !isValidUuid(customerId)) return false;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'PATCH',
          headers: supabaseClient.getHeaders(),
          body: JSON.stringify({ customerId }),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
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

  /** Patches `trxId` (and optional `bkashSenderNumber`) on an order row in Supabase. */
  async updateTrxIdInDb(
    orderId: string,
    trxId: string,
    bkashSenderNumber?: string
  ): Promise<boolean> {
    if (!supabaseClient.isConfigured()) return false;
    try {
      const res = await fetch(
        `${supabaseClient.baseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'PATCH',
          headers: supabaseClient.getHeaders(),
          body: JSON.stringify({
            trxId,
            ...(bkashSenderNumber ? { bkashSenderNumber } : {}),
          }),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const orderRepository = new OrderRepository();

