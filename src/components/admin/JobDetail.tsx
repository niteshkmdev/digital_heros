'use client';

import { Download, FileDown, Lock, Play, RefreshCw, Upload } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { STAGE_LABELS, type Stage } from '@/lib/jobs';
import { UploadError, uploadFile } from '@/lib/upload';
import type { getJobForStaff } from '@/server/services/jobs';
import type { getRun } from '@/server/services/outputs';
import styles from '@/styles/modules/pages/admin.module.css';
import { JobEmails } from './JobEmails';
import { JobMenu } from './JobMenu';
import { DATE_TIME, StageBadge } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Job = Awaited<ReturnType<typeof getJobForStaff>>;
type Run = Awaited<ReturnType<typeof getRun>>;

const DECISION: Record<string, string> = { approved: 'Approved', changes_requested: 'Changes requested', forced_approval: 'Approved by staff' };
const STATUS: Record<string, string> = {
  pending: 'Waiting for the customer',
  approved: 'Approved',
  changes_requested: 'Changes requested',
  superseded: 'Replaced by a newer version',
};

/** One job: proofs, production files (locked until approval), the list rows, history and controls (D84). */
export function JobDetail({ id }: { id: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<number | null>(null);

  const load = useCallback(
    () =>
      apiCall<Job>(`/api/v1/admin/jobs/${id}`)
        .then((j) => {
          setJob(j);
          setShown((v) => v ?? j.proofs.at(-1)?.version ?? null);
        })
        .catch((e) => setError(e instanceof ApiClientError && e.status === 404 ? 'We could not find that job.' : 'We could not load this job.')),
    [id],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p className={styles.alert}>{error}</p>;
  if (!job) return <Skeleton shape="detail" />;
  const proof = job.proofs.find((p) => p.version === shown) ?? job.proofs.at(-1);
  const ref = { id: job.id, jobNumber: job.jobNumber, stage: job.stage, flag: job.flag };

  return (
    <div className={styles.stack}>
      <div className={styles.head}>
        <div>
          <p className={styles.note}>
            <Link href="/admin/jobs">Jobs</Link> / {job.jobNumber}
          </p>
          <h1 className={styles.title}>Job {job.jobNumber}</h1>
          <p className={styles.sub}>
            {job.product} · {job.size} · {job.qty} units · order {job.orderNumber}, {DATE_TIME.format(new Date(job.placedAt))}
          </p>
        </div>
        <div className={styles.headActions}>
          <StageBadge stage={job.stage} flag={job.flag} />
          <JobMenu job={ref} onChanged={load} />
        </div>
      </div>

      <div className={styles.jobLayout}>
        <div className={styles.stack}>
          <section className={styles.panel} aria-labelledby="proofs">
            <h2 id="proofs" className={styles.h2}>
              Artwork and proofs
            </h2>
            {job.suppliedArtwork && <SuppliedArtwork id={job.id} />}
            {proof?.file ? (
              // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed S3 link
              <img className={styles.proofImage} src={proof.file.url} alt={`Proof version ${proof.version}`} />
            ) : (
              <p className={styles.note}>{job.suppliedArtwork ? 'No proof yet. Upload one for the customer to approve.' : 'No proof yet.'}</p>
            )}
            {proof && (
              <p className={styles.note}>
                Version {proof.version} · {STATUS[proof.status] ?? proof.status}
                {proof.note ? ` · ${proof.note}` : ''}
              </p>
            )}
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
            <ProofTools job={job} onDone={() => load().then(() => setShown(null))} />
          </section>

          <ProductionFiles job={job} />

          {job.list && (
            <section className={styles.panel} aria-labelledby="rows">
              <h2 id="rows" className={styles.h2}>
                Variable data
              </h2>
              <p className={styles.note}>
                {job.list.total} rows in the list. The first {job.list.rows.length} are shown.
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      {job.list.columns.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {job.list.rows.map((r, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        {job.list!.columns.map((c) => (
                          <td key={c}>{r[c]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <div className={styles.stack}>
          <section className={styles.panel} aria-labelledby="details">
            <h2 id="details" className={styles.h2}>
              Details
            </h2>
            <dl className={styles.facts}>
              <dt>Customer</dt>
              <dd>
                {job.customer.name}
                <br />
                <span className={styles.note}>{job.customer.email}</span>
              </dd>
              <dt>Size</dt>
              <dd>{job.size}</dd>
              <dt>Quantity</dt>
              <dd>{job.qty}</dd>
              {job.options.map((o) => (
                <FactRow key={o.label} label={o.label} value={o.answer} />
              ))}
              <dt>Artwork</dt>
              <dd>{job.suppliedArtwork ? 'Supplied by the customer' : job.onlineDesign ? 'Designed online' : 'None'}</dd>
              <dt>Deliver to</dt>
              <dd>{formatDelivery(job.delivery)}</dd>
            </dl>
          </section>
          <section className={styles.panel} aria-labelledby="history">
            <h2 id="history" className={styles.h2}>
              History
            </h2>
            <ul className={styles.log}>
              {[...job.events].reverse().map((e, i) => (
                <li key={i}>
                  <strong>
                    {e.flag && e.flag !== 'none'
                      ? e.flag === 'on_hold'
                        ? 'Put on hold'
                        : 'Cancelled'
                      : e.flag === 'none'
                        ? 'Released'
                        : `${e.from ? STAGE_LABELS[e.from as Stage] + ' → ' : ''}${STAGE_LABELS[e.to as Stage]}`}
                  </strong>
                  {e.forced && <span className={styles.forced}> forced</span>}
                  {e.reason && <span> · {e.reason}</span>}
                  <span className={styles.note}>
                    {e.by ?? 'System'} · {DATE_TIME.format(new Date(e.at))}
                  </span>
                </li>
              ))}
            </ul>
            {job.proofs.some((p) => p.decisions.length > 0) && (
              <>
                <h3 className={styles.h3}>Proof decisions</h3>
                <ul className={styles.log}>
                  {job.proofs.flatMap((p) =>
                    p.decisions.map((d, i) => (
                      <li key={`${p.version}-${i}`}>
                        <strong>
                          {DECISION[d.decision] ?? d.decision} · version {p.version}
                        </strong>
                        {d.message && <span> · {d.message}</span>}
                        <span className={styles.note}>
                          {d.by ?? 'Staff'} · {DATE_TIME.format(new Date(d.at))}
                        </span>
                      </li>
                    )),
                  )}
                </ul>
              </>
            )}
          </section>
          <JobEmails id={job.id} />
        </div>
      </div>
    </div>
  );
}

const FactRow = ({ label, value }: { label: string; value: string }) => (
  <>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </>
);

function formatDelivery(d: unknown) {
  const x = d as { name?: string; phone?: string; address?: string; city?: string; state?: string; pin?: string } | null;
  return x ? `${x.name}, ${x.address}, ${x.city}, ${x.state} ${x.pin}. Phone ${x.phone}` : '';
}

function SuppliedArtwork({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    try {
      const { url } = await apiCall<{ url: string }>(`/api/v1/admin/jobs/${id}/artwork`);
      window.location.assign(url);
    } catch {
      setError('We could not get the file.');
    }
  };
  return (
    <div className={styles.actions}>
      <Button kind="secondary" size="sm" icon={<FileDown size={15} aria-hidden />} onClick={open}>
        Download the customer&apos;s file
      </Button>
      {error && <span className={styles.alert}>{error}</span>}
    </div>
  );
}

/** Upload a proof file (the presigned flow), then register it as the next version; or remake the automatic one. */
function ProofTools({ job, onDone }: { job: Job; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = job.flag === 'cancelled';

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNote('');
      onDone();
    } catch (e) {
      setError(e instanceof UploadError || e instanceof ApiClientError ? e.message : 'That did not work.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const upload = (file: File) =>
    run(async () => {
      const saved = await uploadFile(file, 'proof');
      await apiCall(`/api/v1/admin/jobs/${job.id}/proofs`, { body: { fileId: saved.id, ...(note.trim() ? { note: note.trim() } : {}) } });
    });

  if (closed) return null;
  return (
    <div className={styles.proofTools}>
      <label className={styles.label}>
        Note for the customer (optional)
        <input className={styles.input} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className={styles.actions}>
        <input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button busy={busy} size="sm" icon={<Upload size={15} aria-hidden />} onClick={() => input.current?.click()}>
          {busy ? 'Working…' : 'Upload a new proof'}
        </Button>
        {job.onlineDesign && (
          <Button
            kind="secondary"
            size="sm"
            icon={<RefreshCw size={15} aria-hidden />}
            disabled={busy}
            onClick={() => run(() => apiCall(`/api/v1/admin/jobs/${job.id}/proofs/auto`, { method: 'POST' }))}
          >
            Remake the automatic proof
          </Button>
        )}
      </div>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Production files: locked until the customer approves (PRD 11.2); then start a run and download (D84). */
function ProductionFiles({ job }: { job: Job }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all(job.runIds.map((rid) => apiCall<Run>(`/api/v1/admin/outputs/${rid}`).catch(() => null))).then(
      (all) => live && setRuns(all.filter((r): r is Run => r !== null)),
    );
    return () => {
      live = false;
    };
  }, [job.runIds]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      let run = await apiCall<Run>('/api/v1/admin/outputs', { body: { itemId: job.id } });
      // a list is worked off in small chunks until nothing is waiting
      while (run.counts.pending > 0) run = await apiCall<Run>(`/api/v1/admin/outputs/${run.id}/process`, { method: 'POST' });
      const made = run;
      setRuns((all) => [made, ...all.filter((r) => r.id !== made.id)]);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'The files could not be made.');
    } finally {
      setBusy(false);
    }
  };

  const link = async (runId: string, item: string, kind: 'pdf' | 'png') => {
    try {
      const { url } = await apiCall<{ url: string }>(`/api/v1/admin/outputs/${runId}/download?item=${item}&kind=${kind}`);
      window.location.assign(url);
    } catch {
      setError('We could not get that file.');
    }
  };

  const canMake = job.approved && job.onlineDesign && job.flag === 'none';
  return (
    <section className={styles.panel} aria-labelledby="files">
      <h2 id="files" className={styles.h2}>
        Production files
      </h2>
      {!job.approved ? (
        <p className={styles.locked}>
          <Lock size={16} aria-hidden /> Locked until the customer approves a proof.
        </p>
      ) : job.suppliedArtwork ? (
        <p className={styles.note}>This job prints the customer&apos;s own file. Download it above.</p>
      ) : (
        <p className={styles.okText}>Unlocked. The proof is approved.</p>
      )}
      {canMake && (
        <div className={styles.actions}>
          <Button busy={busy} size="sm" icon={<Play size={15} aria-hidden />} onClick={start}>
            {busy ? 'Making files…' : runs.length > 0 ? 'Make the files again' : 'Make print files'}
          </Button>
        </div>
      )}
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      {runs.map((r) => (
        <div key={r.id} className={styles.run}>
          <p className={styles.strong}>{r.name}</p>
          <p className={styles.note}>
            {r.counts.ok + r.counts.attention} of {r.counts.total} files made{r.counts.attention > 0 ? `, ${r.counts.attention} need a look` : ''}
            {r.counts.failed > 0 ? `, ${r.counts.failed} failed` : ''} · {r.formats.join(' and ').toUpperCase()}
          </p>
          <div className={styles.actions}>
            {r.counts.total === 1 ? (
              <>
                {r.items[0]?.hasPdf && (
                  <Button kind="secondary" size="sm" icon={<Download size={15} aria-hidden />} onClick={() => link(r.id, r.items[0].id, 'pdf')}>
                    PDF
                  </Button>
                )}
                {r.items[0]?.hasPng && (
                  <Button kind="secondary" size="sm" icon={<Download size={15} aria-hidden />} onClick={() => link(r.id, r.items[0].id, 'png')}>
                    PNG
                  </Button>
                )}
              </>
            ) : (
              Array.from({ length: Math.max(1, r.zipParts) }, (_, i) => (
                <a key={i} className={styles.linkButton} href={`/api/v1/admin/outputs/${r.id}/download?part=${i + 1}`}>
                  <Download size={15} aria-hidden /> {r.zipParts > 1 ? `ZIP part ${i + 1} of ${r.zipParts}` : 'Download all as ZIP'}
                </a>
              ))
            )}
          </div>
          {r.items.filter((i) => i.status === 'attention' || i.status === 'failed').length > 0 && (
            <ul className={styles.plain}>
              {r.items
                .filter((i) => i.status === 'attention' || i.status === 'failed')
                .slice(0, 10)
                .map((i) => (
                  <li key={i.id} className={styles.note}>
                    Row {(i.row ?? 0) + 1}: {i.issue}
                  </li>
                ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
