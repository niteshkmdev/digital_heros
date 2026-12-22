'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { apiCall, ApiClientError } from '@/lib/api-client';
import styles from '@/styles/modules/pages/admin.module.css';
import { DATE_TIME } from './parts';

type Mail = { id: string; kind: string; to: string; subject: string; status: string; error: string | null; at: string };
const STATUS: Record<string, string> = { sent: 'Sent', failed: 'Failed', skipped: 'Not sent' };

/** Notification emails about this job and its order, with a resend for the ones that did not go (D94). */
export function JobEmails({ id }: { id: string }) {
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    apiCall<{ emails: Mail[] }>(`/api/v1/admin/jobs/${id}/emails`)
      .then((r) => setMails(r.emails))
      .catch(() => setError('We could not load the emails.'));
  }, [id]);
  useEffect(load, [load]);

  const resend = async (m: Mail) => {
    setBusy(m.id);
    setError(null);
    try {
      await apiCall(`/api/v1/admin/emails/${m.id}/resend`, { method: 'POST', body: {} });
      load();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not resend it.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="emails">
      <h2 id="emails" className={styles.h2}>
        Emails
      </h2>
      {error && <p className={styles.alert}>{error}</p>}
      {mails && mails.length === 0 && <p className={styles.note}>No emails yet.</p>}
      <ul className={styles.log}>
        {mails?.map((m) => (
          <li key={m.id}>
            <strong>{m.subject}</strong>
            <span>
              {' '}
              · <span className={m.status === 'sent' ? styles.okText : styles.alert}>{STATUS[m.status] ?? m.status}</span>
              {m.to && ` · ${m.to}`}
            </span>
            {m.error && <span className={styles.note}>{m.error}</span>}
            <span className={styles.note}>{DATE_TIME.format(new Date(m.at))}</span>
            {m.status !== 'sent' && (
              <Button kind="secondary" size="sm" disabled={busy === m.id} onClick={() => resend(m)}>
                {busy === m.id ? 'Sending…' : 'Send again'}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
