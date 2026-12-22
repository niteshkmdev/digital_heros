'use client';
import { Mail } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/pages/auth.module.css';
import { authErrorMessage, FormMessage } from '../shared';

export function ForgotForm() {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState('busy');
    setError(null);
    const { error } = await authClient.requestPasswordReset({ email: String(form.get('email')).trim(), redirectTo: '/reset-password' });
    // the answer is the same whether or not the address has an account, so accounts cannot be discovered
    if (error && error.status === 429) {
      setError(authErrorMessage(error));
      setState('idle');
      return;
    }
    setState('sent');
  }

  return (
    <>
      <h1>Reset your password</h1>
      {state === 'sent' ? (
        <FormMessage kind="ok">If that email has an account, a reset link is on its way. It works for 1 hour.</FormMessage>
      ) : (
        <>
          <p className={styles.muted}>Enter your account email and we will send you a link to choose a new password.</p>
          {error && <FormMessage kind="error">{error}</FormMessage>}
          <form className={styles.stack} onSubmit={submit}>
            <Field label="Email" name="email" type="email" required autoComplete="email" spellCheck={false} />
            <Button type="submit" block icon={<Mail size={18} aria-hidden />} disabled={state === 'busy'}>
              {state === 'busy' ? 'Sending…' : 'Send reset link'}
            </Button>
          </form>
        </>
      )}
      <p className={styles.links}>
        <Link href="/login">Back to sign in</Link>
      </p>
    </>
  );
}
