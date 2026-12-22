import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Designer } from '@/components/design/Designer';
import { getPublicProduct } from '@/server/services/catalogue';
import { getProductTemplates } from '@/server/services/templates';
import styles from '@/styles/modules/pages/design.module.css';

export const metadata: Metadata = { title: 'Design online' };

/** The product and its templates are cached with the catalogue; the editor itself runs in the browser (D46). */
async function Loader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product || !product.routes.designer) notFound();
  const { templates, assets } = await getProductTemplates(slug);
  return (
    <>
      <h1 className="sr-only">Design your {product.name.toLowerCase()} online</h1>
      <Designer product={product} templates={templates} assets={assets} />
    </>
  );
}

export default function DesignPage({ params }: PageProps<'/design/[slug]'>) {
  return (
    <main className={styles.page}>
      <Suspense fallback={<p className={styles.loading}>Loading the designer…</p>}>
        <Loader params={params} />
      </Suspense>
    </main>
  );
}
