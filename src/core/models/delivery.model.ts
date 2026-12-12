/**
 * Delivery settings: what customers pay for delivery, and what each courier really charges MELO.
 * Persisted as JSON in Supabase `store_content` (`key = 'delivery_settings'`) and `localStorage`.
 */
import { DeliveryZone } from './order.model';

/** Customer-facing price and delivery time for one zone. */
export interface DeliveryZoneRate {
  /** Delivery charge the customer pays (BDT). */
  fee: number;
  /** Shown to customers and prefilled when dispatching, e.g. "1–2 days". */
  days: string;
}

/** A courier MELO can book, with its real merchant rates. */
export interface CourierRate {
  /** Matches a key in `COURIER_OPTIONS` (`steadfast`, `pathao`, …) or a custom slug. */
  key: string;
  name: string;
  enabled: boolean;
  /** Courier charge for a small parcel (up to 1 kg) delivered inside Dhaka (BDT). */
  insideDhaka: number;
  /** Courier charge for a small parcel (up to 1 kg) delivered outside Dhaka (BDT). */
  outsideDhaka: number;
  /** Courier's cash-on-delivery charge as a percent of the cash collected. */
  codPercent: number;
}

/** All delivery settings managed in the admin Delivery page. */
export interface DeliverySettings {
  zones: Record<DeliveryZone, DeliveryZoneRate>;
  /** Orders with a subtotal at or above this get free delivery; `0` turns free delivery off. */
  freeDeliveryFrom: number;
  /** Extra handling charge the customer pays when choosing Cash on Delivery (BDT). */
  codFee: number;
  couriers: CourierRate[];
  /** Courier preselected when dispatching an order. */
  defaultCourier: string;
}
