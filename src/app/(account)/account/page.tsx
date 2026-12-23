import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OverviewView } from '@/components/account/OverviewView';
import { requireUser } from '@/server/auth/session';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Your account' };

async function Gate() {
  // pages check for themselves; the layout check is not enough on its own
  await requireUser('/account');
  return <OverviewView />;
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton shape="stats" />}>
      <Gate />
    </Suspense>
  );
}
