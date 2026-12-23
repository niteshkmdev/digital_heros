'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { apiCall, ApiClientError } from '@/lib/api-client';
import type { ProductDocument } from '@/lib/catalogue/document';
import { formatMoney } from '@/lib/format';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Row = {
  id: string;
  slug: string;
  name: string;
  status: 'draft' | 'live' | 'archived';
  version: number;
  division: { id: string; name: string };
  fromUnitPaise: number;
};
const ALL = 'all';
const TONE = { live: styles.good, draft: styles.warn, archived: styles.bad };
const LABEL = { live: 'Live', draft: 'Draft', archived: 'Archived' };

/** Every product in any status, with duplicate (D88). */
export function ProductsList() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [division, setDivision] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    apiCall<{ products: Row[] }>('/api/v1/admin/products')
      .then((r) => setRows(r.products))
      .catch(() => setError('We could not load the products.'));
  }, []);

  const divisions = rows ? [...new Map(rows.map((r) => [r.division.id, r.division.name]))] : [];
  const shown = rows?.filter((r) => (division === ALL || r.division.id === division) && (status === ALL || r.status === status)) ?? [];

  const duplicate = async (r: Row) => {
    setBusy(r.id);
    setError(null);
    try {
      const { document } = await apiCall<{ document: ProductDocument }>(`/api/v1/admin/products/${r.id}`);
      const copy = await apiCall<{ id: string }>('/api/v1/admin/products', {
        body: { ...document, slug: `${document.slug}-copy`.slice(0, 60), name: `${document.name} (copy)`.slice(0, 120) },
      });
      router.push(`/admin/products/${copy.id}`);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not duplicate it.');
      setBusy(null);
    }
  };

  return (
    <div className={styles.stack}>
      <div className={styles.actions}>
        <ButtonLink href="/admin/products/new" size="sm" icon={<Plus size={16} aria-hidden />}>
          New product
        </ButtonLink>
      </div>
      <div className={styles.filterGrid}>
        <Select
          label="Division"
          value={division}
          onValueChange={setDivision}
          options={[{ value: ALL, label: 'All divisions' }, ...divisions.map(([id, name]) => ({ value: id, label: name }))]}
        />
        <Select
          label="Status"
          value={status}
          onValueChange={setStatus}
          options={[
            { value: ALL, label: 'Any status' },
            { value: 'live', label: 'Live' },
            { value: 'draft', label: 'Draft' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
      </div>
      {error && <p className={styles.alert}>{error}</p>}
      {!rows && !error && <Skeleton shape="table" />}
      {rows && shown.length === 0 && (
        <div className={styles.empty}>
          <p>No products match.</p>
        </div>
      )}
      <ul className={styles.rows} aria-label="Products">
        {shown.map((r) => (
          <li key={r.id} className={styles.productRow}>
            <div className={styles.grow}>
              <Link href={`/admin/products/${r.id}`} className={styles.strong}>
                {r.name}
              </Link>
              <br />
              <span className={styles.note}>
                {r.division.name} · version {r.version}
              </span>
            </div>
            <span>From {formatMoney(r.fromUnitPaise)}</span>
            <span className={`${styles.badge} ${TONE[r.status]}`}>{LABEL[r.status]}</span>
            <div className={styles.actions}>
              <ButtonLink href={`/admin/products/${r.id}`} kind="secondary" size="sm">
                Edit
              </ButtonLink>
              <Button kind="quiet" size="sm" busy={busy === r.id} onClick={() => duplicate(r)}>
                Duplicate
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
