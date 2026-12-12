/**
 * Server-side order pricing: works out every total from the database's products and delivery
 * settings, never from numbers the browser sent. Pure, so it is easy to test.
 */
import { Product } from '@/core/models/product.model';
import { DeliverySettings } from '@/core/models/delivery.model';
import { DeliveryZone, PaymentMethod } from '@/core/models/order.model';
import { deliveryFeeFor } from '@/core/utils/delivery.util';

export const MAX_LINE_QUANTITY = 50;
export const MAX_ORDER_LINES = 30;

export interface RequestedLine {
  productId: string;
  quantity: number;
}

export interface PricedLine {
  product: Product;
  quantity: number;
}

export type PricingResult =
  | {
      ok: true;
      lines: PricedLine[];
      subtotal: number;
      deliveryFee: number;
      codFee: number;
      total: number;
    }
  | { ok: false; code: 'missing_product' | 'out_of_stock' | 'bad_request'; productId?: string };

/** Merges repeated products, then prices the bag with the current prices and stock. */
export function priceOrder(
  requested: RequestedLine[],
  products: Product[],
  settings: DeliverySettings,
  zone: DeliveryZone,
  paymentMethod: PaymentMethod
): PricingResult {
  if (requested.length === 0 || requested.length > MAX_ORDER_LINES) return { ok: false, code: 'bad_request' };
  const merged = new Map<string, number>();
  for (const line of requested) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_LINE_QUANTITY) {
      return { ok: false, code: 'bad_request' };
    }
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.quantity);
  }

  const lines: PricedLine[] = [];
  for (const [productId, quantity] of merged) {
    const product = products.find((p) => p.id === productId);
    if (!product) return { ok: false, code: 'missing_product', productId };
    if ((Number(product.stock) || 0) < quantity) return { ok: false, code: 'out_of_stock', productId };
    lines.push({ product, quantity });
  }

  const subtotal = lines.reduce((sum, l) => sum + Math.round(Number(l.product.priceBDT) || 0) * l.quantity, 0);
  const deliveryFee = deliveryFeeFor(settings, zone, subtotal, lines.length);
  const codFee = paymentMethod === 'cod' ? settings.codFee : 0;
  return { ok: true, lines, subtotal, deliveryFee, codFee, total: subtotal + deliveryFee + codFee };
}
