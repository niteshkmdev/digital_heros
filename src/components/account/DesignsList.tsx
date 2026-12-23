'use client';

import { ShoppingCart, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import type { listSavedDesigns } from '@/server/services/account';
import styles from '@/styles/modules/pages/account.module.css';
import { DATE } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof listSavedDesigns>>;
type Saved = Data['designs'][number];

/** Saved designs with their configuration in words and today's price; reorder puts one in the cart (D80). */
export function DesignsList() {
  const router = useRouter();
  const [designs, setDesigns] = useState<Saved[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Saved | null>(null);

  useEffect(() => {
    apiCall<Data>('/api/v1/account/designs')
      .then((d) => setDesigns(d.designs))
      .catch(() => setError('We could not load your designs.'));
  }, []);

  const addToCart = async (d: Saved) => {
    setBusy(d.id);
    setError(null);
    try {
      await apiCall('/api/v1/cart/items', { body: { designId: d.id } });
      router.push('/cart');
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not add that design.');
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    const id = removing.id;
    setBusy(id);
    try {
      await apiCall(`/api/v1/designs/${id}`, { method: 'DELETE' });
      setDesigns((all) => all?.filter((d) => d.id !== id) ?? null);
      setRemoving(null);
    } catch {
      setError('We could not delete that design.');
    } finally {
      setBusy(null);
    }
  };

  if (!designs) return error ? <p className={styles.alert}>{error}</p> : <Skeleton shape="grid" />;
  return (
    <div className={styles.stack}>
      <div className={styles.actions}>
        <ButtonLink href="/design/numbers" size="sm">
          New design
        </ButtonLink>
      </div>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      {designs.length === 0 ? (
        <div className={styles.empty}>
          <p>No saved designs yet. Designs you save in the designer appear here.</p>
          <ButtonLink href="/">Browse products</ButtonLink>
        </div>
      ) : (
        <ul className={styles.cards} aria-label="Saved designs">
          {designs.map((d) => (
            <li key={d.id} className={styles.card}>
              <h2 className={styles.h3}>{d.name}</h2>
              <p className={styles.note}>
                {d.product.name} · edited {DATE.format(new Date(d.updatedAt))}
              </p>
              {d.problem ? (
                <p className={styles.alert}>{d.problem}</p>
              ) : (
                <p>
                  {d.size}, {d.qty} pcs{d.options.length > 0 && <>, {d.options.map((o) => o.answer).join(', ')}</>}
                  <br />
                  <span className={styles.note}>
                    {d.suppliedArtwork ? 'Your own artwork file. ' : ''}Price today {formatMoney(d.totalPaise!)}
                  </span>
                </p>
              )}
              <div className={styles.actions}>
                <Button size="sm" icon={<ShoppingCart size={15} aria-hidden />} disabled={Boolean(d.problem) || busy === d.id} onClick={() => addToCart(d)}>
                  Reorder
                </Button>
                {!d.suppliedArtwork && (
                  <Link href={`/design/${d.product.slug}?design=${d.id}`} className={styles.linkBtn}>
                    Open
                  </Link>
                )}
                <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => setRemoving(d)} aria-label={`Delete ${d.name}`}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        title="Delete this design?"
        description={removing ? `“${removing.name}” will be removed. Orders you already placed are not affected.` : undefined}
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        actions={
          <>
            <DialogClose asChild>
              <Button kind="quiet">Keep it</Button>
            </DialogClose>
            <Button kind="danger" onClick={remove} disabled={busy !== null}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}
