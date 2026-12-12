/**
 * Order, delivery, payment, and courier-tracking types persisted in Supabase `orders` and `localStorage`.
 */
import { CartItem } from './cart.model';

/** Delivery pricing zone; prices are set in the admin Delivery page (`DeliverySettings`). */
export type DeliveryZone = 'inside_dhaka' | 'outside_dhaka';
/** Payment method chosen at checkout (`card` is currently hidden in the UI). */
export type PaymentMethod = 'card' | 'bkash' | 'cod';
/** Order fulfillment lifecycle state. */
export type OrderStatus = 'pending' | 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';
/** Admin payment verification state (primarily for manual bKash TrxID review). */
export type PaymentStatus = 'pending' | 'verified' | 'failed';
/** Channel through which the order originated (`whatsapp` and `messenger` are manual admin orders). */
export type OrderSource = 'website' | 'whatsapp' | 'messenger';

/** Customer contact and shipping snapshot stored as JSONB in `orders.customer`. */
export interface OrderCustomerInfo {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  deliveryZone: DeliveryZone;
  notes?: string;
  orderSource?: OrderSource;
  customerId?: string;
}

/** Full order record with line items, BDT totals, payment details, and optional courier tracking. */
export interface Order {
  /** Internal identifier (`ord-<timestamp>`). */
  id: string;
  /** Human-readable reference (`MELO-YYMMDD-XXXXX`). */
  orderNumber: string;
  /** ISO-8601 creation timestamp. */
  createdAt: string;
  customerId?: string;
  customerPhone?: string;
  customer: OrderCustomerInfo;
  /** Snapshot of ordered items stored as JSONB in `orders.items`. */
  items: CartItem[];
  /** Item subtotal in BDT (৳). */
  subtotal: number;
  /** Delivery charge in BDT (৳). */
  deliveryFee: number;
  /** Final payable total in BDT (৳); COD orders include the COD handling fee (`subtotal + deliveryFee + codFee`). */
  total: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** Manual bKash transaction ID (up to 15 chars). */
  trxId?: string;
  bkashSenderNumber?: string;
  cardLast4?: string;
  // Courier & Tracking Details
  trackingNumber?: string;
  courierName?: string;
  courierTrackingUrl?: string;
  estimatedDelivery?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  /** What the courier actually charged MELO for this parcel, COD charge included (BDT). */
  courierCost?: number;
}

/** Fields the admin sets when booking or editing a courier for an order. */
export interface OrderTrackingUpdate {
  trackingNumber: string;
  courierName?: string;
  courierTrackingUrl?: string;
  estimatedDelivery?: string;
  courierCost?: number;
  status?: OrderStatus;
}
