'use client';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/pages/auth.module.css';
import { authErrorMessage, FormMessage } from '../shared';

/** Second step of a reset, and where staff invites land to set their first password. */
export function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Better Auth redirects here with ?token=..., or with ?error=INVALID_TOKEN for a dead link
  const token = params.get('token');
  const linkError = params.get('error');
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!token || linkError) {
    return (
      <>
        <h1>Choose a new password</h1>
        <FormMessage kind="error">This link has expired or was already used. Ask for a new one.</FormMessage>
        <p className={styles.links}>
          <Link href="/forgot-password">Send a new link</Link>
          <Link href="/login">Back to sign in</Link>
        </p>
      </>
    );
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password !== String(form.get('confirm'))) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setBusy(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
    if (error) {
      setError(authErrorMessage(error));
      setBusy(false);
      return;
    }
    // every other session was signed out by the reset; sign in fresh
    router.replace('/login?reset=1');
  }

  return (
    <>
      <h1>Choose a new password</h1>
      {error && <FormMessage kind="error">{error}</FormMessage>}
      <form className={styles.stack} onSubmit={submit}>
        <Field
          label="New password"
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={128}
          autoComplete="new-password"
          hint="At least 10 characters."
        />
        <Field
          label="Type it again"
          name="confirm"
          type="password"
          required
          autoComplete="new-password"
          error={mismatch ? 'The two passwords are different.' : undefined}
        />
        <Button type="submit" block icon={<KeyRound size={18} aria-hidden />} disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
      <p className={styles.links}>
        <Link href="/login">Back to sign in</Link>
      </p>
    </>
  );
}
