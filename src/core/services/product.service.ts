/**
 * Product catalogue domain service: local-first queries, differential field patches,
 * compare-and-set stock updates, CSV import diffing, and retry queue (`melo_product_sync_queue`).
 */
import { Product } from '../models/product.model';
import { INITIAL_PRODUCTS } from '../data/products.data';
import {
  productRepository,
  PRODUCTS_UPDATED_EVENT,
  DbWriteResult,
  ProductFields,
  withoutStock,
} from '../repositories/product.repository';

export { PRODUCTS_UPDATED_EVENT };

/** Fired on `window` when a product change could not be saved to the database. */
export const PRODUCT_SYNC_FAILED_EVENT = 'melo-product-sync-failed';
const SYNC_QUEUE_KEY = 'melo_product_sync_queue';

/** A database write that failed and is waiting to be retried. */
export type PendingProductWrite =
  | { kind: 'patch'; productId: string; productName: string; fields: ProductFields }
  | { kind: 'stock'; productId: string; productName: string; delta: number }
  | { kind: 'insert'; productId: string; productName: string }
  | { kind: 'delete'; productId: string; productName: string };

/** Detail payload dispatched with `PRODUCT_SYNC_FAILED_EVENT`. */
export interface ProductSyncFailedDetail {
  productName: string;
  kind: PendingProductWrite['kind'];
  pendingCount: number;
}

/**
 * The fields that differ between two versions of a product (never `id`).
 * A field that became empty is sent as null so the database clears it too.
 */
export function changedProductFields(before: Product, after: Product): ProductFields {
  const fields: Record<string, unknown> = {};
  for (const key of Object.keys(after) as Array<keyof Product>) {
    if (key === 'id') continue;
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      fields[key] = after[key] ?? null;
    }
  }
  return fields as ProductFields;
}

/**
 * ProductService — Domain service for catalogue management, pricing, stock,
 * and differential CSV synchronization. Delegates all DB & storage I/O to ProductRepository.
 * Uses INITIAL_PRODUCTS as a fallback when Supabase is unconfigured or offline.
 */
class ProductService {
  private products: Product[] = [...INITIAL_PRODUCTS];
  private loadedFromStorage = false;

  private ensureLoaded(): void {
    if (this.loadedFromStorage) return;
    const stored = productRepository.loadLocal();
    if (stored && stored.length > 0) {
      this.products = stored;
    }
    if (typeof window !== 'undefined') {
      this.loadedFromStorage = true;
    }
  }

  private persist(): void {
    productRepository.saveLocal(this.products);
  }

  // ---- Database writes -------------------------------------------------------
  // The browser copy is updated first so the screen reacts at once. The database
  // write runs after it. Only changed fields are sent, and stock is changed with a
  // compare-and-set, so a save never puts back stock or prices that changed since
  // this browser loaded the catalogue. Failed writes are queued for a retry.

  private inflight = new Set<Promise<boolean>>();

  private loadQueue(): PendingProductWrite[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(SYNC_QUEUE_KEY);
      const parsed = raw ? (JSON.parse(raw) as PendingProductWrite[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveQueue(queue: PendingProductWrite[]): void {
    if (typeof window === 'undefined') return;
    try {
      if (queue.length === 0) localStorage.removeItem(SYNC_QUEUE_KEY);
      else localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue.slice(-100)));
    } catch {
      // ignore storage errors
    }
  }

  /** Add a failed write to the queue, merging it with earlier ones for the same product. */
  private enqueue(op: PendingProductWrite): void {
    let queue = this.loadQueue();
    if (op.kind === 'delete') {
      queue = queue.filter((q) => q.productId !== op.productId);
      queue.push(op);
    } else if (op.kind === 'stock') {
      const existing = queue.find(
        (q): q is Extract<PendingProductWrite, { kind: 'stock' }> =>
          q.kind === 'stock' && q.productId === op.productId
      );
      if (existing) existing.delta += op.delta;
      else queue.push(op);
    } else if (op.kind === 'patch') {
      const existing = queue.find(
        (q): q is Extract<PendingProductWrite, { kind: 'patch' }> =>
          q.kind === 'patch' && q.productId === op.productId
      );
      if (existing) existing.fields = { ...existing.fields, ...op.fields };
      else queue.push(op);
    } else if (!queue.some((q) => q.kind === 'insert' && q.productId === op.productId)) {
      queue.push(op);
    }
    this.saveQueue(queue);
  }

  /** Use the stock the database reported, which may include other people's orders. */
  private applyStockFromDb(productId: string, stock: number): void {
    const product = this.products.find((p) => p.id === productId);
    if (!product || product.stock === stock) return;
    product.stock = stock;
    this.persist();
  }

  private async execute(op: PendingProductWrite): Promise<DbWriteResult> {
    if (!productRepository.isConfigured()) return 'skipped';
    const insertLocalCopy = async (): Promise<DbWriteResult> => {
      const product = this.products.find((p) => p.id === op.productId);
      if (!product) return 'ok'; // deleted since; nothing to save
      return (await productRepository.upsertInDb(product)) ? 'ok' : 'failed';
    };

    switch (op.kind) {
      case 'patch': {
        const result = await productRepository.patchInDb(op.productId, op.fields);
        return result === 'missing' ? insertLocalCopy() : result;
      }
      case 'stock': {
        const result = await productRepository.adjustStockInDb(op.productId, op.delta);
        if (result.status === 'ok' && result.stock !== undefined) {
          this.applyStockFromDb(op.productId, result.stock);
        }
        return result.status === 'missing' ? insertLocalCopy() : result.status;
      }
      case 'insert':
        return insertLocalCopy();
      case 'delete':
        return (await productRepository.deleteFromDb(op.productId)) ? 'ok' : 'failed';
    }
  }

  private async runWrite(op: PendingProductWrite): Promise<boolean> {
    const result = await this.execute(op);
    if (result === 'ok' || result === 'skipped') return true;
    this.enqueue(op);
    if (typeof window !== 'undefined') {
      const detail: ProductSyncFailedDetail = {
        productName: op.productName,
        kind: op.kind,
        pendingCount: this.loadQueue().length,
      };
      window.dispatchEvent(new CustomEvent(PRODUCT_SYNC_FAILED_EVENT, { detail }));
    }
    return false;
  }

  /** Start a database write in the background and remember it for `flushWrites`. */
  private write(op: PendingProductWrite): void {
    const promise = this.runWrite(op);
    this.inflight.add(promise);
    void promise.finally(() => this.inflight.delete(promise));
  }

  /** Wait for every database write started so far; true when all of them succeeded. */
  async flushWrites(): Promise<boolean> {
    const results = await Promise.all([...this.inflight]);
    return results.every(Boolean);
  }

  /** Writes that failed earlier and have not reached the database yet. */
  getPendingWrites(): PendingProductWrite[] {
    return this.loadQueue();
  }

  /** Try every queued write again. True when the queue is now empty. */
  async retryFailedWrites(): Promise<boolean> {
    const queue = this.loadQueue();
    if (queue.length === 0) return true;
    this.saveQueue([]);
    let allOk = true;
    for (const op of queue) {
      const result = await this.execute(op);
      if (result !== 'ok' && result !== 'skipped') {
        allOk = false;
        this.enqueue(op);
      }
    }
    return allOk;
  }

  getAllProducts(): Product[] {
    this.ensureLoaded();
    return this.products;
  }

  getProductBySlug(slug: string): Product | undefined {
    this.ensureLoaded();
    return this.products.find((p) => p.slug === slug);
  }

  getProductById(id: string): Product | undefined {
    this.ensureLoaded();
    return this.products.find((p) => p.id === id);
  }

  getProductsByCategory(category: string): Product[] {
    this.ensureLoaded();
    if (category === 'all' || !category) {
      return this.products;
    }
    return this.products.filter((p) => p.category === category);
  }

  getFeaturedProducts(): Product[] {
    this.ensureLoaded();
    return this.products.filter((p) => p.isFeatured);
  }

  getNewArrivals(): Product[] {
    this.ensureLoaded();
    return this.products.filter((p) => p.isNew);
  }

  searchProducts(query: string): Product[] {
    this.ensureLoaded();
    const q = query.toLowerCase().trim();
    if (!q) return this.products;
    return this.products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags?.some((t) => t.toLowerCase().includes(q))
    );
  }

  /** Adjusts stock locally (clamped to ≥ 0) and queues a compare-and-set delta write to Supabase. */
  updateProductStock(id: string, delta: number): boolean {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return false;
    product.stock = Math.max(0, product.stock + delta);
    this.persist();
    this.write({ kind: 'stock', productId: id, productName: product.name, delta });
    return true;
  }

  /** Sets the stock shown on this device to the value the server reported (no database write). */
  setLocalStock(id: string, stock: number): void {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product || product.stock === stock) return;
    product.stock = Math.max(0, Math.floor(stock));
    this.persist();
  }

  /** Changes the stock shown on this device only (offline copy, where there is no database). */
  changeLocalStock(id: string, delta: number): void {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return;
    product.stock = Math.max(0, product.stock + delta);
    this.persist();
  }

  /** Sets an exact non-negative stock value locally and patches `{ stock }` in Supabase. */
  setProductStock(id: string, exactStock: number): boolean {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return false;
    product.stock = Math.max(0, Math.floor(exactStock));
    this.persist();
    // An exact value is what the admin asked for (e.g. "Sold out" sets 0).
    this.write({ kind: 'patch', productId: id, productName: product.name, fields: { stock: product.stock } });
    return true;
  }

  /** Updates pricing locally and patches only changed fields in Supabase (`costPriceCNY` stores BDT). */
  updateProductPricing(
    id: string,
    priceBDT: number,
    costPriceCNY?: number,
    originalPriceBDT?: number
  ): boolean {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return false;
    const before = { ...product };
    if (!Number.isNaN(priceBDT) && priceBDT > 0) {
      product.priceBDT = Math.round(priceBDT);
    }
    if (costPriceCNY !== undefined && !Number.isNaN(costPriceCNY) && costPriceCNY >= 0) {
      product.costPriceCNY = Number(costPriceCNY);
    }
    if (originalPriceBDT !== undefined && !Number.isNaN(originalPriceBDT) && originalPriceBDT > 0) {
      product.originalPriceBDT = Math.round(originalPriceBDT);
    }
    this.persist();
    this.write({
      kind: 'patch',
      productId: id,
      productName: product.name,
      fields: changedProductFields(before, product),
    });
    return true;
  }

  /** Flips `isFeatured` locally and patches it in Supabase. */
  toggleProductFeatured(id: string): boolean {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return false;
    product.isFeatured = !product.isFeatured;
    this.persist();
    this.write({ kind: 'patch', productId: id, productName: product.name, fields: { isFeatured: product.isFeatured } });
    return true;
  }

  /** Sets `isFeatured` locally and patches it in Supabase. */
  setProductFeatured(id: string, isFeatured: boolean): boolean {
    this.ensureLoaded();
    const product = this.getProductById(id);
    if (!product) return false;
    product.isFeatured = Boolean(isFeatured);
    this.persist();
    this.write({ kind: 'patch', productId: id, productName: product.name, fields: { isFeatured: product.isFeatured } });
    return true;
  }

  /** Prepends a new product locally and inserts it into Supabase in the background. */
  addProduct(newProduct: Product): Product {
    this.ensureLoaded();
    this.products = [newProduct, ...this.products];
    this.persist();
    this.write({ kind: 'insert', productId: newProduct.id, productName: newProduct.name });
    return newProduct;
  }

  /** Updates a product locally and patches only the fields that changed in Supabase. */
  updateProduct(updatedProduct: Product): boolean {
    this.ensureLoaded();
    const idx = this.products.findIndex((p) => p.id === updatedProduct.id);
    if (idx === -1) return false;
    // Send only what the admin changed, so stock or prices changed elsewhere since
    // this page loaded (e.g. a customer order) are not put back.
    const fields = changedProductFields(this.products[idx], updatedProduct);
    this.products[idx] = { ...updatedProduct };
    this.persist();
    if (Object.keys(fields).length > 0) {
      this.write({ kind: 'patch', productId: updatedProduct.id, productName: updatedProduct.name, fields });
    }
    return true;
  }

  /** Removes a product locally and deletes it from Supabase in the background. */
  deleteProduct(id: string): boolean {
    this.ensureLoaded();
    const removed = this.products.find((p) => p.id === id);
    if (!removed) return false;
    this.products = this.products.filter((p) => p.id !== id);
    this.persist();
    this.write({ kind: 'delete', productId: id, productName: removed.name });
    return true;
  }

  /**
   * Reload a few products (e.g. the ones in the bag) from the database, so prices and
   * stock are current. A product the database no longer has is removed locally.
   * Returns false when the database was not reached; the local copy is then unchanged.
   */
  async refreshProductsFromDb(ids: string[]): Promise<boolean> {
    this.ensureLoaded();
    const unique = [...new Set(ids)];
    if (unique.length === 0) return true;
    const rows = await productRepository.fetchByIdsFromDb(unique);
    if (!rows) return false;
    const fresh = new Map(rows.map((row) => [row.id, row]));
    let changed = false;
    const next: Product[] = [];
    for (const product of this.products) {
      if (!unique.includes(product.id)) {
        next.push(product);
        continue;
      }
      const row = fresh.get(product.id);
      if (!row) {
        changed = true; // deleted in the database
        continue;
      }
      if (JSON.stringify(row) !== JSON.stringify(product)) changed = true;
      next.push(row);
      fresh.delete(product.id);
    }
    // In the database but not in this browser's copy yet
    if (fresh.size > 0) {
      next.push(...fresh.values());
      changed = true;
    }
    if (changed) {
      this.products = next;
      this.persist();
    }
    return true;
  }

  /** Pulls the full catalogue from Supabase and updates localStorage if non-empty. */
  async syncFromDatabase(): Promise<Product[]> {
    this.ensureLoaded();
    const remote = await productRepository.fetchAllFromDb();
    if (remote && remote.length > 0) {
      this.products = remote;
      this.persist();
    }
    return this.products;
  }

  /**
   * "Sync to DB": retry failed writes, then save every product. Products already in
   * the database are saved without `stock`, so live stock (lowered by orders) is kept.
   * New products are inserted with their stock.
   */
  async pushAllToDatabase(): Promise<boolean> {
    this.ensureLoaded();
    if (!productRepository.isConfigured()) return false;
    const retried = await this.retryFailedWrites();
    const existingIds = await productRepository.fetchAllIdsFromDb();
    if (!existingIds) return false;
    const existing = this.products.filter((p) => existingIds.has(p.id)).map(withoutStock);
    const added = this.products.filter((p) => !existingIds.has(p.id));
    const okExisting = await productRepository.upsertBatchInDb(existing);
    const okAdded = await productRepository.upsertBatchInDb(added);
    return retried && okExisting && okAdded;
  }

  /** Applies a CSV import merge locally, patches changed rows / inserts new rows in Supabase, and awaits completion. */
  async applyImportedProductsDiff(
    mergedProducts: Product[],
    changedProducts: Product[]
  ): Promise<boolean> {
    this.ensureLoaded();
    const before = new Map(this.products.map((p) => [p.id, p]));
    this.products = [...mergedProducts];
    this.persist();
    if (changedProducts.length === 0) {
      return true;
    }
    // Existing products: send only the columns the CSV changed (stock only if the
    // CSV changed it). New products: insert them whole.
    for (const product of changedProducts) {
      const previous = before.get(product.id);
      if (previous) {
        const fields = changedProductFields(previous, product);
        if (Object.keys(fields).length > 0) {
          this.write({ kind: 'patch', productId: product.id, productName: product.name, fields });
        }
      } else {
        this.write({ kind: 'insert', productId: product.id, productName: product.name });
      }
    }
    return this.flushWrites();
  }
}

/** Singleton product catalogue domain service. */
export const productService = new ProductService();
