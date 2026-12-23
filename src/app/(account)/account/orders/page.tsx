import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrdersList } from '@/components/account/OrdersList';
import { requireUser } from '@/server/auth/session';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Your orders' };

async function Gate() {
  // pages check for themselves; the layout check is not enough on its own
  await requireUser('/account/orders');
  return <OrdersList />;
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton shape="list" />}>
      <Gate />
    </Suspense>
  );
}
