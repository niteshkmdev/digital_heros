import { pageMeta } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { TemplateCard, WorkCard } from '@/components/site/Tiles';
import { cx } from '@/lib/format';
import { getLogos, getShowcase } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = pageMeta({
  title: 'Gallery: designs and templates',
  description: 'Sample products, templates you can edit online and logo examples for labels, race numbers, stamps, trophies and more.',
  path: '/gallery',
});

/** The filter is in the address (?family=), so a filtered view can be linked to. */
async function Work({ searchParams }: PageProps<'/gallery'>) {
  const sp = await searchParams;
  const [all, logos] = await Promise.all([getShowcase(), getLogos()]);
  const families = [...new Map(all.map((i) => [i.division.slug, i.division.name]))];
  const wanted = typeof sp.family === 'string' ? sp.family : undefined;
  const current = families.some(([slug]) => slug === wanted) ? wanted : undefined;
  const shown = all.filter((i) => !current || i.division.slug === current);
  return (
    <>
      <nav aria-label="Product family">
        <ul className={styles.filters}>
          {[['', 'All work'], ...families].map(([slug, name]) => {
            const on = (current ?? '') === slug;
            return (
              <li key={slug || 'all'}>
                <Link
                  href={slug ? `/gallery?family=${slug}` : '/gallery'}
                  className={cx(styles.filter, on && styles.filterOn)}
                  aria-current={on ? 'page' : undefined}
                >
                  {name}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-labelledby="pieces">
        <div className={styles.sectionHead}>
          <h2 id="pieces" className={styles.h2}>
            Finished pieces
          </h2>
          <p>Our designs on the things they are printed on.</p>
        </div>
        {shown.length === 0 ? (
          <p>No sample work yet.</p>
        ) : (
          <div className={styles.tiles}>
            {shown.map((i) => (
              <WorkCard key={i.id} item={i} />
            ))}
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="templates">
        <div className={styles.sectionHead}>
          <h2 id="templates" className={styles.h2}>
            Design templates
          </h2>
          <p>Open one in the designer and change the words, colours of text and logo.</p>
        </div>
        <div className={styles.templates}>
          {shown.map((i) => (
            <TemplateCard key={i.id} item={i} />
          ))}
        </div>
      </section>

      {!current && (
        <section className={styles.section} aria-labelledby="logos">
          <div className={styles.sectionHead}>
            <h2 id="logos" className={styles.h2}>
              Logo examples
            </h2>
            <p>Invented brands. Upload your own logo in the designer, or ask us for help with one.</p>
          </div>
          <ul className={styles.logos}>
            {logos.map((l) => (
              <li key={l.slug}>
                <div className={styles.logo} role="img" aria-label={`${l.name}, ${l.trade} logo example`} dangerouslySetInnerHTML={{ __html: l.svg }} />
                <p>
                  <strong>{l.name}</strong>
                  <span>{l.trade}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function GalleryPage(props: PageProps<'/gallery'>) {
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>Work from the bench</h1>
      <p className={styles.lead}>
        Finished pieces, the templates behind them, and logo examples. The pictures are our own illustrations, not photographs of customer jobs.
      </p>
      <Suspense fallback={<Skeleton shape="grid" />}>
        <Work {...props} />
      </Suspense>
    </main>
  );
}
