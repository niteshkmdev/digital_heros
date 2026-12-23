import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductsList } from '@/components/admin/ProductsList';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Products' };

async function Gate() {
  await requirePermission({ product: ['view'] }, '/admin/products');
  return <ProductsList />;
}

export default function ProductsPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Products</h1>
          <p className={styles.sub}>One product covers every size and option. Its price rules live inside it.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="table" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
