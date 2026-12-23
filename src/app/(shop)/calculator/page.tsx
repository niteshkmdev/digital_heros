import { pageMeta } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalculatorView } from '@/components/site/CalculatorView';
import { getCatalogue, getPublicProduct } from '@/server/services/catalogue';
import { selectionFromParams } from '@/lib/shop-url';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = pageMeta({
  title: 'Price calculator',
  description: 'Price any product, size, quantity and option with GST in seconds. No account needed.',
  path: '/calculator',
});

async function Loader({ searchParams }: PageProps<'/calculator'>) {
  const sp = await searchParams;
  const all = (await getCatalogue()).flatMap((d) => d.products.map((p) => ({ slug: p.slug, name: p.name })));
  const wanted = typeof sp.product === 'string' ? sp.product : undefined;
  const slug = all.find((p) => p.slug === wanted)?.slug ?? all[0]?.slug;
  const product = slug ? await getPublicProduct(slug) : null;
  if (!product) return <p>No products are on sale yet.</p>;
  return <CalculatorView products={all} product={product} initial={selectionFromParams(product.pricing, sp)} />;
}

export default function CalculatorPage(props: PageProps<'/calculator'>) {
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>Price calculator</h1>
      <p className={styles.lead}>Every product and option, with GST. No account needed.</p>
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Loader {...props} />
      </Suspense>
    </main>
  );
}
