import { FileCheck2, ReceiptIndianRupee, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Art } from '@/components/site/Art';
import { Configurator } from '@/components/site/Configurator';
import { TemplateCard } from '@/components/site/Tiles';
import { JsonLd } from '@/lib/seo/json-ld';
import { pageMeta, PRIVATE, SITE_NAME } from '@/lib/seo/meta';
import { priceQuote } from '@/lib/pricing';
import { siteUrl } from '@/server/site-url';
import { selectionFromParams } from '@/lib/shop-url';
import { getPublicProduct } from '@/server/services/catalogue';
import { getShowcase } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export async function generateMetadata({ params }: PageProps<'/products/[slug]'>): Promise<Metadata> {
  const product = await getPublicProduct((await params).slug);
  if (!product) return { title: 'Product not found', robots: PRIVATE };
  return pageMeta({
    title: `${product.name}: price online`,
    description: `${product.summary} See the live price with GST, design online and approve a proof before it prints.`,
    path: `/products/${product.slug}`,
    image: { url: `/products/${product.slug}/share.png`, width: 1200, height: 630, alt: `Sample of ${product.name}` },
  });
}

/** The product, its live price and its sample work. The choice in the link opens pre-selected (D100). */
async function Loader({ params, searchParams }: PageProps<'/products/[slug]'>) {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product) notFound();
  const [sp, showcase] = await Promise.all([searchParams, getShowcase()]);
  const work = showcase.filter((s) => s.product.slug === slug);
  const initial = selectionFromParams(product.pricing, sp);
  const hero = work[0];
  const p = product.print;
  const base = siteUrl();
  const url = `${base}/products/${product.slug}`;
  // the price search engines may show: the product as it first opens, priced like every other quote
  const quote = priceQuote(product.pricing, selectionFromParams(product.pricing, {}));

  return (
    <main className={styles.page}>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Product',
              name: product.name,
              description: product.summary,
              image: `${url}/share.png`,
              category: product.division.name,
              brand: { '@type': 'Brand', name: SITE_NAME },
              ...(quote.ok && {
                offers: {
                  '@type': 'Offer',
                  url,
                  priceCurrency: 'INR',
                  price: (quote.totalPaise / 100).toFixed(2),
                  availability: 'https://schema.org/InStock',
                  description: `${quote.selection.qty} units with the standard options, GST included`,
                },
              }),
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Products', item: `${base}/products` },
                { '@type': 'ListItem', position: 2, name: product.name, item: url },
              ],
            },
          ],
        }}
      />
      <nav aria-label="Breadcrumb" className={styles.crumbs}>
        <Link href="/products">Products</Link>
        <span aria-hidden>/</span>
        <span aria-current="page">{product.name}</span>
      </nav>
      <div className={styles.productGrid}>
        <div className={styles.productArt}>
          <Art svg={hero?.mockup ?? null} label={`${product.name}, illustration`} photo />
          <p className={styles.legendRow}>
            <span>Dimensions in millimetres</span>
            <span>Bleed {p.bleedMm} mm</span>
            <span>Safe area {p.safeMm} mm inside the edge</span>
          </p>
        </div>
        <div>
          <h1 className={styles.h1}>{product.name}</h1>
          <p className={styles.lead}>{product.summary}</p>
          <ul className={styles.assure}>
            <li>
              <FileCheck2 size={16} aria-hidden /> Proof before print
            </li>
            <li>
              <Truck size={16} aria-hidden /> Free delivery
            </li>
            <li>
              <ReceiptIndianRupee size={16} aria-hidden /> GST invoice
            </li>
          </ul>
          <Configurator product={product} initial={initial} />
        </div>
      </div>

      <section className={styles.section} aria-labelledby="details">
        <div className={styles.two}>
          <div className={styles.panel}>
            <h2 id="details" className={styles.panelTitle}>
              Print details
            </h2>
            <dl className={styles.facts}>
              <div>
                <dt>Bleed</dt>
                <dd>{p.bleedMm} mm on every side</dd>
              </div>
              <div>
                <dt>Safe area</dt>
                <dd>{p.safeMm} mm inside the edge</dd>
              </div>
              <div>
                <dt>Resolution</dt>
                <dd>{p.dpi} DPI</dd>
              </div>
              <div>
                <dt>Artwork</dt>
                <dd>
                  {[
                    product.routes.designer && 'online designer',
                    product.routes.upload && 'upload PDF, SVG, AI, PNG or JPG',
                    product.routes.csv && 'one design per row from a CSV',
                  ]
                    .filter(Boolean)
                    .join('; ')}
                </dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>Free, after you approve the proof</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {work.length > 0 && (
        <section className={styles.section} aria-labelledby="templates">
          <div className={styles.sectionHead}>
            <h2 id="templates" className={styles.h2}>
              Start from a template
            </h2>
            <p>Pick one in the designer and make it yours.</p>
          </div>
          <div className={styles.tiles}>
            {work.map((w) => (
              <TemplateCard key={w.id} item={w} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export default function ProductPage(props: PageProps<'/products/[slug]'>) {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <Skeleton shape="detail" />
        </main>
      }
    >
      <Loader {...props} />
    </Suspense>
  );
}
