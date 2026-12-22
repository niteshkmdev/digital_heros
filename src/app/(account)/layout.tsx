import { Suspense } from 'react';
import { SiteShell } from '@/components/site/SiteShell';
import { AccountNav } from '@/components/account/AccountNav';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/account.module.css';
import { VerifyEmailBanner } from './VerifyEmailBanner';

/**
 * Account pages need a signed-in user (customer or admin). Checked on the server
 * per request; every page checks again for itself. The tabs are the customer dashboard (D77).
 */
async function AccountGate({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/account');
  return (
    <>
      {!user.emailVerified && <VerifyEmailBanner email={user.email} />}
      <main className={styles.page}>
        <h1 className={styles.title}>Your account</h1>
        <AccountNav />
        {children}
      </main>
    </>
  );
}

export default function AccountLayout({ children }: LayoutProps<'/'>) {
  return (
    <SiteShell>
      <Suspense fallback={<p className="px-4 py-12 text-center text-ink-2">Loading your account…</p>}>
        <AccountGate>{children}</AccountGate>
      </Suspense>
    </SiteShell>
  );
}
