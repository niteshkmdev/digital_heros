'use client';

import { CircleCheck, CircleDashed } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { apiCall } from '@/lib/api-client';
import type { getOverview } from '@/server/services/account';
import styles from '@/styles/modules/pages/account.module.css';
import { JobTable } from './JobTable';
import { DATE } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Overview = Awaited<ReturnType<typeof getOverview>>;

/** The dashboard home: account status, proofs waiting for a decision and the latest jobs. */
export function OverviewView() {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiCall<Overview>('/api/v1/account/overview')
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p className={styles.alert}>We could not load your account.</p>;
  if (!data) return <Skeleton shape="stats" />;
  const { profile, activeProofs, recent } = data;

  return (
    <div className={styles.stack}>
      <p className={styles.lead}>Good to see you, {profile.name.split(' ')[0]}.</p>

      {activeProofs.length > 0 && (
        <section className={styles.panel} aria-labelledby="waiting">
          <h2 id="waiting" className={styles.h2}>
            Proofs waiting for you
          </h2>
          <ul className={styles.plain}>
            {activeProofs.map((p) => (
              <li key={p.jobNumber} className={styles.proofRow}>
                <span>
                  <strong>{p.product}</strong> · job {p.jobNumber}
                  <br />
                  <span className={styles.note}>
                    Version {p.version}, sent {DATE.format(new Date(p.sentAt))}
                  </span>
                </span>
                <ButtonLink href={`/proofs/${p.jobNumber}`} size="sm">
                  Review proof
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.panel} aria-labelledby="status">
        <h2 id="status" className={styles.h2}>
          Account status
        </h2>
        <ul className={styles.plain}>
          <Status ok={profile.emailVerified} label="Email" yes="Verified" no="Not verified yet" />
          <Status ok={profile.hasAddress} label="Delivery address" yes="Saved" no="Not saved" />
          <Status ok={profile.hasGstin} label="GSTIN" yes="Saved" no="Not added" />
          <li className={styles.statusRow}>
            <span>Member since</span>
            <span>{new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(profile.memberSince))}</span>
          </li>
        </ul>
        <Link href="/account/profile">Edit profile</Link>
      </section>

      <section aria-labelledby="recent">
        <h2 id="recent" className={styles.h2}>
          Recent jobs {data.openJobs > 0 && <span className={styles.note}>· {data.openJobs} open</span>}
        </h2>
        {recent.length === 0 ? (
          <div className={styles.empty}>
            <p>No orders yet. Your first order appears here with its status and invoice.</p>
            <ButtonLink href="/">Browse products</ButtonLink>
          </div>
        ) : (
          <>
            <JobTable jobs={recent} />
            <p>
              <Link href="/account/orders">All orders</Link> · <Link href="/account/designs">Saved designs</Link>
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function Status({ ok, label, yes, no }: { ok: boolean; label: string; yes: string; no: string }) {
  return (
    <li className={styles.statusRow}>
      <span>{label}</span>
      <span className={ok ? styles.okText : styles.note}>
        {ok ? <CircleCheck size={15} aria-hidden /> : <CircleDashed size={15} aria-hidden />} {ok ? yes : no}
      </span>
    </li>
  );
}
