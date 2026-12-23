import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';
import { getCatalogue } from '@/server/services/catalogue';
import { siteUrl } from '@/server/site-url';

/** The public pages and every live product. Cached like the catalogue, so a new product appears within hours. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  cacheLife('hours');
  const base = siteUrl();
  const products = (await getCatalogue()).flatMap((d) => d.products);
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/products`, changeFrequency: 'weekly', priority: 0.9 },
    ...products.map((p) => ({ url: `${base}/products/${p.slug}`, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...['/calculator', '/gallery', '/upload', '/how-it-works'].map((path) => ({ url: `${base}${path}`, changeFrequency: 'monthly' as const, priority: 0.6 })),
  ];
}
