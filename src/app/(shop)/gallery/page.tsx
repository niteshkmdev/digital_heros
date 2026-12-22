import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { WorkCard } from '@/components/site/Tiles';
import { cx } from '@/lib/format';
import { getShowcase } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';

export const metadata: Metadata = { title: 'Gallery', description: 'Sample work from the bench, by product family. Price one like it in a click.' };

/** The filter is in the address (?product=), so a filtered view can be linked to. */
async function Work({ searchParams }: PageProps<'/gallery'>) {
  const sp = await searchParams;
  const all = await getShowcase();
  const families = [...new Map(all.map((i) => [i.product.slug, i.product.name]))];
  const wanted = typeof sp.product === 'string' ? sp.product : undefined;
  const current = families.some(([slug]) => slug === wanted) ? wanted : undefined;
  const shown = all.filter((i) => !current || i.product.slug === current);
  return (
    <>
      <nav aria-label="Product family">
        <ul className={styles.filters}>
          <li>
            <Link href="/gallery" className={cx(styles.filter, !current && styles.filterOn)} aria-current={!current ? 'page' : undefined}>
              All work
            </Link>
          </li>
          {families.map(([slug, name]) => (
            <li key={slug}>
              <Link
                href={`/gallery?product=${slug}`}
                className={cx(styles.filter, current === slug && styles.filterOn)}
                aria-current={current === slug ? 'page' : undefined}
              >
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {shown.length === 0 ? (
        <p>No sample work yet.</p>
      ) : (
        <div className={styles.tiles}>
          {shown.map((i) => (
            <WorkCard key={i.id} item={i} headingLevel={2} />
          ))}
        </div>
      )}
    </>
  );
}

export default function GalleryPage(props: PageProps<'/gallery'>) {
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>Work from the bench</h1>
      <p className={styles.lead}>Sample renders drawn from our own templates. Real photographs of finished jobs will replace them.</p>
      <Suspense fallback={<p>Loading…</p>}>
        <Work {...props} />
      </Suspense>
    </main>
  );
}
