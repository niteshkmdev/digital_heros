import type { Metadata } from 'next';
import { Suspense } from 'react';
import { UsersView } from '@/components/admin/UsersView';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Users' };

async function Gate() {
  await requirePermission({ user: ['list'] }, '/admin/users');
  return <UsersView />;
}

export default function UsersPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Users</h1>
          <p className={styles.sub}>New sign-ups are customers. Promote them by changing their role. The owner cannot be changed or removed by other admins.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="table" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
