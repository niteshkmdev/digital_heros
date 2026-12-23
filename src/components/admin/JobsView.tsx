'use client';

import { Lock, LockOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { apiCall } from '@/lib/api-client';
import { moveKind, STAGE_LABELS, STAGES, type Stage } from '@/lib/jobs';
import type { listJobs } from '@/server/services/jobs';
import styles from '@/styles/modules/pages/admin.module.css';
import { StageDialog, type JobRef } from './JobDialogs';
import { JobMenu } from './JobMenu';
import { DATE, StageBadge } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof listJobs>>;
type Job = Data['jobs'][number];
const FILTERS = ['q', 'stage', 'flag', 'product', 'customer', 'from', 'to', 'unlocked'] as const;
const BOARD_STAGES = STAGES.filter((s) => s !== 'quote');
const ALL = 'all';

/** Jobs as a table or a board (D82, D83). Filters live in the address, so a view can be shared and survives a reload. */
export function JobsView() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const view = params.get('view') === 'board' ? 'board' : 'table';
  const filters = useMemo(() => Object.fromEntries(FILTERS.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : []))) as Record<string, string>, [params]);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [products, setProducts] = useState<{ slug: string; name: string }[]>([]);
  const [text, setText] = useState({ q: filters.q ?? '', customer: filters.customer ?? '' });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    apiCall<{ products: { slug: string; name: string }[] }>('/api/v1/admin/products')
      .then((r) => setProducts(r.products))
      .catch(() => undefined);
  }, []);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in change)) next.delete('page');
    router.replace(`${path}?${next.toString()}`);
  };
  const pick = (k: string) => (v: string) => go({ [k]: v === ALL ? null : v });
  const query = (extra: Record<string, string>) => new URLSearchParams({ ...filters, ...extra }).toString();

  return (
    <div className={styles.stack}>
      <div className={styles.tabsRow} role="tablist" aria-label="View">
        {(['table', 'board'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={styles.tab} onClick={() => go({ view: v === 'table' ? null : v })}>
            {v === 'table' ? 'Table' : 'Board'}
          </button>
        ))}
      </div>

      <details className={styles.filters} open={Object.keys(filters).length > 0}>
        <summary>Filters{Object.keys(filters).length > 0 ? ` (${Object.keys(filters).length})` : ''}</summary>
        <form
          className={styles.filterGrid}
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: text.q.trim() || null, customer: text.customer.trim() || null });
          }}
        >
          <Field label="Search" placeholder="Job, order, name or email" value={text.q} onChange={(e) => setText({ ...text, q: e.target.value })} />
          <Field label="Customer" placeholder="Name or email" value={text.customer} onChange={(e) => setText({ ...text, customer: e.target.value })} />
          <Select
            label="Stage"
            value={filters.stage ?? ALL}
            onValueChange={pick('stage')}
            options={[{ value: ALL, label: 'All stages' }, ...BOARD_STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }))]}
          />
          <Select
            label="Status"
            value={filters.flag ?? ALL}
            onValueChange={pick('flag')}
            options={[
              { value: ALL, label: 'Any status' },
              { value: 'none', label: 'Active' },
              { value: 'on_hold', label: 'On hold' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
          <Select
            label="Product"
            value={filters.product ?? ALL}
            onValueChange={pick('product')}
            options={[{ value: ALL, label: 'All products' }, ...products.map((p) => ({ value: p.slug, label: p.name }))]}
          />
          <Select
            label="Files"
            value={filters.unlocked ?? ALL}
            onValueChange={pick('unlocked')}
            options={[
              { value: ALL, label: 'Any' },
              { value: 'yes', label: 'Unlocked' },
              { value: 'no', label: 'Locked' },
            ]}
          />
          <Field label="From" type="date" value={filters.from ?? ''} onChange={(e) => go({ from: e.target.value || null })} />
          <Field label="To" type="date" value={filters.to ?? ''} onChange={(e) => go({ to: e.target.value || null })} />
          <div className={styles.filterActions}>
            <Button type="submit" size="sm">
              Apply
            </Button>
            <Button
              kind="quiet"
              size="sm"
              onClick={() => {
                setText({ q: '', customer: '' });
                router.replace(view === 'board' ? `${path}?view=board` : path);
              }}
            >
              Clear
            </Button>
          </div>
        </form>
      </details>

      {view === 'table' ? (
        <Table query={query} page={page} tick={tick} reload={reload} go={go} />
      ) : (
        <Board query={query} tick={tick} reload={reload} stageFilter={filters.stage} />
      )}
    </div>
  );
}

const asRef = (j: Job): JobRef => ({ id: j.id, jobNumber: j.jobNumber, stage: j.stage, flag: j.flag });

function Files({ approved }: { approved: boolean }) {
  return approved ? (
    <span className={`${styles.files} ${styles.filesOpen}`}>
      <LockOpen size={14} aria-hidden /> Unlocked
    </span>
  ) : (
    <span className={styles.files}>
      <Lock size={14} aria-hidden /> Locked
    </span>
  );
}

function Table({
  query,
  page,
  tick,
  reload,
  go,
}: {
  query: (e: Record<string, string>) => string;
  page: number;
  tick: number;
  reload: () => void;
  go: (c: Record<string, string | null>) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const qs = query({ page: String(page) });
  useEffect(() => {
    let live = true;
    apiCall<Data>(`/api/v1/admin/jobs?${qs}`)
      .then((d) => live && (setData(d), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [qs, tick]);

  if (failed) return <p className={styles.alert}>We could not load the jobs.</p>;
  if (!data) return <Skeleton shape="table" />;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <>
      <p className={styles.note} role="status">
        {data.total} {data.total === 1 ? 'job' : 'jobs'}
      </p>
      {data.jobs.length === 0 ? (
        <div className={styles.empty}>
          <p>No jobs match. Clear a filter or change the search.</p>
        </div>
      ) : (
        <ul className={styles.rows} aria-label="Jobs">
          {data.jobs.map((j) => (
            <li key={j.id} className={styles.jobRow}>
              <div className={styles.grow}>
                <Link href={`/admin/jobs/${j.id}`} className={styles.strong}>
                  {j.jobNumber}
                </Link>
                <br />
                <span>
                  {j.product}, {j.qty} units
                </span>
              </div>
              <div className={styles.grow}>
                {j.customer.name}
                <br />
                <span className={styles.note}>
                  {j.customer.email} · {DATE.format(new Date(j.createdAt))}
                </span>
              </div>
              <StageBadge stage={j.stage} flag={j.flag} />
              <Files approved={j.approved} />
              <JobMenu job={asRef(j)} onChanged={reload} />
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className={styles.pager}>
          <Button kind="secondary" size="sm" disabled={page <= 1} onClick={() => go({ page: String(page - 1) })}>
            Newer
          </Button>
          <span className={styles.note}>
            Page {page} of {pages}
          </span>
          <Button kind="secondary" size="sm" disabled={page >= pages} onClick={() => go({ page: String(page + 1) })}>
            Older
          </Button>
        </div>
      )}
    </>
  );
}

const BOARD_LIMIT = 40;

function Board({ query, tick, reload, stageFilter }: { query: (e: Record<string, string>) => string; tick: number; reload: () => void; stageFilter?: string }) {
  const [cols, setCols] = useState<Record<string, Data> | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<Job | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [move, setMove] = useState<{ job: Job; to: Stage } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const shown = stageFilter ? BOARD_STAGES.filter((s) => s === stageFilter) : BOARD_STAGES;
  const base = query({});

  useEffect(() => {
    let live = true;
    Promise.all(
      shown.map(async (s) => {
        const extra = new URLSearchParams(base);
        extra.set('stage', s);
        extra.set('pageSize', String(BOARD_LIMIT));
        return [s, await apiCall<Data>(`/api/v1/admin/jobs?${extra.toString()}`)] as const;
      }),
    )
      .then((all) => live && (setCols(Object.fromEntries(all)), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` follows stageFilter, which is in `base`
  }, [base, tick]);

  const drop = async (to: Stage) => {
    const job = drag;
    setDrag(null);
    setOver(null);
    if (!job || job.stage === to) return;
    if (job.flag !== 'none') {
      setNotice(`${job.jobNumber} is ${job.flag === 'on_hold' ? 'on hold' : 'cancelled'}. Release it before moving it.`);
      return;
    }
    setNotice(null);
    // an ordinary move is made at once; anything else asks for a reason first (D83)
    if (moveKind(job.stage as Stage, to) === 'normal') {
      try {
        await apiCall(`/api/v1/admin/jobs/${job.id}/stage`, { body: { to } });
        reload();
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'The move did not work.');
      }
    } else setMove({ job, to });
  };

  if (failed) return <p className={styles.alert}>We could not load the board.</p>;
  if (!cols) return <Skeleton shape="grid" />;
  return (
    <>
      {notice && (
        <p className={styles.alert} role="alert">
          {notice}
        </p>
      )}
      <div className={styles.board} aria-label="Job board">
        {shown.map((s) => {
          const col = cols[s];
          return (
            <section
              key={s}
              className={`${styles.column} ${over === s ? styles.columnOver : ''}`}
              aria-label={STAGE_LABELS[s]}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                void drop(s);
              }}
            >
              <h2 className={styles.columnHead}>
                {STAGE_LABELS[s]} <span className={styles.note}>{col?.total ?? 0}</span>
              </h2>
              <ul className={styles.cards}>
                {col?.jobs.map((j) => (
                  <li key={j.id} className={styles.jobCard} draggable onDragStart={() => setDrag(j)} onDragEnd={() => (setDrag(null), setOver(null))}>
                    <div className={styles.cardTop}>
                      <Link href={`/admin/jobs/${j.id}`} className={styles.strong}>
                        {j.jobNumber}
                      </Link>
                      <JobMenu job={asRef(j)} onChanged={reload} />
                    </div>
                    <span>{j.product}</span>
                    <span className={styles.note}>
                      {j.customer.name} · {j.qty} units
                    </span>
                    <div className={styles.cardFoot}>
                      {j.flag !== 'none' && <StageBadge stage={j.stage} flag={j.flag} />}
                      <Files approved={j.approved} />
                    </div>
                  </li>
                ))}
              </ul>
              {col && col.total > col.jobs.length && (
                <Link href={`/admin/jobs?${query({ stage: s })}`} className={styles.note}>
                  {col.total - col.jobs.length} more in the table
                </Link>
              )}
            </section>
          );
        })}
      </div>
      <StageDialog
        job={move ? asRef(move.job) : { id: '', jobNumber: '', stage: 'order', flag: 'none' }}
        to={move?.to ?? null}
        onClose={() => setMove(null)}
        onDone={reload}
      />
    </>
  );
}
