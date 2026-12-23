import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { TemplateEditor } from '@/components/admin/TemplateEditor';
import { requirePermission } from '@/server/auth/session';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { title: 'Template' };

async function Gate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePermission({ template: ['view'] }, `/admin/templates/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <TemplateEditor id={id} />;
}

export default function TemplatePage({ params }: PageProps<'/admin/templates/[id]'>) {
  return (
    <main className={styles.editor}>
      <Suspense fallback={<Skeleton shape="detail" />}>
        <Gate params={params} />
      </Suspense>
    </main>
  );
}
