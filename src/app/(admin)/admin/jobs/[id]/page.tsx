import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { JobDetail } from '@/components/admin/JobDetail';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Job' };

async function Gate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePermission({ job: ['view'] }, `/admin/jobs/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <JobDetail id={id} />;
}

export default function JobPage({ params }: PageProps<'/admin/jobs/[id]'>) {
  return (
    <main className={styles.page}>
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Gate params={params} />
      </Suspense>
    </main>
  );
}
