import { Suspense } from 'react';
import { requireUser } from '@/server/auth/session';
import { VerifyEmailBanner } from './VerifyEmailBanner';

/**
 * Account pages need a signed-in user (customer or admin). Checked on the server
 * per request. Section 11 adds the dashboard shell around it.
 */
async function AccountGate({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/account');
  return (
    <>
      {!user.emailVerified && <VerifyEmailBanner email={user.email} />}
      {children}
    </>
  );
}

export default function AccountLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<p className="px-4 py-12 text-center text-ink-2">Loading your account…</p>}>
      <AccountGate>{children}</AccountGate>
    </Suspense>
  );
}
