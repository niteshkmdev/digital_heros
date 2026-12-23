'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { apiCall, ApiClientError } from '@/lib/api-client';
import type { TemplateDocument } from '@/lib/design/template';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Row = { id: string; productId: string; product: string; status: 'draft' | 'live' | 'archived'; name: string; widthMm: number; heightMm: number };
const ALL = 'all';
const TONE = { live: styles.good, draft: styles.warn, archived: styles.bad };
const LABEL = { live: 'Live', draft: 'Draft', archived: 'Archived' };

/** Every template in any status, with duplicate (D89). */
export function TemplatesList() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [product, setProduct] = useState(ALL);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    apiCall<{ templates: Row[] }>('/api/v1/admin/templates')
      .then((r) => setRows(r.templates))
      .catch(() => setError('We could not load the templates.'));
  }, []);

  const products = rows ? [...new Map(rows.map((r) => [r.productId, r.product]))] : [];
  const shown = rows?.filter((r) => product === ALL || r.productId === product) ?? [];

  const duplicate = async (r: Row) => {
    setBusy(r.id);
    setError(null);
    try {
      const { document } = await apiCall<{ document: TemplateDocument }>(`/api/v1/admin/templates/${r.id}`);
      const copy = await apiCall<{ id: string }>('/api/v1/admin/templates', {
        body: { productId: r.productId, document: { ...document, slug: `${document.slug}-copy`.slice(0, 60), name: `${document.name} (copy)`.slice(0, 120) } },
      });
      router.push(`/admin/templates/${copy.id}`);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not duplicate it.');
      setBusy(null);
    }
  };

  return (
    <div className={styles.stack}>
      <div className={styles.actions}>
        <ButtonLink href="/admin/templates/new" size="sm" icon={<Plus size={16} aria-hidden />}>
          New template
        </ButtonLink>
      </div>
      <div className={styles.filterGrid}>
        <Select
          label="Product"
          value={product}
          onValueChange={setProduct}
          options={[{ value: ALL, label: 'All products' }, ...products.map(([id, name]) => ({ value: id, label: name }))]}
        />
      </div>
      {error && <p className={styles.alert}>{error}</p>}
      {!rows && !error && <Skeleton shape="table" />}
      {rows && shown.length === 0 && (
        <div className={styles.empty}>
          <p>No templates match.</p>
        </div>
      )}
      <ul className={styles.rows} aria-label="Templates">
        {shown.map((r) => (
          <li key={r.id} className={styles.productRow}>
            <div className={styles.grow}>
              <Link href={`/admin/templates/${r.id}`} className={styles.strong}>
                {r.name}
              </Link>
              <br />
              <span className={styles.note}>{r.product}</span>
            </div>
            <span>
              {r.widthMm} × {r.heightMm} mm
            </span>
            <span className={`${styles.badge} ${TONE[r.status]}`}>{LABEL[r.status]}</span>
            <div className={styles.actions}>
              <ButtonLink href={`/admin/templates/${r.id}`} kind="secondary" size="sm">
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
