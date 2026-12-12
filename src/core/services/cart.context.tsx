'use client';

/**
 * Shopping bag React context (`CartProvider`, `useCart`). Persists items in
 * `localStorage` (`melo_cart`), caps quantities at stock, and computes delivery fees.
 */
import React, { createContext, useContext, useState, useEffect, useSyncExternalStore, ReactNode } from 'react';
import { CartItem } from '../models/cart.model';
import { Product } from '../models/product.model';
import { DeliveryZone } from '../models/order.model';
import { useDeliverySettings } from './delivery-settings.service';
import { deliveryFeeFor } from '../utils/delivery.util';

/** What changed when the bag was checked against the current catalogue. */
export interface CartSyncChange {
  productId: string;
  name: string;
  kind: 'removed' | 'sold_out' | 'quantity_reduced' | 'price_changed';
  /** New quantity for `quantity_reduced`, new price for `price_changed`. */
  value?: number;
}

interface CartContextType {
  items: CartItem[];
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  getItemQuantity: (productId: string) => number;
  clearCart: () => void;
  /**
   * Replace each bag item's product snapshot with the current catalogue product, cap
   * quantities at current stock and drop pieces that are gone or sold out.
   * Returns what changed (empty when the bag was already up to date).
   */
  syncWithCatalogue: (getProduct: (id: string) => Product | undefined) => CartSyncChange[];
  totalQuantity: number;
  subtotal: number;
  deliveryZone: DeliveryZone;
  setDeliveryZone: (zone: DeliveryZone) => void;
  deliveryFee: number;
  total: number;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const EMPTY_CART: CartItem[] = [];
const emptySubscribe = () => () => {};

/** Provides bag state, delivery fees (from the admin Delivery settings), and catalogue sync. */
export function CartProvider({ children }: { children: ReactNode }) {
  const deliverySettings = useDeliverySettings();
  const [storedItems, setItems] = useState<CartItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('melo_cart');
        if (stored) {
          const parsed = JSON.parse(stored) as CartItem[];
          if (Array.isArray(parsed)) {
            return parsed
              .filter((item) => item && item.product && item.product.id)
              .map((item) => {
                const maxStock = Math.max(0, Number(item.product.stock ?? 0));
                const validQty = Math.max(1, Number(item.quantity) || 1);
                return {
                  product: item.product,
                  quantity: maxStock > 0 ? Math.min(maxStock, validQty) : validQty,
                };
              })
              .filter((item) => Number(item.product.stock ?? 1) > 0);
          }
        }
      } catch {
        // ignore corrupted storage
      }
    }
    return [];
  });
  // The server has no localStorage, so render an empty cart until hydration has
  // finished; otherwise anything showing cart contents causes a hydration mismatch.
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const items = isHydrated ? storedItems : EMPTY_CART;
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('inside_dhaka');
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState<boolean>(false);

  // Save cart to localStorage on changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('melo_cart', JSON.stringify(storedItems));
    } catch {
      // ignore storage errors
    }
  }, [storedItems]);

  const getItemQuantity = (productId: string): number => {
    const found = items.find((item) => item.product.id === productId);
    return found ? found.quantity : 0;
  };

  const addItem = (product: Product, quantity: number = 1) => {
    const maxStock = Math.max(0, Number(product.stock ?? 0));
    if (maxStock <= 0) {
      return;
    }

    const addQty = Math.max(1, Number(quantity) || 1);

    setItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(maxStock, existing.quantity + addQty);
        return prev.map((item) =>
          item.product.id === product.id
            ? { product: { ...product, stock: maxStock }, quantity: nextQty }
            : item
        );
      }
      return [
        ...prev,
        {
          product: { ...product, stock: maxStock },
          quantity: Math.min(maxStock, addQty),
        },
      ];
    });
    setIsCartDrawerOpen(true);
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, quantity: number) => {
    const targetQty = Number(quantity);
    if (isNaN(targetQty) || targetQty <= 0) {
      removeItem(productId);
      return;
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const maxStock = Math.max(1, Number(item.product.stock ?? 1));
        return {
          ...item,
          quantity: Math.min(maxStock, Math.max(1, targetQty)),
        };
      })
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const syncWithCatalogue = (getProduct: (id: string) => Product | undefined): CartSyncChange[] => {
    const changes: CartSyncChange[] = [];
    const next: CartItem[] = [];
    for (const item of storedItems) {
      const current = getProduct(item.product.id);
      if (!current) {
        changes.push({ productId: item.product.id, name: item.product.name, kind: 'removed' });
        continue;
      }
      const stock = Math.max(0, Number(current.stock ?? 0));
      if (stock <= 0) {
        changes.push({ productId: current.id, name: current.name, kind: 'sold_out' });
        continue;
      }
      if (Number(current.priceBDT) !== Number(item.product.priceBDT)) {
        changes.push({ productId: current.id, name: current.name, kind: 'price_changed', value: current.priceBDT });
      }
      const quantity = Math.min(stock, item.quantity);
      if (quantity < item.quantity) {
        changes.push({ productId: current.id, name: current.name, kind: 'quantity_reduced', value: quantity });
      }
      next.push({ product: { ...current, stock }, quantity });
    }
    setItems(next);
    return changes;
  };

  const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.product.priceBDT) || 0) * (Number(item.quantity) || 0),
    0
  );
  const deliveryFee = deliveryFeeFor(deliverySettings, deliveryZone, subtotal, items.length);
  const total = subtotal + deliveryFee;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        getItemQuantity,
        clearCart,
        syncWithCatalogue,
        totalQuantity,
        subtotal,
        deliveryZone,
        setDeliveryZone,
        deliveryFee,
        total,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

/** Returns the shopping bag context; throws if called outside `CartProvider`. */
export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
