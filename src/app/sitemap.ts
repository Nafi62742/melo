/**
 * `sitemap.xml`: the home page, the shop, one shop link per category and every product page,
 * so search engines find new products without waiting to follow links. Rebuilt hourly.
 */
import type { MetadataRoute } from 'next';
import { productRepository } from '@/core/repositories/product.repository';
import { productService } from '@/core/services/product.service';
import { SITE_URL } from '@/core/utils/site.util';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await productRepository.fetchAllFromDb()) ?? productService.getAllProducts();
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const now = new Date();

  return [
    { url: SITE_URL, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    ...categories.map((category) => ({
      url: `${SITE_URL}/shop?category=${encodeURIComponent(category)}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...products.map((product) => ({
      url: `${SITE_URL}/product/${encodeURIComponent(product.slug)}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
      images: product.imageUrl ? [new URL(product.imageUrl, SITE_URL).toString()] : undefined,
    })),
  ];
}
