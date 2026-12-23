'use client';

import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { apiCall } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import type { listInvoices } from '@/server/services/account';
import styles from '@/styles/modules/pages/account.module.css';
import { DATE } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof listInvoices>>;

/** Invoices and receipts. The file is a short-lived signed link, fetched when asked for. */
export function InvoicesList() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    apiCall<Data>('/api/v1/invoices')
      .then(setData)
      .catch(() => setError('We could not load your invoices.'));
  }, []);

  const open = async (orderNumber: string) => {
    setBusy(orderNumber);
    setError(null);
    try {
      const { url } = await apiCall<{ url: string }>(`/api/v1/orders/${orderNumber}/invoice`);
      window.location.assign(url);
    } catch {
      setError('The invoice is not ready yet. Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  if (!data) return error ? <p className={styles.alert}>{error}</p> : <Skeleton shape="list" />;
  if (data.invoices.length === 0)
    return (
      <div className={styles.empty}>
        <p>No invoices yet. One is made for every paid order.</p>
        <ButtonLink href="/">Browse products</ButtonLink>
      </div>
    );
  return (
    <div className={styles.stack}>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      <ul className={styles.rows} aria-label="Invoices">
        {data.invoices.map((i) => (
          <li key={i.number} className={`${styles.row} ${styles.invoiceRow}`}>
            <div className={styles.cellMain}>
              <span className={styles.strong}>{i.number}</span>
              <span className={styles.note}>
                Order {i.orderNumber} · {DATE.format(new Date(i.issuedAt))}
              </span>
            </div>
            <span className={styles.note}>GST included {formatMoney(i.taxPaise)}</span>
            <span className={styles.money}>{formatMoney(i.totalPaise)}</span>
            <Button kind="secondary" size="sm" icon={<Download size={15} aria-hidden />} busy={busy === i.orderNumber} onClick={() => open(i.orderNumber)}>
              Download
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
