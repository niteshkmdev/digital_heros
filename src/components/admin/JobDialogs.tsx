'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { moveKind, STAGE_LABELS, type Flag, type Stage } from '@/lib/jobs';
import styles from '@/styles/modules/pages/admin.module.css';

export type JobRef = { id: string; jobNumber: string; stage: string; flag: string };

/** Asks for what the server will insist on, then makes the move. A forced move needs a reason (D70, D83). */
export function StageDialog({ job, to, onClose, onDone }: { job: JobRef; to: Stage | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const forced = to ? moveKind(job.stage as Stage, to) === 'force' : false;

  const go = async () => {
    if (!to) return;
    if (forced && reason.trim().length < 3) {
      setError('Give a reason for this move. It is kept in the job history.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiCall(`/api/v1/admin/jobs/${job.id}/stage`, { body: { to, ...(reason.trim() ? { reason: reason.trim() } : {}) } });
      setReason('');
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'The move did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={to ? `Move ${job.jobNumber} to ${STAGE_LABELS[to]}` : 'Move job'}
      description={to ? `From ${STAGE_LABELS[job.stage as Stage]} to ${STAGE_LABELS[to]}.` : undefined}
      open={Boolean(to)}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          setReason('');
          onClose();
        }
      }}
      actions={
        <>
          <DialogClose asChild>
            <Button kind="quiet">Cancel</Button>
          </DialogClose>
          <Button onClick={go} disabled={busy}>
            {busy ? 'Moving…' : 'Move job'}
          </Button>
        </>
      }
    >
      {forced && (
        <label className={styles.label}>
          Reason (required)
          <textarea className={styles.textarea} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
          <span className={styles.note}>This skips the normal order of steps. Moving into Production or Completed records an approval made by staff.</span>
        </label>
      )}
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

const FLAG_COPY: Record<Flag, { title: string; verb: string; needsReason: boolean }> = {
  on_hold: { title: 'Put on hold', verb: 'Put on hold', needsReason: true },
  cancelled: { title: 'Cancel job', verb: 'Cancel job', needsReason: true },
  none: { title: 'Release job', verb: 'Release', needsReason: false },
};

/** Hold, cancel and release (D71). A reason is needed except when releasing a hold. */
export function FlagDialog({ job, flag, onClose, onDone }: { job: JobRef; flag: Flag | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const copy = flag ? FLAG_COPY[flag] : null;
  // reopening a cancelled job also needs a reason
  const needsReason = copy ? copy.needsReason || job.flag === 'cancelled' : false;

  const go = async () => {
    if (!flag) return;
    if (needsReason && reason.trim().length < 3) {
      setError('Give a reason. It is kept in the job history.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiCall(`/api/v1/admin/jobs/${job.id}/flag`, { body: { flag, ...(reason.trim() ? { reason: reason.trim() } : {}) } });
      setReason('');
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={copy ? `${copy.title}: ${job.jobNumber}` : 'Job status'}
      open={Boolean(flag)}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          setReason('');
          onClose();
        }
      }}
      actions={
        <>
          <DialogClose asChild>
            <Button kind="quiet">Keep as is</Button>
          </DialogClose>
          <Button kind={flag === 'cancelled' ? 'danger' : 'primary'} onClick={go} disabled={busy}>
            {copy?.verb}
          </Button>
        </>
      }
    >
      {needsReason && (
        <label className={styles.label}>
          Reason (required)
          <textarea className={styles.textarea} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {needsReason && flag !== 'none' && <p className={styles.note}>The customer is emailed and sees this reason.</p>}
      {flag === 'cancelled' && <p className={styles.note}>Cancelling does not refund the customer. Refunds are made in the payment gateway.</p>}
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
