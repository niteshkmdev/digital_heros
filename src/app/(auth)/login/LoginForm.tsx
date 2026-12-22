'use client';
import { LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { isAdmin } from '@/lib/access';
import { authClient } from '@/lib/auth-client';
import styles from '@/styles/modules/pages/auth.module.css';
import { authErrorMessage, FormMessage, safeNext } from '../shared';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const note = params.get('reset') ? 'Password changed. Sign in with the new one.' : params.get('next') ? 'Sign in to continue.' : null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { data, error } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      rememberMe: form.get('remember') === 'on',
    });
    if (error) {
      setError(authErrorMessage(error));
      setBusy(false);
      return;
    }
    // staff land in the console, customers in their account, unless a page sent them here
    const role = (data?.user as { role?: string } | undefined)?.role;
    router.replace(safeNext(params.get('next')) ?? (isAdmin(role) ? '/admin' : '/account'));
    router.refresh();
  }

  return (
    <>
      <h1>Sign in</h1>
      {error ? <FormMessage kind="error">{error}</FormMessage> : note && <FormMessage kind="ok">{note}</FormMessage>}
      <form className={styles.stack} onSubmit={submit}>
        <Field label="Email" name="email" type="email" required autoComplete="email" spellCheck={false} />
        <Field label="Password" name="password" type="password" required autoComplete="current-password" />
        <div className={styles.row}>
          <label className={styles.check}>
            <input type="checkbox" name="remember" defaultChecked /> Keep me signed in
          </label>
          <Link href="/forgot-password">Forgot your password?</Link>
        </div>
        <Button type="submit" block icon={<LogIn size={18} aria-hidden />} disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className={styles.links}>
        <span>
          New here? <Link href="/register">Create an account</Link>
        </span>
        <span className={styles.muted}>Staff sign in here too.</span>
      </p>
    </>
  );
}
