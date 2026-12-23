'use client';

import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { DeliverySchema, GstinSchema } from '@/lib/checkout';
import { formatMoney } from '@/lib/format';
import type { CartView } from '@/server/services/cart';
import styles from '@/styles/modules/pages/commerce.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Gateway = { mode: 'razorpay' | 'simulated'; keyId: string; orderId: string; amountPaise: number; currency: 'INR' };
type Started = { order: { number: string; totalPaise: number }; gateway: Gateway; prefill: { name: string; email: string; contact: string } };
type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayWindow = Window & { Razorpay?: new (options: Record<string, unknown>) => { open(): void; on(event: string, cb: () => void): void } };

const empty = { name: '', phone: '', address: '', city: '', state: '', pin: '', gstin: '' };
type Form = typeof empty;
type Profile = { name: string; phone: string; delivery: Omit<Form, 'gstin'> | null; gstin: string | null };

function loadCheckoutScript(): Promise<void> {
  if ((window as RazorpayWindow).Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('The payment window could not load. Check your connection and try again.'));
    document.head.appendChild(s);
  });
}

/** Delivery details, then payment. The total sent is only what the customer saw; the server charges its own (D60). */
export function CheckoutForm() {
  const router = useRouter();
  const [cart, setCart] = useState<CartView | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stand, setStand] = useState<Started | null>(null);
  // details saved in the account (D76); the "save" box only shows when nothing is saved yet
  const [canSave, setCanSave] = useState(false);
  const [save, setSave] = useState(true);

  useEffect(() => {
    apiCall<CartView>('/api/v1/cart')
      .then(setCart)
      .catch(() => setMessage('We could not load your cart.'));
    apiCall<Profile>('/api/v1/account/profile')
      .then((p) => {
        if (!p.delivery) {
          setCanSave(true);
          setForm((f) => ({ ...f, name: f.name || p.name, phone: f.phone || p.phone }));
          return;
        }
        // do not overwrite anything the customer has already started typing
        setForm((f) => (f.name || f.address ? f : { ...p.delivery!, gstin: p.gstin ?? '' }));
      })
      .catch(() => undefined);
  }, []);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const finish = async (started: Started, r: RazorpayResponse) => {
    try {
      await apiCall('/api/v1/checkout/verify', {
        body: { razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, signature: r.razorpay_signature },
      });
      router.push(`/orders/${started.order.number}`);
    } catch (e) {
      setBusy(false);
      setMessage(e instanceof ApiClientError ? e.message : 'We could not confirm your payment.');
    }
  };

  const validate = () => {
    const found: Partial<Record<keyof Form, string>> = {};
    const d = DeliverySchema.safeParse({ name: form.name, phone: form.phone, address: form.address, city: form.city, state: form.state, pin: form.pin });
    if (!d.success) for (const issue of d.error.issues) found[issue.path[0] as keyof Form] ??= issue.message;
    if (form.gstin.trim() && !GstinSchema.safeParse(form.gstin).success) found.gstin = 'Enter a valid 15 character GSTIN or leave it empty.';
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const pay = async () => {
    if (!cart || !validate()) return;
    setBusy(true);
    setMessage(null);
    try {
      const started = await apiCall<Started>('/api/v1/checkout', {
        body: {
          delivery: { name: form.name, phone: form.phone, address: form.address, city: form.city, state: form.state, pin: form.pin },
          gstin: form.gstin,
          expectedTotalPaise: cart.totalPaise,
          ...(canSave && save ? { saveAsDefault: true } : {}),
        },
      });
      if (started.gateway.mode === 'simulated') {
        setStand(started);
        return;
      }
      await loadCheckoutScript();
      const Razorpay = (window as RazorpayWindow).Razorpay!;
      const box = new Razorpay({
        key: started.gateway.keyId,
        amount: started.gateway.amountPaise,
        currency: started.gateway.currency,
        order_id: started.gateway.orderId,
        name: 'PressHouse',
        description: `Order ${started.order.number}`,
        prefill: started.prefill,
        handler: (r: RazorpayResponse) => void finish(started, r),
        modal: { ondismiss: () => setBusy(false) },
      });
      box.on('payment.failed', () => {
        setBusy(false);
        setMessage('The payment did not go through. You can try again; nothing was charged to your order.');
      });
      box.open();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiClientError && e.code === 'price_changed') {
        setCart(await apiCall<CartView>('/api/v1/cart'));
        setMessage('The price changed since you last looked. Check the new total below, then pay.');
      } else if (e instanceof ApiClientError && e.status === 422 && e.fields) {
        const found: Partial<Record<keyof Form, string>> = {};
        for (const [key, msgs] of Object.entries(e.fields)) found[key.replace(/^delivery\./, '') as keyof Form] = msgs[0];
        setErrors(found);
        setMessage(Object.keys(found).length ? 'Check the details marked below.' : e.message);
      } else setMessage(e instanceof Error ? e.message : 'We could not start the payment.');
    }
  };

  /** The local stand-in's buttons: same signed return the real checkout makes. */
  const standIn = async (outcome: 'success' | 'failure') => {
    if (!stand) return;
    try {
      const r = await apiCall<{ paymentId: string | null; signature: string | null }>('/api/v1/checkout/simulate', {
        body: { razorpayOrderId: stand.gateway.orderId, outcome },
      });
      setStand(null);
      if (outcome === 'failure' || !r.paymentId || !r.signature) {
        setBusy(false);
        setMessage('The test payment failed. You can try again.');
        return;
      }
      await finish(stand, { razorpay_order_id: stand.gateway.orderId, razorpay_payment_id: r.paymentId, razorpay_signature: r.signature });
    } catch (e) {
      setStand(null);
      setBusy(false);
      setMessage(e instanceof ApiClientError ? e.message : 'The test payment did not work.');
    }
  };

  if (!cart) return message ? <p className={styles.note}>{message}</p> : <Skeleton shape="form" />;
  if (cart.items.length === 0)
    return (
      <div className={styles.empty}>
        <p>Your cart is empty.</p>
        <ButtonLink href="/cart">Back to cart</ButtonLink>
      </div>
    );

  return (
    <div className={styles.layout}>
      <form
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void pay();
        }}
      >
        <h2 className={styles.itemTitle}>Delivery details</h2>
        <Field label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
        <Field
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={set('phone')}
          error={errors.phone}
          hint="10 digits, we call only about your order."
        />
        <Field label="Address" autoComplete="street-address" value={form.address} onChange={set('address')} error={errors.address} />
        <div className={styles.two}>
          <Field label="City" autoComplete="address-level2" value={form.city} onChange={set('city')} error={errors.city} />
          <Field label="State" autoComplete="address-level1" value={form.state} onChange={set('state')} error={errors.state} />
        </div>
        <Field label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={form.pin} onChange={set('pin')} error={errors.pin} />
        <Field label="GSTIN (optional)" value={form.gstin} onChange={set('gstin')} error={errors.gstin} hint="Add it if you want it on the invoice." />
        {canSave && (
          <label className={styles.check}>
            <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
            Save these details for next time
          </label>
        )}
        {message && (
          <p className={styles.alert} role="alert">
            {message}
          </p>
        )}
        <Button busy={busy} type="submit" block icon={<Lock size={16} aria-hidden />}>
          {busy ? 'Opening payment…' : `Pay ${formatMoney(cart.totalPaise)}`}
        </Button>
      </form>

      <aside className={styles.summary} aria-label="Your order">
        <h2 className={styles.itemTitle}>Your order</h2>
        <ul className={styles.mini}>
          {cart.items.map((i) => (
            <li key={i.id}>
              <span>
                {i.product.name} × {i.qty}
              </span>
              <span>{formatMoney(i.totalPaise)}</span>
            </li>
          ))}
        </ul>
        <dl className={styles.totals}>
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
      </aside>

      <Dialog
        open={stand !== null}
        onOpenChange={(open) => !open && void standIn('failure')}
        title="Test payment"
        description="Real keys are not set up, so this stand-in plays the payment window. It only exists on a development machine."
        actions={
          <>
            <Button kind="quiet" onClick={() => void standIn('failure')}>
              Fail the payment
            </Button>
            <Button onClick={() => void standIn('success')}>Pay {stand ? formatMoney(stand.gateway.amountPaise) : ''}</Button>
          </>
        }
      />
    </div>
  );
}
