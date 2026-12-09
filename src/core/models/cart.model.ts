/**
 * Shopping bag line-item and totals models shared by CartProvider, checkout, and order snapshots.
 */
import { Product } from './product.model';

/** A product and chosen quantity in the shopping bag (also stored as order line items). */
export interface CartItem {
  product: Product;
  quantity: number;
}

/** Computed shopping bag totals in BDT (৳) for the active delivery zone. */
export interface CartSummary {
  items: CartItem[];
  /** Sum of item prices × quantities in BDT (৳). */
  subtotal: number;
  /** Zone delivery fee in BDT (৳); 0 when subtotal meets the free-delivery threshold. */
  deliveryFee: number;
  /** Subtotal plus delivery fee in BDT (৳), excluding any checkout-only COD fee. */
  total: number;
  totalQuantity: number;
}

