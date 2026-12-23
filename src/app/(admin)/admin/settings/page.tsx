import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SettingsView } from '@/components/admin/SettingsView';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Settings' };

async function Gate() {
  await requirePermission({ setting: ['view'] }, '/admin/settings');
  return <SettingsView />;
}

export default function SettingsPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Settings</h1>
          <p className={styles.sub}>Lists and rules you can change without a developer.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="form" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
