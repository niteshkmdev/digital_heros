import { PRIVATE } from '@/lib/seo/meta';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckoutForm } from '@/components/shop/CheckoutForm';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/commerce.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Checkout', robots: PRIVATE };

// the cart belongs to a signed-in customer; the check runs per request, so it sits behind a boundary
async function Gate() {
  await requireUser('/checkout');
  return <CheckoutForm />;
}

export default function Page() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Checkout</h1>
      <Suspense fallback={<Skeleton shape="form" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
