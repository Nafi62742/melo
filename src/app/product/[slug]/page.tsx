/**
 * Product detail route (`/product/[slug]`): server component that fetches the product from Supabase
 * first (ISR 60s) and falls back to the offline seed catalogue before rendering `ProductDetailFeature`.
 */

import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { productRepository } from '@/core/repositories/product.repository';
import { productService } from '@/core/services/product.service';
import { ProductDetailFeature } from '@/features/product-detail/product-detail.feature';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

async function getProductBySlug(slug: string) {
  // First try remote database if configured
  const remote = await productRepository.fetchBySlugFromDb(slug);
  if (remote) return remote;
  // Fall back to offline/local catalogue
  return productService.getProductBySlug(slug) || null;
}

/** Pre-generates static route params from Supabase product slugs, falling back to local seed data. */
export async function generateStaticParams() {
  const remoteSlugs = await productRepository.fetchAllSlugsFromDb();
  if (remoteSlugs.length > 0) {
    return remoteSlugs.map((slug) => ({ slug }));
  }
  return productService.getAllProducts().map((p) => ({ slug: p.slug }));
}

/** Builds per-product page title and description metadata from the resolved product. */
export async function generateMetadata({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return { title: 'Product Not Found | MELO' };
  }

  return {
    title: `${product.name} | MELO Bangladesh`,
    description: product.description,
  };
}

async function ProductPageContent({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  return <ProductDetailFeature product={product} />;
}

/** Renders the product detail page inside a Suspense boundary, or triggers `notFound()` if missing. */
export default function ProductPage({ params }: ProductPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-20 text-center text-xs text-ink-muted">
          Loading piece details...
        </div>
      }
    >
      <ProductPageContent params={params} />
    </Suspense>
  );
}
