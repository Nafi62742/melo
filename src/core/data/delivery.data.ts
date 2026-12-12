/**
 * Default delivery settings used before the admin saves their own.
 * Customer prices match what the store has always charged (৳60 / ৳120, free from ৳1,500, ৳10 COD).
 * Courier rates are the published small-parcel (0.5–1 kg) merchant rates checked in December 2026;
 * the owner should replace them with the numbers in their own merchant panel.
 */
import { DeliverySettings } from '../models/delivery.model';

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = {
  zones: {
    inside_dhaka: { fee: 60, days: '1–2 days' },
    outside_dhaka: { fee: 120, days: '3–4 days' },
  },
  freeDeliveryFrom: 1500,
  codFee: 10,
  defaultCourier: 'steadfast',
  couriers: [
    { key: 'steadfast', name: 'Steadfast Courier', enabled: true, insideDhaka: 70, outsideDhaka: 130, codPercent: 1 },
    { key: 'pathao', name: 'Pathao Courier', enabled: true, insideDhaka: 60, outsideDhaka: 110, codPercent: 1 },
    { key: 'redx', name: 'RedX', enabled: true, insideDhaka: 65, outsideDhaka: 120, codPercent: 1 },
    { key: 'paperfly', name: 'Paperfly', enabled: false, insideDhaka: 0, outsideDhaka: 0, codPercent: 1 },
    { key: 'sundarban', name: 'Sundarban Courier', enabled: false, insideDhaka: 0, outsideDhaka: 0, codPercent: 0 },
  ],
};
