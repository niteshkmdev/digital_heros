import { pageMeta } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { UploadView } from '@/components/site/UploadView';
import { selectionFromParams } from '@/lib/shop-url';
import { getCatalogue, getPublicProduct } from '@/server/services/catalogue';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = pageMeta({
  title: 'Upload finished artwork',
  description: 'Upload a PDF, SVG, AI, PNG or JPG, check it against the product and order it. You approve a proof before anything prints.',
  path: '/upload',
});

async function Loader({ searchParams }: PageProps<'/upload'>) {
  const sp = await searchParams;
  // only products that take supplied artwork
  const all = (await getCatalogue()).flatMap((d) => d.products.filter((p) => p.routes.upload).map((p) => ({ slug: p.slug, name: p.name })));
  const wanted = typeof sp.product === 'string' ? sp.product : undefined;
  const slug = all.find((p) => p.slug === wanted)?.slug ?? all[0]?.slug;
  const product = slug ? await getPublicProduct(slug) : null;
  if (!product) return <p>No product takes uploaded artwork yet.</p>;
  return <UploadView key={product.slug} products={all} product={product} initial={selectionFromParams(product.pricing, sp)} />;
}

export default function UploadPage(props: PageProps<'/upload'>) {
  return (
    <main className={styles.narrow}>
      <h1 className={styles.h1}>Upload finished artwork</h1>
      <p className={styles.lead}>PDF, AI, SVG, PNG or JPG. Staff check every file before your proof.</p>
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Loader {...props} />
      </Suspense>
    </main>
  );
}
