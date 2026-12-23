'use client';

import { Check, MessageSquareWarning } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { FLAG_LABELS, STAGE_LABELS, type Flag, type Stage } from '@/lib/jobs';
import type { getJobForCustomer } from '@/server/services/jobs';
import styles from '@/styles/modules/pages/proofs.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Job = Awaited<ReturnType<typeof getJobForCustomer>>;

const DECISION_LABEL: Record<string, string> = { approved: 'Approved', changes_requested: 'Changes requested', forced_approval: 'Approved by our team' };

const WHEN = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/** The proof page of one job: the picture to check, every version, and the approve / change buttons. */
export function ProofReview({ jobNumber }: { jobNumber: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      apiCall<Job>(`/api/v1/jobs/${jobNumber}`)
        .then((j) => {
          setJob(j);
          setShown(j.proofs.at(-1)?.version ?? null);
        })
        .catch((e) => setError(e instanceof ApiClientError && e.status === 404 ? 'We could not find that job.' : 'We could not load your proof.')),
    [jobNumber],
  );
  useEffect(() => {
    load();
  }, [load]);

  const decide = async (decision: 'approved' | 'changes_requested') => {
    if (!job) return;
    const latest = job.proofs.at(-1)!;
    if (decision === 'changes_requested' && message.trim().length < 3) {
      setMessageError('Tell us what to change.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await apiCall<Job>(`/api/v1/jobs/${jobNumber}/proofs/${latest.version}/decision`, {
        method: 'POST',
        body: { decision, ...(decision === 'changes_requested' ? { message: message.trim() } : {}) },
      });
      setJob(next);
      setShown(next.proofs.at(-1)?.version ?? null);
      setAsking(false);
      setMessage('');
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'Something went wrong. Please try again.');
      // the proof may have changed under us: show what is true now
      load();
    } finally {
      setBusy(false);
    }
  };

  if (error && !job) return <p className={styles.alert}>{error}</p>;
  if (!job) return <Skeleton shape="detail" />;

  const proof = job.proofs.find((p) => p.version === shown) ?? job.proofs.at(-1);
  const stage = job.stage as Stage;
  const flag = job.flag as Flag;
  const decisions = job.proofs.flatMap((p) => p.decisions.map((d) => ({ ...d, version: p.version })));

  return (
    <>
      <p className={styles.sub}>
        Job {job.jobNumber} · {job.product} · {job.size} · {job.qty} pcs · <span className={styles.stage}>{STAGE_LABELS[stage]}</span>{' '}
        {flag !== 'none' && <span className={`${styles.stage} ${styles.flag}`}>{FLAG_LABELS[flag]}</span>}
      </p>
      <div className={styles.layout}>
        <div className={styles.sheet}>
          {proof?.file ? (
            // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed S3 link; next/image would proxy it
            <img className={styles.image} src={proof.file.url} alt={`Proof version ${proof.version} of job ${job.jobNumber}`} />
          ) : (
            <p className={styles.note}>
              {stage === 'artwork' ? 'We are preparing your proof. We will let you know when it is ready.' : 'There is no proof to show yet.'}
            </p>
          )}
          {proof?.note && <p className={styles.note}>{proof.note}</p>}
          {job.proofs.length > 1 && (
            <ul className={styles.versions} aria-label="Proof versions">
              {job.proofs.map((p) => (
                <li key={p.version}>
                  <button type="button" className={styles.version} aria-pressed={p.version === proof?.version} onClick={() => setShown(p.version)}>
                    Version {p.version}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Your decision</h2>
          {job.canDecide ? (
            <>
              <p className={styles.note}>
                Check spelling, numbers and colours. Once you approve, we print exactly what you see. Colours on screen can look slightly different from print.
              </p>
              {proof && proof.version !== job.proofs.at(-1)?.version && (
                <p className={styles.note}>You are looking at an older version. Your decision is for the latest one.</p>
              )}
              <div className={styles.actions}>
                <Button icon={<Check size={16} aria-hidden />} onClick={() => decide('approved')} busy={busy}>
                  Approve proof
                </Button>
                <Button kind="secondary" icon={<MessageSquareWarning size={16} aria-hidden />} onClick={() => setAsking(true)} disabled={busy}>
                  Request changes
                </Button>
              </div>
            </>
          ) : (
            <p className={styles.note}>{waiting(job)}</p>
          )}
          {error && (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          )}
          {decisions.length > 0 && (
            <>
              <h2 className={styles.panelTitle}>History</h2>
              <ul className={styles.log}>
                {decisions.map((d, i) => (
                  <li key={i}>
                    <strong>
                      {DECISION_LABEL[d.decision] ?? d.decision} · version {d.version}
                    </strong>
                    {d.message && <span>{d.message}</span>}
                    <span className={styles.note}>
                      {d.by ?? 'Our team'} · {WHEN.format(new Date(d.at))}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ButtonLink href={`/orders/${job.orderNumber}`} kind="quiet">
            Back to order {job.orderNumber}
          </ButtonLink>
        </div>
      </div>

      <Dialog
        title="Request changes"
        description="Tell us what to change. We will send a new proof."
        open={asking}
        onOpenChange={(o) => {
          setAsking(o);
          setMessageError(null);
        }}
        actions={
          <>
            <DialogClose asChild>
              <Button kind="quiet">Cancel</Button>
            </DialogClose>
            <Button onClick={() => decide('changes_requested')} busy={busy}>
              Send to our team
            </Button>
          </>
        }
      >
        <label className={styles.label}>
          What should change?
          <textarea
            className={styles.textarea}
            value={message}
            maxLength={2000}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={messageError ? true : undefined}
            aria-describedby={messageError ? 'change-error' : undefined}
          />
        </label>
        {messageError && (
          <p id="change-error" className={styles.alert} role="alert">
            {messageError}
          </p>
        )}
      </Dialog>
    </>
  );
}

/** What to tell the customer when there is nothing for them to decide. */
function waiting(job: Job): string {
  if (job.flag === 'on_hold') return 'This job is on hold. We will be in touch.';
  if (job.flag === 'cancelled') return 'This job was cancelled.';
  switch (job.stage) {
    case 'production':
      return 'You approved this proof. Your job is in production.';
    case 'completed':
      return 'This job is complete.';
    case 'artwork':
      return 'We are working on your artwork. You will get a new proof to check.';
    case 'order':
      return 'We are getting your proof ready.';
    default:
      return 'There is nothing to decide right now.';
  }
}
