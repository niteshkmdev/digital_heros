import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReportsView } from '@/components/admin/ReportsView';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Reports' };

async function Gate() {
  await requirePermission({ report: ['view'] }, '/admin/reports');
  return <ReportsView />;
}

export default function ReportsPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Reports</h1>
          <p className={styles.sub}>Orders, revenue and what each product family brings in.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="stats" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
