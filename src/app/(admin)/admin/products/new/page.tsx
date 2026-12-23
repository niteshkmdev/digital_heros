import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductEditor } from '@/components/admin/ProductEditor';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'New product' };

async function Gate() {
  await requirePermission({ product: ['create'] }, '/admin/products/new');
  return <ProductEditor id={null} />;
}

export default function NewProductPage() {
  return (
    <main className={styles.editor}>
      <Suspense fallback={<Skeleton shape="form" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
