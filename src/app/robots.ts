/** `robots.txt`: lets search engines crawl the store, keeps them out of admin, API and private pages. */
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/core/utils/site.util';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/checkout', '/account'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
