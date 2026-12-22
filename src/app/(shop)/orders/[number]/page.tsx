import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrderView } from '@/components/shop/OrderView';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/commerce.module.css';

export const metadata: Metadata = { title: 'Your order' };

async function Gate({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  await requireUser(`/orders/${number}`);
  return <OrderView number={number} />;
}

export default function OrderPage({ params }: PageProps<'/orders/[number]'>) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Your order</h1>
      <Suspense fallback={<p className={styles.note}>Loading…</p>}>
        <Gate params={params} />
      </Suspense>
    </main>
  );
}
