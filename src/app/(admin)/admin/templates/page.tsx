import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TemplatesList } from '@/components/admin/TemplatesList';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Templates' };

async function Gate() {
  await requirePermission({ template: ['view'] }, '/admin/templates');
  return <TemplatesList />;
}

export default function TemplatesPage() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Templates</h1>
          <p className={styles.sub}>A template is a starting layout for one product. Customers pick one, then edit it in the designer.</p>
        </div>
      </div>
      <Suspense fallback={<Skeleton shape="table" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
