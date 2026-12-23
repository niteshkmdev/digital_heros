import { JsonLd } from '@/lib/seo/json-ld';
import { pageMeta, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from '@/lib/seo/meta';
import { siteUrl } from '@/server/site-url';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Art } from '@/components/site/Art';
import { QuickQuote } from '@/components/site/QuickQuote';
import { ProductTile, WorkCard } from '@/components/site/Tiles';
import { ButtonLink } from '@/components/ui/Button';
import { getCatalogue, getPublicProduct } from '@/server/services/catalogue';
import { getShowcase } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = pageMeta({ title: SITE_TITLE, description: SITE_DESCRIPTION, path: '/' });

const STEPS = [
  { title: 'Configure', text: 'Size, material and quantity set the price. Volume discounts apply on their own.' },
  { title: 'Design or upload', text: 'Edit a template inside the safe area, or upload a PDF, SVG, AI or PNG.' },
  { title: 'Approve the proof', text: 'We send a proof after payment. Ask for changes as often as you need.' },
  { title: 'Made and delivered', text: 'Printed once you approve, delivered free. Reorder later in one click.' },
];

async function Storefront() {
  const [divisions, showcase] = await Promise.all([getCatalogue(), getShowcase()]);
  const products = divisions.flatMap((d) => d.products);
  const artOf = (slug: string) => showcase.find((s) => s.product.slug === slug);
  // the home page shows one tile per division, so it stays short however many products there are
  const lead = divisions.filter((d) => d.products.length > 0).map((d) => ({ division: d, product: d.products[0] }));
  // the quick quote prices the first product that can be sized freely, else the first one
  const quickSlug = products.find((p) => p.routes.designer)?.slug ?? products[0]?.slug;
  const quick = quickSlug ? await getPublicProduct(quickSlug) : null;
  const csv = products.find((p) => p.routes.csv);
  const csvArt = csv ? artOf(csv.slug) : undefined;
  // one piece of work from each of three different products
  const bench = products.flatMap((p) => showcase.filter((s) => s.product.slug === p.slug).slice(0, 1)).slice(0, 6);

  return (
    <main>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', name: SITE_NAME, url: siteUrl(), logo: `${siteUrl()}/icons/icon-512.png`, description: SITE_DESCRIPTION },
            { '@type': 'WebSite', name: SITE_NAME, url: siteUrl() },
          ],
        }}
      />
      <div className={styles.hero}>
        <div className={styles.heroInner}>
          <div>
            <h1 className={styles.heroTitle}>From labels to race bibs, priced to the millimetre</h1>
            <p className={styles.heroLead}>
              Pick something on the bench, set its size and quantity, and see the price with GST before you design a thing. Nothing prints until you approve a
              proof.
            </p>
            <ul className={styles.heroTiles} aria-label="Products">
              {lead.map(({ division: d, product: p }) => (
                <li key={p.slug}>
                  <Link href={`/products/${p.slug}`} className={styles.heroTile}>
                    <span className={styles.heroArt} dangerouslySetInnerHTML={{ __html: artOf(p.slug)?.mockup ?? '' }} aria-hidden />
                    {d.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {quick && <QuickQuote product={quick} />}
        </div>
      </div>

      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="ranges">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="ranges" className={styles.h2}>
                {lead.length === 6 ? 'Six ranges, one bench' : 'Everything on the bench'}
              </h2>
              <p>Each product takes any size or option it supports. Prices update as you choose.</p>
            </div>
            <Link href="/products">Compare all products</Link>
          </div>
          <div className={styles.tiles}>
            {lead.map(({ division: d, product: p }) => (
              <ProductTile
                key={p.slug}
                product={p}
                art={artOf(p.slug)}
                note={d.products.length > 1 ? `+${d.products.length - 1} more in ${d.name.toLowerCase()}` : undefined}
              />
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="runs">
          <h2 id="runs" className={styles.h2}>
            How an order runs
          </h2>
          <ol className={styles.steps4}>
            {STEPS.map((s, i) => (
              <li key={s.title} className={styles.step}>
                <span className={styles.stepNo}>{i + 1}</span>
                <h3 className={styles.stepTitle}>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
          <p className={styles.band}>
            Nothing prints until you approve it. Every version is kept and every approval is on record.
            <Link href="/how-it-works">How it works</Link>
          </p>
        </section>

        {bench.length > 0 && (
          <section className={styles.section} aria-labelledby="bench">
            <div className={styles.sectionHead}>
              <h2 id="bench" className={styles.h2}>
                From the bench
              </h2>
              <Link href="/gallery">See all work</Link>
            </div>
            <div className={styles.tiles}>
              {bench.map((w) => (
                <WorkCard key={w.id} item={w} />
              ))}
            </div>
          </section>
        )}
      </div>

      {csv && (
        <section className={styles.dark} aria-labelledby="csv">
          <div className={styles.darkInner}>
            <div>
              <h2 id="csv">A whole field of riders from one CSV</h2>
              <p>Upload a list of numbers and names. Each rider gets their own bib or plate; long names shrink to fit and numbers never move.</p>
              <ButtonLink href={`/products/${csv.slug}`}>Price {csv.name.toLowerCase()}</ButtonLink>
            </div>
            <div className={styles.darkArt}>
              <Art svg={csvArt?.mockup ?? null} label={`${csv.name}, illustration`} photo />
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <Skeleton shape="grid" />
        </main>
      }
    >
      <Storefront />
    </Suspense>
  );
}
