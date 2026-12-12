/**
 * Pure delivery calculations shared by the bag, checkout and the admin Delivery page.
 */
import { CourierRate, DeliverySettings } from '../models/delivery.model';
import { DeliveryZone, Order } from '../models/order.model';
import { DEFAULT_DELIVERY_SETTINGS } from '../data/delivery.data';

const money = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : fallback;

/** Fills missing or invalid fields from the defaults, so old or partial saves never break checkout. */
export function normalizeDeliverySettings(raw: unknown): DeliverySettings {
  const d = DEFAULT_DELIVERY_SETTINGS;
  if (!raw || typeof raw !== 'object') return JSON.parse(JSON.stringify(d)) as DeliverySettings;
  const r = raw as Partial<DeliverySettings>;
  const zone = (key: DeliveryZone) => {
    const z = r.zones?.[key];
    return {
      fee: money(z?.fee, d.zones[key].fee),
      days: typeof z?.days === 'string' && z.days.trim() ? z.days.trim().slice(0, 40) : d.zones[key].days,
    };
  };
  const couriers: CourierRate[] = Array.isArray(r.couriers)
    ? r.couriers
        .filter((c): c is CourierRate => Boolean(c && typeof c.key === 'string' && typeof c.name === 'string'))
        .slice(0, 20)
        .map((c) => ({
          key: c.key.trim().slice(0, 40),
          name: c.name.trim().slice(0, 50),
          enabled: Boolean(c.enabled),
          insideDhaka: money(c.insideDhaka, 0),
          outsideDhaka: money(c.outsideDhaka, 0),
          codPercent:
            typeof c.codPercent === 'number' && c.codPercent >= 0 && c.codPercent <= 10
              ? Math.round(c.codPercent * 100) / 100
              : 0,
        }))
    : JSON.parse(JSON.stringify(d.couriers)) as CourierRate[];
  const defaultCourier =
    typeof r.defaultCourier === 'string' && couriers.some((c) => c.key === r.defaultCourier)
      ? r.defaultCourier
      : couriers.find((c) => c.enabled)?.key || d.defaultCourier;
  return {
    zones: { inside_dhaka: zone('inside_dhaka'), outside_dhaka: zone('outside_dhaka') },
    freeDeliveryFrom: money(r.freeDeliveryFrom, d.freeDeliveryFrom),
    codFee: money(r.codFee, d.codFee),
    couriers,
    defaultCourier,
  };
}

/** Delivery charge the customer pays for a bag. */
export function deliveryFeeFor(settings: DeliverySettings, zone: DeliveryZone, subtotal: number, itemCount = 1): number {
  if (itemCount === 0) return 0;
  if (settings.freeDeliveryFrom > 0 && subtotal >= settings.freeDeliveryFrom) return 0;
  return settings.zones[zone].fee;
}

/** What the customer paid for delivery and COD handling on an order. */
export function chargedForDelivery(order: Pick<Order, 'subtotal' | 'deliveryFee' | 'total'>): number {
  return Math.max(0, order.total - order.subtotal);
}

/** Cash the courier collects at the door (nothing for prepaid bKash orders). */
export function cashToCollect(order: Pick<Order, 'paymentMethod' | 'total'>): number {
  return order.paymentMethod === 'cod' ? order.total : 0;
}

/** Expected courier bill for an order: zone rate plus the courier's COD percentage of the cash collected. */
export function estimateCourierCost(
  courier: CourierRate | undefined,
  order: Pick<Order, 'paymentMethod' | 'total' | 'customer'>
): number | undefined {
  if (!courier) return undefined;
  const base = order.customer.deliveryZone === 'inside_dhaka' ? courier.insideDhaka : courier.outsideDhaka;
  if (!base) return undefined;
  return Math.round(base + (cashToCollect(order) * courier.codPercent) / 100);
}

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Replaces `{inside}`, `{outside}`, `{free}`, `{cod}` (prices) and `{days}` (Dhaka delivery time)
 * in a translated sentence with the live settings. Bangla text gets Bangla digits.
 */
export function fillDeliveryText(template: string, settings: DeliverySettings, language: 'en' | 'bn' = 'en'): string {
  const taka = (n: number) => `৳${n.toLocaleString('en-US')}`;
  const text = template
    .replace('{inside}', taka(settings.zones.inside_dhaka.fee))
    .replace('{outside}', taka(settings.zones.outside_dhaka.fee))
    .replace('{free}', taka(settings.freeDeliveryFrom))
    .replace('{cod}', taka(settings.codFee))
    .replace('{days}', settings.zones.inside_dhaka.days);
  return language === 'bn' ? text.replace(/[0-9]/g, (d) => BANGLA_DIGITS[Number(d)]) : text;
}
