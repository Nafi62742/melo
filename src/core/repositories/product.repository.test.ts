/** Unit tests for `ProductRepository`: admin writes through `/api/admin/products` and checkout's compare-and-set stock writes. */

import type { ProductRepository } from './product.repository';

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit?]>;

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

/** Load the repository with Supabase keys set (they are read when the module loads). */
function loadRepository(): ProductRepository {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
  let repo: ProductRepository | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    repo = (require('./product.repository') as typeof import('./product.repository')).productRepository;
  });
  return repo!;
}

describe('ProductRepository database writes', () => {
  let fetchMock: FetchMock;
  let repo: ProductRepository;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    repo = loadRepository();
  });

  afterAll(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });

  it('patchInDb sends only the given fields to the admin route, never to Supabase', async () => {
    fetchMock.mockReturnValueOnce(json({ ok: true, data: { found: true } }));

    await expect(repo.patchInDb('p1', { name: 'Bud II' })).resolves.toBe('ok');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/products/p1');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ fields: { name: 'Bud II' } });
  });

  it('patchInDb reports a missing row and a refused request', async () => {
    fetchMock
      .mockReturnValueOnce(json({ ok: true, data: { found: false } }))
      .mockReturnValueOnce(json({ error: 'Admin sign-in required.' }, 401));

    await expect(repo.patchInDb('p9', { name: 'x' })).resolves.toBe('missing');
    await expect(repo.patchInDb('p9', { name: 'x' })).resolves.toBe('failed');
  });

  it('adjustStockInDb writes only if stock is unchanged since it was read', async () => {
    fetchMock
      .mockReturnValueOnce(json([{ stock: 5 }])) // read
      .mockReturnValueOnce(json([])) // someone else changed it: no row matched
      .mockReturnValueOnce(json([{ stock: 3 }])) // read again
      .mockReturnValueOnce(json([{ id: 'p1', stock: 2 }])); // write succeeds

    await expect(repo.adjustStockInDb('p1', -1)).resolves.toEqual({ status: 'ok', stock: 2 });

    const writes = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(writes.map(([url]) => url)).toEqual([
      'https://example.supabase.co/rest/v1/products?id=eq.p1&stock=eq.5',
      'https://example.supabase.co/rest/v1/products?id=eq.p1&stock=eq.3',
    ]);
    expect(JSON.parse(String(writes[1][1]?.body))).toEqual({ stock: 2 });
  });

  it('adjustStockInDb never goes below zero', async () => {
    fetchMock.mockReturnValueOnce(json([{ stock: 1 }])).mockReturnValueOnce(json([{ id: 'p1', stock: 0 }]));

    await expect(repo.adjustStockInDb('p1', -3)).resolves.toEqual({ status: 'ok', stock: 0 });
  });

  it('adjustStockInDb gives up after repeated conflicts', async () => {
    fetchMock.mockImplementation((_url, init) => (init?.method === 'PATCH' ? json([]) : json([{ stock: 4 }])));

    await expect(repo.adjustStockInDb('p1', -1)).resolves.toEqual({ status: 'failed' });
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it('fetchByIdsFromDb reads only the given products, uncached', async () => {
    fetchMock.mockReturnValueOnce(json([{ id: 'p1' }]));

    await expect(repo.fetchByIdsFromDb(['p1', 'p2'])).resolves.toEqual([{ id: 'p1' }]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(decodeURIComponent(url)).toBe('https://example.supabase.co/rest/v1/products?select=*&id=in.("p1","p2")');
    expect(init?.cache).toBe('no-store');
  });

  it('fetchByIdsFromDb returns null when the database cannot be read', async () => {
    fetchMock.mockReturnValueOnce(json({ message: 'down' }, 500));
    await expect(repo.fetchByIdsFromDb(['p1'])).resolves.toBeNull();
  });

  it('withoutStock drops only the stock field', () => {
    let withoutStock: typeof import('./product.repository').withoutStock | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      withoutStock = (require('./product.repository') as typeof import('./product.repository')).withoutStock;
    });
    const product = { id: 'p1', name: 'Bud', slug: 'b', description: '', category: 'earrings', categoryName: 'Earrings', priceBDT: 1, stock: 4, imageUrl: '/x' };
    expect(withoutStock!(product)).toEqual({ id: 'p1', name: 'Bud', slug: 'b', description: '', category: 'earrings', categoryName: 'Earrings', priceBDT: 1, imageUrl: '/x' });
  });
});
