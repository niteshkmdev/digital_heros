import { pageMeta } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ProductTile } from '@/components/site/Tiles';
import { getCatalogue } from '@/server/services/catalogue';
import { getShowcase } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = pageMeta({
  title: 'All products',
  description: 'Stickers, labels, race numbers, MTB boards, stamps, trophies and laser-cut work, in any size or option we offer, priced live with GST.',
  path: '/products',
});

async function Tiles() {
  const [divisions, showcase] = await Promise.all([getCatalogue(), getShowcase()]);
  return (
    <>
      {divisions
        .filter((d) => d.products.length > 0)
        .map((d) => (
          <section key={d.slug} className={styles.section} aria-labelledby={`d-${d.slug}`}>
            <div className={styles.sectionHead}>
              <div>
                <h2 id={`d-${d.slug}`} className={styles.h2}>
                  {d.name}
                </h2>
                {d.summary && <p>{d.summary}</p>}
              </div>
            </div>
            <div className={styles.tiles}>
              {d.products.map((p) => (
                <ProductTile key={p.slug} product={p} art={showcase.find((s) => s.product.slug === p.slug)} />
              ))}
            </div>
          </section>
        ))}
    </>
  );
}

export default function ProductsPage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>All products</h1>
      <p className={styles.lead}>One product covers every size and option, priced live.</p>
      <div className={styles.band}>
        <p>Comparing products? Price any product and option in one place, with GST.</p>
        <Link href="/calculator">Open the price calculator</Link>
      </div>
      <Suspense fallback={<Skeleton shape="grid" />}>
        <Tiles />
      </Suspense>
    </main>
  );
}
