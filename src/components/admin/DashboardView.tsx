'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiCall } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { STAGE_LABELS, STAGES, type Stage } from '@/lib/jobs';
import type { getDashboard } from '@/server/services/admin-dashboard';
import styles from '@/styles/modules/pages/admin.module.css';
import { StageBadge } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof getDashboard>>;
type Line = Data['latest'][number];

/** The console home: stage counts and the short lists of work that needs a person. */
export function DashboardView() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiCall<Data>('/api/v1/admin/dashboard')
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p className={styles.alert}>We could not load the dashboard.</p>;
  if (!data) return <Skeleton shape="stats" />;

  return (
    <div className={styles.stack}>
      {data.mismatches.length > 0 && (
        <section className={styles.panel}>
          <h2 className={styles.h2}>Payments that do not match their order</h2>
          <p className={styles.alert}>These orders were not marked paid. Check each payment in Razorpay.</p>
          <ul className={styles.plain}>
            {data.mismatches.map((m) => (
              <li key={m.id} className={styles.lineRow}>
                <span className={styles.grow}>
                  <span className={styles.strong}>{m.orderNumber}</span> {m.customer}
                  <br />
                  <span className={styles.note}>
                    Asked {formatMoney(m.expectedPaise)}, received {m.receivedPaise === null ? 'unknown' : formatMoney(m.receivedPaise)} · {m.reference}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className={styles.tiles} aria-label="Jobs by stage">
        {STAGES.filter((s) => s !== 'quote').map((s) => (
          <li key={s}>
            <Link href={`/admin/jobs?stage=${s}`} className={styles.tile}>
              <span className={styles.tileCount}>{data.byStage[s] ?? 0}</span>
              <span className={styles.note}>{STAGE_LABELS[s as Stage]}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/admin/jobs?flag=on_hold" className={styles.tile}>
            <span className={styles.tileCount}>{data.onHold}</span>
            <span className={styles.note}>On hold</span>
          </Link>
        </li>
      </ul>
      <div className={styles.two}>
        <Panel title="Waiting on staff" empty="Nothing is waiting." lines={data.waiting} />
        <Panel title="Approved, ready to print" empty="No approved job is waiting for files." lines={data.ready} />
      </div>
      <Panel title="Latest jobs" empty="No jobs yet." lines={data.latest} more />
    </div>
  );
}

function Panel({ title, empty, lines, more }: { title: string; empty: string; lines: Line[]; more?: boolean }) {
  return (
    <section className={styles.panel}>
      <h2 className={styles.h2}>{title}</h2>
      {lines.length === 0 ? (
        <p className={styles.note}>{empty}</p>
      ) : (
        <ul className={styles.plain}>
          {lines.map((l) => (
            <li key={l.id} className={styles.lineRow}>
              <span className={styles.grow}>
                <Link href={`/admin/jobs/${l.id}`} className={styles.strong}>
                  {l.jobNumber}
                </Link>{' '}
                {l.product}
                <br />
                <span className={styles.note}>
                  {l.customer} · {l.qty} units
                </span>
              </span>
              <StageBadge stage={l.stage} flag={l.flag} />
            </li>
          ))}
        </ul>
      )}
      {more && <Link href="/admin/jobs">All jobs</Link>}
    </section>
  );
}
