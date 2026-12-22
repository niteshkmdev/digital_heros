import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ProductEditor } from '@/components/admin/ProductEditor';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';

export const metadata: Metadata = { title: 'Product' };

async function Gate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePermission({ product: ['view'] }, `/admin/products/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <ProductEditor id={id} />;
}

export default function ProductPage({ params }: PageProps<'/admin/products/[id]'>) {
  return (
    <main className={styles.editor}>
      <Suspense fallback={<p className={styles.note}>Loading…</p>}>
        <Gate params={params} />
      </Suspense>
    </main>
  );
}
