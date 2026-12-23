import { PRIVATE } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CartView } from '@/components/shop/CartView';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/commerce.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Your cart', robots: PRIVATE };

// the cart belongs to a signed-in customer; the check runs per request, so it sits behind a boundary
async function Gate() {
  await requireUser('/cart');
  return <CartView />;
}

export default function Page() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Your cart</h1>
      <Suspense fallback={<Skeleton shape="list" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
