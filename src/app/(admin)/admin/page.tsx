import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardView } from '@/components/admin/DashboardView';
import { requireAdmin } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Dashboard' };

async function Gate() {
  // Every console page checks for itself: Next renders a page in parallel with its layout,
  // so the layout's check alone would still send this page's content to the browser.
  await requireAdmin();
  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Dashboard</h1>
          <p className={styles.sub}>What needs a person today.</p>
        </div>
      </div>
      <DashboardView />
    </>
  );
}

export default function AdminHome() {
  return (
    <main className={styles.page}>
      <Suspense fallback={<Skeleton shape="stats" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
