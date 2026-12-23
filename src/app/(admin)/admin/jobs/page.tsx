import type { Metadata } from 'next';
import { Suspense } from 'react';
import { JobsView } from '@/components/admin/JobsView';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Jobs' };

async function Gate() {
  await requirePermission({ job: ['view'] }, '/admin/jobs');
  return <JobsView />;
}

export default function JobsPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Jobs</h1>
          <p className={styles.sub}>Every item ordered is one job. Drag a card or use its menu to change stage.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="table" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
