import { Product } from '../models/product.model';
import { productRepository } from '../repositories/product.repository';
import {
  productService,
  changedProductFields,
  PRODUCT_SYNC_FAILED_EVENT,
  type ProductSyncFailedDetail,
} from './product.service';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p1',
  name: 'Bud',
  slug: 'earring-bud',
  description: 'Pearl ear clip',
  category: 'earrings',
  categoryName: 'Earrings',
  priceBDT: 350,
  stock: 5,
  imageUrl: '/images/bud.webp',
  ...overrides,
});

const FIXTURES: Product[] = [
  makeProduct({}),
  makeProduct({ id: 'p2', name: 'Halo', slug: 'ring-halo', category: 'rings', categoryName: 'Rings', description: 'Steel ring' }),
  makeProduct({ id: 'p3', name: 'Chain', slug: 'bracelet-chain', category: 'bracelets', categoryName: 'Bracelets', description: 'Silver chain' }),
];

describe('ProductService', () => {
  beforeEach(async () => {
    jest
      .spyOn(productRepository, 'fetchAllFromDb')
      .mockResolvedValue(FIXTURES.map((p) => ({ ...p })));
    jest.spyOn(productRepository, 'upsertInDb').mockResolvedValue(true);
    await productService.syncFromDatabase();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should load all products from the database', () => {
    expect(productService.getAllProducts()).toHaveLength(3);
  });

  it('should filter products by category', () => {
    const earrings = productService.getProductsByCategory('earrings');
    expect(earrings).toHaveLength(1);
    expect(earrings.every((p) => p.category === 'earrings')).toBe(true);
  });

  it('should find a product by slug', () => {
    const product = productService.getProductBySlug('earring-bud');
    expect(product?.name).toBe('Bud');
  });

  it('should search products by keyword', () => {
    const results = productService.searchProducts('pearl');
    expect(results.some((p) => p.slug === 'earring-bud')).toBe(true);
  });

  it('should update product stock locally', () => {
    const product = productService.getAllProducts()[0];
    const initialStock = product.stock;

    productService.updateProductStock(product.id, -1);
    expect(product.stock).toBe(initialStock - 1);
  });
});

describe('changedProductFields', () => {
  it('returns only the fields that differ, never the id', () => {
    const before = makeProduct({});
    const after = { ...before, name: 'Bud II', stock: 5, images: ['/a.webp'] };
    expect(changedProductFields(before, after)).toEqual({ name: 'Bud II', images: ['/a.webp'] });
  });

  it('sends a cleared field as null so the database clears it too', () => {
    const before = makeProduct({ originalPriceBDT: 500 });
    const after = { ...before, originalPriceBDT: undefined };
    expect(changedProductFields(before, after)).toEqual({ originalPriceBDT: null });
  });
});

describe('ProductService database writes', () => {
  const store = new Map<string, string>();
  const fakeWindow = new EventTarget();
  const failures: ProductSyncFailedDetail[] = [];
  const onFailed = (e: Event) => failures.push((e as CustomEvent<ProductSyncFailedDetail>).detail);

  beforeAll(() => {
    Object.assign(globalThis, {
      window: fakeWindow,
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
    fakeWindow.addEventListener(PRODUCT_SYNC_FAILED_EVENT, onFailed);
  });

  afterAll(() => {
    fakeWindow.removeEventListener(PRODUCT_SYNC_FAILED_EVENT, onFailed);
    const g = globalThis as Record<string, unknown>;
    delete g.window;
    delete g.localStorage;
  });

  beforeEach(async () => {
    store.clear();
    failures.length = 0;
    jest.spyOn(productRepository, 'isConfigured').mockReturnValue(true);
    jest
      .spyOn(productRepository, 'fetchAllFromDb')
      .mockResolvedValue(FIXTURES.map((p) => ({ ...p })));
    await productService.syncFromDatabase();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('saves only the changed fields when a product is edited (stock left alone)', async () => {
    const patch = jest.spyOn(productRepository, 'patchInDb').mockResolvedValue('ok');
    const upsert = jest.spyOn(productRepository, 'upsertInDb').mockResolvedValue(true);
    const product = productService.getProductById('p1')!;

    productService.updateProduct({ ...product, name: 'Bud II', priceBDT: 400 });
    expect(await productService.flushWrites()).toBe(true);

    expect(patch).toHaveBeenCalledWith('p1', { name: 'Bud II', priceBDT: 400 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('inserts the whole product when an edited product is not in the database yet', async () => {
    jest.spyOn(productRepository, 'patchInDb').mockResolvedValue('missing');
    const upsert = jest.spyOn(productRepository, 'upsertInDb').mockResolvedValue(true);
    const product = productService.getProductById('p1')!;

    productService.updateProduct({ ...product, name: 'Bud II' });
    await productService.flushWrites();

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', name: 'Bud II', stock: 5 }));
  });

  it('changes stock by a delta and takes the stock the database reports', async () => {
    const adjust = jest
      .spyOn(productRepository, 'adjustStockInDb')
      .mockResolvedValue({ status: 'ok', stock: 2 });

    productService.updateProductStock('p1', -1);
    expect(productService.getProductById('p1')!.stock).toBe(4);
    await productService.flushWrites();

    expect(adjust).toHaveBeenCalledWith('p1', -1);
    // Another order had already taken stock in the database
    expect(productService.getProductById('p1')!.stock).toBe(2);
  });

  it('reports a failed save, queues it, and retries it later', async () => {
    const patch = jest.spyOn(productRepository, 'patchInDb').mockResolvedValue('failed');
    productService.setProductFeatured('p2', true);
    expect(await productService.flushWrites()).toBe(false);

    expect(failures).toEqual([{ productName: 'Halo', kind: 'patch', pendingCount: 1 }]);
    expect(productService.getPendingWrites()).toHaveLength(1);

    patch.mockResolvedValue('ok');
    expect(await productService.retryFailedWrites()).toBe(true);
    expect(patch).toHaveBeenLastCalledWith('p2', { isFeatured: true });
    expect(productService.getPendingWrites()).toHaveLength(0);
  });

  it('merges queued stock changes for the same product into one delta', async () => {
    const adjust = jest.spyOn(productRepository, 'adjustStockInDb').mockResolvedValue({ status: 'failed' });
    productService.updateProductStock('p3', -1);
    productService.updateProductStock('p3', -2);
    await productService.flushWrites();
    expect(productService.getPendingWrites()).toEqual([
      { kind: 'stock', productId: 'p3', productName: 'Chain', delta: -3 },
    ]);

    adjust.mockResolvedValue({ status: 'ok', stock: 2 });
    await productService.retryFailedWrites();
    expect(adjust).toHaveBeenLastCalledWith('p3', -3);
  });

  it('refreshes bag products with the price and stock in the database', async () => {
    jest.spyOn(productRepository, 'fetchByIdsFromDb').mockResolvedValue([
      { ...FIXTURES[0], priceBDT: 420, stock: 1 },
    ]);

    // p1 changed in the database; p2 was deleted there; p3 was not asked for
    await expect(productService.refreshProductsFromDb(['p1', 'p2'])).resolves.toBe(true);

    expect(productService.getProductById('p1')).toEqual(expect.objectContaining({ priceBDT: 420, stock: 1 }));
    expect(productService.getProductById('p2')).toBeUndefined();
    expect(productService.getProductById('p3')).toBeDefined();
  });

  it('keeps the local copy when the database cannot be reached', async () => {
    jest.spyOn(productRepository, 'fetchByIdsFromDb').mockResolvedValue(null);

    await expect(productService.refreshProductsFromDb(['p1'])).resolves.toBe(false);
    expect(productService.getProductById('p1')).toEqual(expect.objectContaining({ priceBDT: 350, stock: 5 }));
  });

  it('Sync to DB keeps live stock for products that already exist', async () => {
    jest.spyOn(productRepository, 'fetchAllIdsFromDb').mockResolvedValue(new Set(['p1', 'p2']));
    const batch = jest.spyOn(productRepository, 'upsertBatchInDb').mockResolvedValue(true);

    expect(await productService.pushAllToDatabase()).toBe(true);

    const [existing, added] = batch.mock.calls.map((call) => call[0]);
    expect(existing.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(existing.every((p) => !('stock' in p))).toBe(true);
    expect(added).toEqual([expect.objectContaining({ id: 'p3', stock: 5 })]);
  });
});
