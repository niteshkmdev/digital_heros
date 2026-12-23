import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StaffProfile } from '@/components/admin/StaffProfile';
import { requireAdmin } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'My profile' };

async function Gate() {
  await requireAdmin('/admin/profile');
  return <StaffProfile />;
}

export default function ProfilePage() {
  return (
    <main className={`${styles.page} ${styles.narrow}`}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>My profile</h1>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="form" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
