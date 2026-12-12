import { DEFAULT_DELIVERY_SETTINGS } from '../data/delivery.data';
import {
  cashToCollect,
  chargedForDelivery,
  deliveryFeeFor,
  estimateCourierCost,
  fillDeliveryText,
  normalizeDeliverySettings,
} from './delivery.util';
import { Order } from '../models/order.model';

const s = DEFAULT_DELIVERY_SETTINGS;
const order = (over: Partial<Order> = {}): Order =>
  ({
    subtotal: 240,
    deliveryFee: 60,
    total: 310,
    paymentMethod: 'cod',
    customer: { deliveryZone: 'inside_dhaka' },
    ...over,
  }) as Order;

describe('deliveryFeeFor', () => {
  it('charges the zone price below the free-delivery limit', () => {
    expect(deliveryFeeFor(s, 'inside_dhaka', 240)).toBe(60);
    expect(deliveryFeeFor(s, 'outside_dhaka', 240)).toBe(120);
  });
  it('is free at or above the limit, and for an empty bag', () => {
    expect(deliveryFeeFor(s, 'outside_dhaka', 1500)).toBe(0);
    expect(deliveryFeeFor(s, 'inside_dhaka', 0, 0)).toBe(0);
  });
  it('never gives free delivery when the limit is 0', () => {
    expect(deliveryFeeFor({ ...s, freeDeliveryFrom: 0 }, 'inside_dhaka', 99999)).toBe(60);
  });
});

describe('order money', () => {
  it('counts delivery plus COD fee as what the customer paid for delivery', () => {
    expect(chargedForDelivery(order())).toBe(70);
  });
  it('collects cash only for COD orders', () => {
    expect(cashToCollect(order())).toBe(310);
    expect(cashToCollect(order({ paymentMethod: 'bkash' }))).toBe(0);
  });
  it('estimates the courier bill as zone rate plus COD percent of the cash', () => {
    const steadfast = s.couriers.find((c) => c.key === 'steadfast');
    expect(estimateCourierCost(steadfast, order())).toBe(73); // 70 + 1% of 310
    expect(estimateCourierCost(steadfast, order({ paymentMethod: 'bkash', customer: { deliveryZone: 'outside_dhaka' } as Order['customer'] }))).toBe(130);
    expect(estimateCourierCost(s.couriers.find((c) => c.key === 'paperfly'), order())).toBeUndefined();
  });
});

describe('normalizeDeliverySettings', () => {
  it('falls back to defaults for junk', () => {
    expect(normalizeDeliverySettings(null)).toEqual(s);
    expect(normalizeDeliverySettings({ zones: { inside_dhaka: { fee: -5 } }, codFee: 'x' }).zones.inside_dhaka.fee).toBe(60);
  });
  it('keeps valid values and drops a default courier that no longer exists', () => {
    const out = normalizeDeliverySettings({
      ...s,
      freeDeliveryFrom: 0,
      couriers: [{ key: 'pathao', name: 'Pathao', enabled: true, insideDhaka: 62, outsideDhaka: 115, codPercent: 50 }],
      defaultCourier: 'steadfast',
    });
    expect(out.freeDeliveryFrom).toBe(0);
    expect(out.defaultCourier).toBe('pathao');
    expect(out.couriers[0].codPercent).toBe(0); // out of range
  });
});

describe('fillDeliveryText', () => {
  it('fills prices and uses Bangla digits for Bangla', () => {
    expect(fillDeliveryText('Free over {free}, Dhaka {inside}', s)).toBe('Free over ৳1,500, Dhaka ৳60');
    expect(fillDeliveryText('{inside}', s, 'bn')).toBe('৳৬০');
  });
});
