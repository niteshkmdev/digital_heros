'use client';

import { RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { FLAG_LABELS, STAGE_LABELS, type Flag, type Stage } from '@/lib/jobs';
import styles from '@/styles/modules/pages/account.module.css';

/** The status of a job in words: a hold or cancellation wins over the stage. */
export function StatusBadge({ stage, flag }: { stage: string; flag: string }) {
  const label = flag !== 'none' ? FLAG_LABELS[flag as Flag] : STAGE_LABELS[stage as Stage];
  const tone =
    flag === 'cancelled' ? styles.bad : flag === 'on_hold' ? styles.warn : stage === 'completed' ? styles.good : stage === 'proof' ? styles.attention : '';
  return <span className={`${styles.badge} ${tone}`}>{label}</span>;
}

/** One-click reorder of a past job (D75): into the cart, then on to the cart to check it. */
export function ReorderButton({ jobNumber, size = 'sm' }: { jobNumber: string; size?: 'sm' | 'md' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiCall(`/api/v1/jobs/${jobNumber}/reorder`, { method: 'POST' });
      router.push('/cart');
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not reorder this job.');
      setBusy(false);
    }
  };
  return (
    <span className={styles.reorder}>
      <Button kind="secondary" size={size} icon={<RotateCcw size={15} aria-hidden />} onClick={go} disabled={busy} aria-label={`Reorder job ${jobNumber}`}>
        {busy ? 'Adding…' : 'Reorder'}
      </Button>
      {error && (
        <span className={styles.alert} role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

export const proofLink = (jobNumber: string, stage: string, flag: string) =>
  flag === 'none' && ['proof', 'artwork', 'production', 'completed'].includes(stage) ? (
    <Link href={`/proofs/${jobNumber}`}>{stage === 'proof' ? 'Check proof' : 'Proofs'}</Link>
  ) : null;

export const DATE = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
