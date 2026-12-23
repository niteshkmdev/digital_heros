import type { MetadataRoute } from 'next';
import { siteUrl } from '@/server/site-url';

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    // pages that need no indexing but may be linked say so themselves (noindex); these are never worth a visit
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/account'] },
    sitemap: `${base}/sitemap.xml`,
  };
}
