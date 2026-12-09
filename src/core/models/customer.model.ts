/**
 * Customer account profile model persisted in Supabase `customers` and `localStorage`.
 * Passwords are never included in this model or returned to the browser.
 */
import { DeliveryZone } from './order.model';

/** Customer profile used for checkout autofill, order history, and admin directory views. */
export interface CustomerProfile {
  id: string;
  /** Normalized Bangladeshi mobile number (`01XXXXXXXXX`). */
  phone: string;
  email?: string;
  fullName: string;
  defaultAddress: string;
  deliveryZone: DeliveryZone;
  /** Previously submitted bKash transaction IDs saved for quick reference. */
  savedTrxIds: string[];
  totalOrders?: number;
  /** Cumulative order spend in BDT (৳). */
  totalSpent?: number;
  /** ISO-8601 creation timestamp. */
  createdAt: string;
}

