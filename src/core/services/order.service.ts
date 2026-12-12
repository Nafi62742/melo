/**
 * Order domain service: local-first order creation, tracking lookup, and status/payment
 * updates with background Supabase sync via `orderRepository`.
 */
import { Order, OrderStatus, OrderTrackingUpdate, PaymentStatus } from '../models/order.model';
import { orderRepository, isValidUuid, SubmitOrderRejection } from '../repositories/order.repository';
import { productService } from './product.service';
import { supabaseClient } from '../repositories/supabase.client';
import { customerService } from './customer.service';
import { cleanPhoneNumber } from '../utils/tracking.util';

/**
 * OrderService — Domain service for website and manual (WhatsApp / Messenger) orders.
 * Delegates all DB & storage I/O to OrderRepository.
 */
/** Result of a customer checkout. */
export type PlaceOrderOutcome =
  | { status: 'ok'; order: Order }
  | { status: 'rejected'; code: SubmitOrderRejection; productId?: string }
  | { status: 'error' };

class OrderService {
  getOrders(): Order[] {
    return orderRepository.loadLocal();
  }

  /**
   * The signed-in customer's orders from the server. Offline copy (no database): the orders saved
   * on this device for that phone number.
   */
  async fetchMyOrders(phone: string): Promise<Order[]> {
    const remote = await orderRepository.fetchMyOrdersFromDb();
    return Array.isArray(remote) ? remote : this.getOrdersByPhone(phone);
  }

  /**
   * Tracks one order by order number or courier tracking number on the server. Offline copy:
   * searches the orders saved on this device. `null` when the server could not be reached.
   */
  async trackOnServer(query: string): Promise<Order[] | null> {
    const result = await orderRepository.trackInDb(query);
    if (result.status === 'ok') return result.order ? [result.order] : [];
    if (result.status === 'offline') return this.trackOrders(query);
    return null;
  }

  /** Admin: fetches all orders from Supabase and updates localStorage; falls back to local cache. */
  async syncFromDatabase(): Promise<Order[]> {
    const remote = await orderRepository.fetchAllFromDb();
    if (remote && Array.isArray(remote)) {
      if (remote.length > 0) {
        orderRepository.saveLocal(remote);
      }
      return remote.length > 0 ? remote : this.getOrders();
    }
    return this.getOrders();
  }

  /** Finds an order by exact id, order number, or tracking number (case-insensitive). */
  getOrderById(id: string): Order | undefined {
    const orders = this.getOrders();
    const clean = id.trim().toLowerCase();
    return orders.find(
      (o) =>
        o.id.toLowerCase() === clean ||
        o.orderNumber.toLowerCase() === clean ||
        (o.trackingNumber && o.trackingNumber.toLowerCase() === clean)
    );
  }

  getOrdersByPhone(phone: string): Order[] {
    const cleanPhone = cleanPhoneNumber(phone);
    if (!cleanPhone) return [];
    return this.getOrders().filter(
      (o) =>
        cleanPhoneNumber(o.customer.phone) === cleanPhone ||
        (o.customerPhone && cleanPhoneNumber(o.customerPhone) === cleanPhone)
    );
  }

  /** Looks up orders by phone number, exact id/order/tracking number, or partial match including TrxID. */
  trackOrders(query: string): Order[] {
    const q = query.trim();
    if (!q) return [];
    const cleanPhone = cleanPhoneNumber(q);

    // 1. If it looks like a phone number (digits >= 7)
    if (/^\d{7,15}$/.test(cleanPhone)) {
      const byPhone = this.getOrdersByPhone(cleanPhone);
      if (byPhone.length > 0) return byPhone;
    }

    // 2. Search by orderNumber, id, or trackingNumber
    const single = this.getOrderById(q);
    if (single) return [single];

    // 3. Fallback partial search
    const lower = q.toLowerCase();
    return this.getOrders().filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(lower) ||
        o.id.toLowerCase().includes(lower) ||
        (o.trackingNumber && o.trackingNumber.toLowerCase().includes(lower)) ||
        (o.trxId && o.trxId.toLowerCase().includes(lower))
    );
  }

  /** Saves an order locally, inserts into Supabase in the background, and auto-links the customer record. */
  /**
   * Customer checkout: the server prices the order and takes the stock. On success the server's
   * version of the order (its totals) is kept on this device and the local stock is updated.
   */
  async placeOrder(order: Order): Promise<PlaceOrderOutcome> {
    const result = await orderRepository.submitOrder(order);
    if (result.status === 'ok') {
      Object.entries(result.stock).forEach(([id, stock]) => productService.setLocalStock(id, stock));
      return { status: 'ok', order: this.recordOrder(result.order, false) };
    }
    if (result.status === 'offline') {
      // Offline copy: no database, so keep the order and the stock change on this device only.
      order.items.forEach((item) => productService.changeLocalStock(item.product.id, -item.quantity));
      return { status: 'ok', order: this.recordOrder(order, false) };
    }
    return result;
  }

  /** Saves an order the admin typed in (stock is changed separately by the admin page). */
  saveOrder(order: Order): Order {
    return this.recordOrder(order, true);
  }

  private recordOrder(order: Order, insertInDb: boolean): Order {
    const normalizedPhone = order.customer.phone.trim();
    const currentCustomer = customerService.getCurrentCustomer();

    const normalizedOrder: Order = {
      ...order,
      customerPhone: normalizedPhone,
      customerId: order.customerId || (currentCustomer ? currentCustomer.id : undefined),
    };

    const orders = this.getOrders();
    const updated = [normalizedOrder, ...orders];
    orderRepository.saveLocal(updated);
    if (insertInDb) void orderRepository.insertInDb(normalizedOrder);

    // The server links the order to its customer. Offline copy: keep a profile on this device.
    if (!supabaseClient.isConfigured()) void customerService
      .ensureCustomerFromOrder(normalizedOrder.customer, normalizedOrder.total)
      .then((profile) => {
        if (profile?.id && isValidUuid(profile.id)) {
          normalizedOrder.customerId = profile.id;
          const currentLocal = this.getOrders();
          const target = currentLocal.find((o) => o.id === normalizedOrder.id);
          if (target) {
            target.customerId = profile.id;
            orderRepository.saveLocal(currentLocal);
          }
        }
      });

    return normalizedOrder;
  }

  /** Updates courier tracking fields locally (stamping `dispatchedAt` on dispatch) and syncs to Supabase in the background. */
  updateOrderTracking(
    orderId: string,
    trackingData: OrderTrackingUpdate
  ): boolean {
    const orders = this.getOrders();
    const index = orders.findIndex((o) => o.id === orderId);
    if (index === -1) return false;

    orders[index] = {
      ...orders[index],
      trackingNumber: trackingData.trackingNumber.trim(),
      ...(trackingData.courierName ? { courierName: trackingData.courierName.trim() } : {}),
      ...(trackingData.courierTrackingUrl
        ? { courierTrackingUrl: trackingData.courierTrackingUrl.trim() }
        : {}),
      ...(trackingData.estimatedDelivery
        ? { estimatedDelivery: trackingData.estimatedDelivery.trim() }
        : {}),
      ...(trackingData.courierCost !== undefined ? { courierCost: trackingData.courierCost } : {}),
      ...(trackingData.status ? { status: trackingData.status } : {}),
      dispatchedAt:
        trackingData.status === 'dispatched'
          ? orders[index].dispatchedAt || new Date().toISOString()
          : orders[index].dispatchedAt,
    };

    orderRepository.saveLocal(orders);
    void orderRepository.updateTrackingInDb(orderId, trackingData);
    return true;
  }

  /** Adds a bKash TrxID to an order through the server; offline copy: on this device. */
  async addOrderTrxId(orderNumber: string, trxId: string): Promise<'ok' | 'not_allowed' | 'error'> {
    const clean = trxId.trim().toUpperCase();
    const result = await orderRepository.submitTrxId(orderNumber, clean);
    if (result === 'ok' || result === 'offline') {
      const orders = this.getOrders();
      const target = orders.find((o) => o.orderNumber === orderNumber);
      if (target) {
        target.trxId = clean;
        orderRepository.saveLocal(orders);
      }
      return 'ok';
    }
    return result;
  }

  /** Updates order status locally and syncs to Supabase in the background. */
  updateOrderStatus(orderId: string, status: OrderStatus): boolean {
    const orders = this.getOrders();
    const index = orders.findIndex((o) => o.id === orderId);
    if (index === -1) return false;

    orders[index].status = status;
    const now = new Date().toISOString();
    if (status === 'dispatched' && !orders[index].dispatchedAt) orders[index].dispatchedAt = now;
    if (status === 'delivered') orders[index].deliveredAt = now;
    orderRepository.saveLocal(orders);
    void orderRepository.updateStatusInDb(orderId, status);
    return true;
  }

  /** Updates payment status locally and syncs to Supabase in the background. */
  updatePaymentStatus(orderId: string, paymentStatus: PaymentStatus): boolean {
    const orders = this.getOrders();
    const index = orders.findIndex((o) => o.id === orderId);
    if (index === -1) return false;

    orders[index].paymentStatus = paymentStatus;
    orderRepository.saveLocal(orders);
    void orderRepository.updatePaymentStatusInDb(orderId, paymentStatus);
    return true;
  }

  getBkashNumber(): string {
    return orderRepository.getBkashNumber();
  }

  setBkashNumber(phone: string): void {
    orderRepository.setBkashNumber(phone);
  }
}

/** Singleton order domain service. */
export const orderService = new OrderService();
