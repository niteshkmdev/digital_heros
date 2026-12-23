import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DesignsList } from '@/components/account/DesignsList';
import { requireUser } from '@/server/auth/session';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Saved designs' };

async function Gate() {
  // pages check for themselves; the layout check is not enough on its own
  await requireUser('/account/designs');
  return <DesignsList />;
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton shape="grid" />}>
      <Gate />
    </Suspense>
  );
}
