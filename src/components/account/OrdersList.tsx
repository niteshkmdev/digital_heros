'use client';

import { useEffect, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Button } from '@/components/ui/Button';
import { apiCall } from '@/lib/api-client';
import { OPEN_VIEWS, VIEW_LABELS, type OrdersView } from '@/lib/account';
import type { listJobs } from '@/server/services/account';
import styles from '@/styles/modules/pages/account.module.css';
import { JobTable } from './JobTable';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof listJobs>>;

/** Order history: one row per job, with All, Open and Completed filters (D78). */
export function OrdersList() {
  const [view, setView] = useState<OrdersView>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiCall<Data>(`/api/v1/orders?view=${view}&page=${page}`)
      .then((d) => live && (setData(d), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [view, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className={styles.stack}>
      <div className={styles.filters} role="group" aria-label="Show">
        {OPEN_VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            className={styles.filter}
            aria-pressed={view === v}
            onClick={() => {
              setView(v);
              setPage(1);
              setData(null);
            }}
          >
            {VIEW_LABELS[v]}
          </button>
        ))}
      </div>
      {failed && <p className={styles.alert}>We could not load your orders.</p>}
      {!data && !failed && <Skeleton shape="list" />}
      {data && data.jobs.length === 0 && (
        <div className={styles.empty}>
          <p>{view === 'all' ? 'No orders yet. Your first order appears here with its status and invoice.' : 'Nothing here.'}</p>
          {view === 'all' && <ButtonLink href="/">Browse products</ButtonLink>}
        </div>
      )}
      {data && data.jobs.length > 0 && <JobTable jobs={data.jobs} />}
      {data && pages > 1 && (
        <div className={styles.pager}>
          <Button kind="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <span className={styles.note}>
            Page {page} of {pages}
          </span>
          <Button kind="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
