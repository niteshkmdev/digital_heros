'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { apiCall, ApiClientError } from '@/lib/api-client';
import styles from '@/styles/modules/pages/account.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Profile = {
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  delivery: { name: string; phone: string; address: string; city: string; state: string; pin: string } | null;
  gstin: string | null;
};
type Form = Record<'name' | 'phone' | 'gstin' | 'dName' | 'dPhone' | 'address' | 'city' | 'state' | 'pin', string>;

/** Name, phone and the defaults checkout is prefilled from (D76). Email and password stay in sign-in settings. */
export function ProfileForm() {
  const [email, setEmail] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiCall<Profile>('/api/v1/account/profile')
      .then((p) => {
        setEmail(p.email);
        setForm({
          name: p.name,
          phone: p.phone,
          gstin: p.gstin ?? '',
          dName: p.delivery?.name ?? '',
          dPhone: p.delivery?.phone ?? '',
          address: p.delivery?.address ?? '',
          city: p.delivery?.city ?? '',
          state: p.delivery?.state ?? '',
          pin: p.delivery?.pin ?? '',
        });
      })
      .catch(() => setMessage({ ok: false, text: 'We could not load your profile.' }));
  }, []);

  if (!form) return message ? <p className={styles.alert}>{message?.text}</p> : <Skeleton shape="form" />;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f!, [k]: e.target.value }));

  const save = async () => {
    setBusy(true);
    setErrors({});
    setMessage(null);
    const any = [form.dName, form.dPhone, form.address, form.city, form.state, form.pin].some((v) => v.trim());
    try {
      await apiCall('/api/v1/account/profile', {
        method: 'PUT',
        body: {
          name: form.name,
          phone: form.phone,
          gstin: form.gstin,
          delivery: any ? { name: form.dName, phone: form.dPhone, address: form.address, city: form.city, state: form.state, pin: form.pin } : null,
        },
      });
      setMessage({ ok: true, text: 'Saved.' });
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) {
        const found: Partial<Record<keyof Form, string>> = {};
        const map: Record<string, keyof Form> = {
          name: 'name',
          phone: 'phone',
          gstin: 'gstin',
          'delivery.name': 'dName',
          'delivery.phone': 'dPhone',
          'delivery.address': 'address',
          'delivery.city': 'city',
          'delivery.state': 'state',
          'delivery.pin': 'pin',
        };
        for (const [k, msgs] of Object.entries(e.fields)) if (map[k]) found[map[k]] = msgs[0];
        setErrors(found);
      }
      setMessage({
        ok: false,
        text: e instanceof ApiClientError ? (e.fields ? 'Check the details marked below.' : e.message) : 'We could not save your profile.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2 className={styles.h2}>You</h2>
      <Field label="Name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
      <Field label="Email" value={email} disabled readOnly hint="Your sign-in email." />
      <Field label="Mobile number (optional)" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
      <h2 className={styles.h2}>Saved at checkout</h2>
      <p className={styles.note}>Leave the address empty to save nothing. Checkout fills these in for you.</p>
      <Field label="Delivery name" autoComplete="name" value={form.dName} onChange={set('dName')} error={errors.dName} />
      <Field label="Delivery mobile number" type="tel" inputMode="tel" value={form.dPhone} onChange={set('dPhone')} error={errors.dPhone} />
      <Field label="Address" autoComplete="street-address" value={form.address} onChange={set('address')} error={errors.address} />
      <div className={styles.two}>
        <Field label="City" value={form.city} onChange={set('city')} error={errors.city} />
        <Field label="State" value={form.state} onChange={set('state')} error={errors.state} />
      </div>
      <Field label="PIN code" inputMode="numeric" maxLength={6} value={form.pin} onChange={set('pin')} error={errors.pin} />
      <Field label="GSTIN (optional)" value={form.gstin} onChange={set('gstin')} error={errors.gstin} hint="Printed on your invoices." />
      {message && (
        <p className={message.ok ? styles.okText : styles.alert} role={message.ok ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
      <Button busy={busy} type="submit">
        {busy ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
