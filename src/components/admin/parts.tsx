import { FLAG_LABELS, STAGE_LABELS, type Flag, type Stage } from '@/lib/jobs';
import styles from '@/styles/modules/pages/admin.module.css';

/** A job's stage in words; a hold or cancellation shows instead of the stage. */
export function StageBadge({ stage, flag }: { stage: string; flag: string }) {
  const label = flag !== 'none' ? FLAG_LABELS[flag as Flag] : STAGE_LABELS[stage as Stage];
  const tone =
    flag === 'cancelled' ? styles.bad : flag === 'on_hold' ? styles.warn : stage === 'completed' ? styles.good : stage === 'proof' ? styles.attention : '';
  return <span className={`${styles.badge} ${tone}`}>{label}</span>;
}

export const DATE = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
export const DATE_TIME = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
