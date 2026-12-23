'use client';

import { ShoppingCart, Trash2, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import type { CartView as Cart } from '@/server/services/cart';
import styles from '@/styles/modules/pages/commerce.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

/** The cart: every line is priced again by the server each time it is read, so what shows is what is charged. */
export function CartView() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // quantity boxes keep what is typed until the customer stops
  const [typed, setTyped] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    apiCall<Cart>('/api/v1/cart')
      .then(setCart)
      .catch((e) => setError(e instanceof ApiClientError ? e.message : 'We could not load your cart.'));
  }, []);

  const change = async (id: string, qty: number) => {
    setBusy(true);
    setError(null);
    try {
      setCart(await apiCall<Cart>(`/api/v1/cart/items/${id}`, { method: 'PATCH', body: { qty } }));
      setTyped((t) => Object.fromEntries(Object.entries(t).filter(([key]) => key !== id)));
    } catch (e) {
      setError(e instanceof ApiClientError ? (Object.values(e.fields).flat()[0] ?? e.message) : 'The change did not work.');
    } finally {
      setBusy(false);
    }
  };
  const onQty = (id: string, value: string) => {
    setTyped((t) => ({ ...t, [id]: value }));
    clearTimeout(timers.current[id]);
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1) timers.current[id] = setTimeout(() => void change(id, n), 600);
  };
  const remove = async (id: string) => {
    setBusy(true);
    try {
      setCart(await apiCall<Cart>(`/api/v1/cart/items/${id}`, { method: 'DELETE' }));
    } catch (e) {
      // already gone (checked out or removed in another tab): show the cart as it is now
      if (e instanceof ApiClientError && e.status === 404) setCart(await apiCall<Cart>('/api/v1/cart').catch(() => null));
      else setError('We could not remove that item.');
    } finally {
      setBusy(false);
    }
  };

  if (!cart && !error) return <Skeleton shape="list" />;
  if (!cart) return <p className={styles.alert}>{error}</p>;
  if (cart.items.length === 0)
    return (
      <div className={styles.empty}>
        <ShoppingCart size={40} aria-hidden />
        <p>Your cart is empty.</p>
        <p className={styles.note}>Design a product, save it, then choose Add to cart.</p>
        <ButtonLink href="/">Browse products</ButtonLink>
      </div>
    );

  return (
    <div className={styles.layout}>
      <ul className={styles.items} aria-label="Cart items">
        {cart.items.map((i) => (
          <li key={i.id} className={styles.item}>
            <div className={styles.itemMain}>
              <h2 className={styles.itemTitle}>{i.product.name}</h2>
              <p className={styles.note}>
                {i.designName ? `${i.designName} · ` : ''}
                {i.size}
                {i.suppliedArtwork ? ' · your own artwork' : ''}
                {i.hasList ? ' · with a list of names' : ''}
              </p>
              {i.options.length > 0 && <p className={styles.note}>{i.options.map((o) => `${o.label}: ${o.answer}`).join(' · ')}</p>}
              {i.priceChangedFromPaise !== null && (
                <p className={styles.alert} role="status">
                  <TriangleAlert size={15} aria-hidden /> The price changed from {formatMoney(i.priceChangedFromPaise)} to {formatMoney(i.totalPaise)}.
                </p>
              )}
              {i.problem && (
                <p className={styles.alert} role="alert">
                  <TriangleAlert size={15} aria-hidden /> {i.problem} Remove it or{' '}
                  {i.designId ? <Link href={`/design/${i.product.slug}?design=${i.designId}`}>open the design</Link> : 'choose again'}.
                </p>
              )}
            </div>
            <div className={styles.itemSide}>
              <label className={styles.qty}>
                <span>Quantity</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={typed[i.id] ?? String(i.qty)}
                  disabled={busy}
                  onChange={(e) => onQty(i.id, e.target.value)}
                />
              </label>
              <p className={styles.price}>{formatMoney(i.totalPaise)}</p>
              <p className={styles.note}>
                {formatMoney(i.unitPaise)} each, {i.taxLabel} included
              </p>
              <Button
                kind="quiet"
                size="sm"
                icon={<Trash2 size={15} aria-hidden />}
                disabled={busy}
                onClick={() => remove(i.id)}
                aria-label={`Remove ${i.product.name}`}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <aside className={styles.summary} aria-label="Order total">
        <h2 className={styles.itemTitle}>Order total</h2>
        <dl className={styles.totals}>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMoney(cart.subtotalPaise)}</dd>
          </div>
          <div>
            <dt>Includes tax</dt>
            <dd>{formatMoney(cart.taxPaise)}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>Free</dd>
          </div>
          <div className={styles.grand}>
            <dt>Total</dt>
            <dd>{formatMoney(cart.totalPaise)}</dd>
          </div>
        </dl>
        {error && (
          <p className={styles.alert} role="alert">
            {error}
          </p>
        )}
        <ButtonLink href="/checkout" block aria-disabled={!cart.canCheckout || busy} onClick={(e) => (!cart.canCheckout || busy) && e.preventDefault()}>
          Checkout
        </ButtonLink>
        {!cart.canCheckout && <p className={styles.note}>Fix the items marked above to continue.</p>}
      </aside>
    </div>
  );
}
