'use client';

import Link from 'next/link';
import { formatMoney } from '@/lib/format';
import type { JobLine } from '@/server/services/account';
import styles from '@/styles/modules/pages/account.module.css';
import { DATE, proofLink, ReorderButton, StatusBadge } from './parts';

/** Jobs as a table from 720 px and as cards below it (one set of markup, laid out by CSS). */
export function JobTable({ jobs }: { jobs: JobLine[] }) {
  return (
    <ul className={styles.rows} aria-label="Jobs">
      {jobs.map((j) => (
        <li key={j.jobNumber} className={styles.row}>
          <div className={styles.cellMain}>
            <Link href={`/orders/${j.orderNumber}`} className={styles.strong}>
              {j.jobNumber}
            </Link>
            <span>
              {j.product}, {j.qty} pcs
            </span>
            <span className={styles.note}>
              {j.size} · {DATE.format(new Date(j.placedAt))}
            </span>
          </div>
          <div className={styles.cellStatus}>
            <StatusBadge stage={j.stage} flag={j.flag} />
            <span className={styles.note}>{proofLink(j.jobNumber, j.stage, j.flag)}</span>
          </div>
          <span className={styles.money}>{formatMoney(j.totalPaise)}</span>
          <ReorderButton jobNumber={j.jobNumber} />
        </li>
      ))}
    </ul>
  );
}
