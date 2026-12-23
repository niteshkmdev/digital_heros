'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/pages/admin.module.css';
import { Skeleton } from '@/components/ui/Skeleton';

type Msg = { ok: boolean; text: string } | null;

/** The signed-in staff member's own details and password (D90). */
export function StaffProfile() {
  const [form, setForm] = useState<{ name: string; phone: string; email: string; role: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwMsg, setPwMsg] = useState<Msg>(null);

  useEffect(() => {
    apiCall<{ name: string; phone: string; email: string; role: string }>('/api/v1/admin/profile').then(setForm);
  }, []);
  if (!form) return <Skeleton shape="form" />;

  const save = async () => {
    setFields({});
    setMsg(null);
    try {
      await apiCall('/api/v1/admin/profile', { method: 'PUT', body: { name: form.name, phone: form.phone } });
      setMsg({ ok: true, text: 'Saved.' });
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) setFields(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v[0]])));
      setMsg({ ok: false, text: e instanceof ApiClientError ? e.message : 'We could not save.' });
    }
  };

  const changePassword = async () => {
    setPwMsg(null);
    if (pw.next.length < 8) return setPwMsg({ ok: false, text: 'Use at least 8 characters for the new password.' });
    const res = await authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true });
    if (res.error) return setPwMsg({ ok: false, text: res.error.message ?? 'We could not change the password.' });
    setPw({ current: '', next: '' });
    setPwMsg({ ok: true, text: 'Password changed. Other devices were signed out.' });
  };

  return (
    <div className={styles.stack}>
      <form
        className={styles.formCard}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 className={styles.h2}>Your details</h2>
        <Field label="Full name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name} />
        <Field label="Contact number" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={fields.phone} />
        <Field label="Email" value={form.email} disabled readOnly hint="Your sign-in email cannot be changed here." />
        <Field label="Role" value={form.role === 'admin' ? 'Admin' : form.role} disabled readOnly />
        {msg && (
          <p className={msg.ok ? styles.okText : styles.alert} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
        <div>
          <Button type="submit">Save details</Button>
        </div>
      </form>
      <form
        className={styles.formCard}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void changePassword();
        }}
      >
        <h2 className={styles.h2}>Password</h2>
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={pw.current}
          onChange={(e) => setPw({ ...pw, current: e.target.value })}
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          value={pw.next}
          onChange={(e) => setPw({ ...pw, next: e.target.value })}
          hint="At least 8 characters."
        />
        {pwMsg && (
          <p className={pwMsg.ok ? styles.okText : styles.alert} role={pwMsg.ok ? 'status' : 'alert'}>
            {pwMsg.text}
          </p>
        )}
        <div>
          <Button type="submit">Change password</Button>
        </div>
      </form>
    </div>
  );
}
