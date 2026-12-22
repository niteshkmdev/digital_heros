import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductEditor } from '@/components/admin/ProductEditor';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';

export const metadata: Metadata = { title: 'New product' };

async function Gate() {
  await requirePermission({ product: ['create'] }, '/admin/products/new');
  return <ProductEditor id={null} />;
}

export default function NewProductPage() {
  return (
    <main className={styles.editor}>
      <Suspense fallback={<p className={styles.note}>Loading…</p>}>
        <Gate />
      </Suspense>
    </main>
  );
}
