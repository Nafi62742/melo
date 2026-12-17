/**
 * Product detail route (`/product/[slug]`): server component that fetches the product from Supabase
 * first (ISR 60s) and falls back to the offline seed catalogue before rendering `ProductDetailFeature`.
 */

import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { productRepository } from '@/core/repositories/product.repository';
import { productService } from '@/core/services/product.service';
import { ProductDetailFeature } from '@/features/product-detail/product-detail.feature';
import type { Product } from '@/core/models/product.model';
import { categoryKeywordsBn, ORDER_LINE_BN, SITE_URL } from '@/core/utils/site.util';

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

  const keywordsBn = categoryKeywordsBn(product.category);
  const path = `/product/${product.slug}`;
  return {
    title: `${product.name} | MELO Bangladesh`,
    // The page renders in English for search engines; the Bangla words make it findable in Bangla.
    description: [product.description, keywordsBn && `${keywordsBn} — ৳${product.priceBDT}।`, ORDER_LINE_BN]
      .filter(Boolean)
      .join(' '),
    alternates: { canonical: path },
    openGraph: {
      title: `${product.name} | MELO Bangladesh`,
      description: product.description,
      url: path,
      images: product.imageUrl ? [{ url: product.imageUrl, alt: product.name }] : undefined,
    },
  };
}

async function ProductPageContent({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product)).replace(/</g, '\\u003c') }}
      />
      <ProductDetailFeature product={product} />
    </>
  );
}

/** Product structured data (price, stock, images) so search results can show them. */
function productJsonLd(product: Product) {
  const url = `${SITE_URL}/product/${product.slug}`;
  const images = [product.imageUrl, ...(product.images ?? [])]
    .filter(Boolean)
    .map((src) => new URL(src, SITE_URL).toString());
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: [...new Set(images)],
    sku: product.id,
    category: product.categoryName,
    url,
    brand: { '@type': 'Brand', name: 'MELO' },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'BDT',
      price: product.priceBDT,
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${SITE_URL}/#organization` },
    },
  };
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
