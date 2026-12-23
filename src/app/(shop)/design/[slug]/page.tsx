import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Designer } from '@/components/design/Designer';
import { getPublicProduct } from '@/server/services/catalogue';
import { getProductTemplates } from '@/server/services/templates';
import styles from '@/styles/modules/pages/design.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export async function generateMetadata({ params }: PageProps<'/design/[slug]'>): Promise<Metadata> {
  const product = await getPublicProduct((await params).slug);
  // a tool, not a page to land on: the product page is the one for search results
  return { title: product ? `Design ${product.name.toLowerCase()} online` : 'Design online', robots: { index: false, follow: true } };
}

/** The product and its templates are cached with the catalogue; the editor itself runs in the browser (D46). */
async function Loader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product || !product.routes.designer) notFound();
  // signing the background links uses random ids, so this part is per request
  await connection();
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
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Loader params={params} />
      </Suspense>
    </main>
  );
}
