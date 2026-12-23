import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TemplateEditor } from '@/components/admin/TemplateEditor';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'New template' };

async function Gate() {
  await requirePermission({ template: ['create'] }, '/admin/templates/new');
  return <TemplateEditor id={null} />;
}

export default function NewTemplatePage() {
  return (
    <main className={styles.editor}>
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
