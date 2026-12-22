'use client';
import { UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/pages/auth.module.css';
import { authErrorMessage, FormMessage } from '../shared';

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    // every sign-up is a member (customer); the role cannot be sent from here
    const { error } = await authClient.signUp.email({
      name: String(form.get('name')).trim(),
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
      // where the verification link lands after confirming
      callbackURL: '/account?verified=1',
    });
    if (error) {
      setError(authErrorMessage(error));
      setBusy(false);
      return;
    }
    router.replace('/account');
    router.refresh();
  }

  return (
    <>
      <h1>Create your account</h1>
      <p className={styles.muted}>Keeps your designs, proofs and invoices in one place.</p>
      {error && <FormMessage kind="error">{error}</FormMessage>}
      <form className={styles.stack} onSubmit={submit}>
        <Field label="Full name" name="name" required maxLength={120} autoComplete="name" />
        <Field label="Email" name="email" type="email" required autoComplete="email" spellCheck={false} />
        <Field
          label="Password"
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={128}
          autoComplete="new-password"
          hint="At least 10 characters."
        />
        <Button type="submit" block icon={<UserPlus size={18} aria-hidden />} disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className={styles.links}>
        <span>
          Already registered? <Link href="/login">Sign in</Link>
        </span>
      </p>
    </>
  );
}
