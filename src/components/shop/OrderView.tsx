'use client';

import { CheckCircle2, Download } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ReorderButton } from '@/components/account/parts';
import { Button, ButtonLink } from '@/components/ui/Button';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { FLAG_LABELS, STAGE_LABELS, type Flag, type Stage } from '@/lib/jobs';
import type { getOrderByNumber } from '@/server/services/checkout';
import styles from '@/styles/modules/pages/commerce.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

const STEPS: Stage[] = ['order', 'artwork', 'proof', 'production', 'completed'];
type Order = Awaited<ReturnType<typeof getOrderByNumber>>;

/** What the customer sees after paying: the order, its jobs and the invoice. */
export function OrderView({ number }: { number: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiCall<Order>(`/api/v1/orders/${number}`)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiClientError && e.status === 404 ? 'We could not find that order.' : 'We could not load your order.'));
  }, [number]);

  const invoice = async () => {
    setBusy(true);
    try {
      const { url } = await apiCall<{ url: string }>(`/api/v1/orders/${number}/invoice`);
      window.location.assign(url);
    } catch {
      setError('The invoice is not ready yet. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  if (error && !order) return <p className={styles.alert}>{error}</p>;
  if (!order) return <Skeleton shape="list" />;
  return (
    <div className={styles.stack}>
      <p className={styles.ok} role="status">
        <CheckCircle2 size={22} aria-hidden /> Payment received. Thank you!
      </p>
      <p>
        Order <strong>{order.number}</strong> · {formatMoney(order.totalPaise)} · tax {formatMoney(order.taxPaise)} included
      </p>
      <ul className={styles.items} aria-label="Items in this order">
        {order.items.map((i) => (
          <li key={i.jobNumber} className={styles.item}>
            <div className={styles.itemMain}>
              <h2 className={styles.itemTitle}>{i.product}</h2>
              <p className={styles.note}>
                Job {i.jobNumber} · {i.size} · {i.qty} pcs
              </p>
              <p className={styles.note}>
                Status: {i.flag === 'none' ? STAGE_LABELS[i.stage as Stage] : FLAG_LABELS[i.flag as Flag]}
                {i.flag === 'none' && ['proof', 'artwork', 'production', 'completed'].includes(i.stage) && (
                  <>
                    {' · '}
                    <Link href={`/proofs/${i.jobNumber}`}>{i.stage === 'proof' ? 'Check your proof' : 'See proofs'}</Link>
                  </>
                )}
              </p>
              <ol className={styles.progress} aria-label={`Progress of job ${i.jobNumber}`}>
                {STEPS.map((step, n) => (
                  <li
                    key={step}
                    aria-current={step === i.stage ? 'step' : undefined}
                    data-done={n < STEPS.indexOf(i.stage as Stage) || i.stage === 'completed' ? '' : undefined}
                  >
                    {STAGE_LABELS[step]}
                  </li>
                ))}
              </ol>
              {i.options.length > 0 && <p className={styles.note}>{i.options.map((o) => `${o.label}: ${o.answer}`).join(' · ')}</p>}
            </div>
            <div className={styles.itemSide}>
              <p className={styles.price}>{formatMoney(i.totalPaise)}</p>
              <ReorderButton jobNumber={i.jobNumber} />
            </div>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        Delivering to {order.delivery.name}, {order.delivery.address}, {order.delivery.city} {order.delivery.pin}. Delivery is free.
      </p>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {order.invoice?.fileId && (
          <Button kind="secondary" icon={<Download size={16} aria-hidden />} onClick={invoice} busy={busy}>
            Download invoice {order.invoice.number}
          </Button>
        )}
        <ButtonLink href="/account/orders" kind="quiet">
          All orders
        </ButtonLink>
        <ButtonLink href="/" kind="quiet">
          Keep shopping
        </ButtonLink>
      </div>
    </div>
  );
}
