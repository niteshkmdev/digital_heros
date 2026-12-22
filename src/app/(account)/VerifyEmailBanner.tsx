'use client';
import { MailWarning } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/components/verify-email-banner.module.css';

/** D31: sign-in is not blocked, but this stays until the address is confirmed. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  async function resend() {
    setState('sending');
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: '/account?verified=1' });
    setState(error ? 'failed' : 'sent');
  }

  return (
    <div className={styles.banner} role="status">
      <MailWarning size={18} aria-hidden className={styles.icon} />
      <p className={styles.text}>
        {state === 'sent' ? (
          <>
            New link sent to <strong>{email}</strong>. It works for 1 hour.
          </>
        ) : state === 'failed' ? (
          'We could not send the link just now. Try again in a few minutes.'
        ) : (
          <>
            Confirm your email (<strong>{email}</strong>) so we can send proofs and order updates.
          </>
        )}
      </p>
      {state !== 'sent' && (
        <Button kind="secondary" size="sm" onClick={resend} disabled={state === 'sending'}>
          {state === 'sending' ? 'Sending…' : 'Resend link'}
        </Button>
      )}
    </div>
  );
}
