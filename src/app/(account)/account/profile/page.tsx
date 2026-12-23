import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProfileForm } from '@/components/account/ProfileForm';
import { requireUser } from '@/server/auth/session';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Profile' };

async function Gate() {
  // pages check for themselves; the layout check is not enough on its own
  await requireUser('/account/profile');
  return <ProfileForm />;
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton shape="form" />}>
      <Gate />
    </Suspense>
  );
}
