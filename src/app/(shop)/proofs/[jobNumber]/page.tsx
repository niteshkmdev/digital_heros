import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProofReview } from '@/components/shop/ProofReview';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/proofs.module.css';

export const metadata: Metadata = { title: 'Check your proof' };

async function Gate({ params }: { params: Promise<{ jobNumber: string }> }) {
  const { jobNumber } = await params;
  await requireUser(`/proofs/${jobNumber}`);
  return <ProofReview jobNumber={jobNumber} />;
}

export default function ProofPage({ params }: PageProps<'/proofs/[jobNumber]'>) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Check your proof</h1>
      <Suspense fallback={<p className={styles.note}>Loading…</p>}>
        <Gate params={params} />
      </Suspense>
    </main>
  );
}
