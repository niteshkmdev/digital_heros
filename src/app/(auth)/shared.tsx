import { CircleAlert, CircleCheck } from 'lucide-react';
import styles from '@/styles/modules/pages/auth.module.css';

/** A message above an auth form. Errors are announced at once; notes politely. */
export function FormMessage({ kind, children }: { kind: 'error' | 'ok'; children: React.ReactNode }) {
  const Icon = kind === 'error' ? CircleAlert : CircleCheck;
  return (
    <p className={`${styles.message} ${styles[kind]}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={16} aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/**
 * Where to go after signing in. Only same-site paths are accepted, so a link like
 * /login?next=https://evil.example cannot send someone off the site.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null;
  return next;
}

/** Better Auth error codes turned into plain words. */
export function authErrorMessage(error: { status?: number; code?: string; message?: string } | null | undefined): string {
  if (!error) return 'Something went wrong. Try again.';
  if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email and password do not match an account.';
    case 'BANNED_USER':
      return 'This account has been disabled. Contact us if you think this is a mistake.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'An account with this email already exists. Sign in, or reset your password.';
    case 'PASSWORD_TOO_SHORT':
      return 'Use at least 10 characters for the password.';
    case 'PASSWORD_TOO_LONG':
      return 'Use at most 128 characters for the password.';
    case 'INVALID_TOKEN':
      return 'This link has expired or was already used. Ask for a new one.';
    case 'INVALID_EMAIL':
      return 'Enter a valid email address.';
    default:
      return error.message || 'Something went wrong. Try again.';
  }
}
