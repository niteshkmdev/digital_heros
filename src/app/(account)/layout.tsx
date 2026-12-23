import type { Metadata } from 'next';
import { PRIVATE } from '@/lib/seo/meta';
import { Suspense } from 'react';
import { SiteShell } from '@/components/site/SiteShell';
import { AccountNav } from '@/components/account/AccountNav';
import { requireUser } from '@/server/auth/session';
import styles from '@/styles/modules/pages/account.module.css';
import { VerifyEmailBanner } from './VerifyEmailBanner';
import { PageSkeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { robots: PRIVATE };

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
      <Suspense fallback={<PageSkeleton shape="list" label="Loading your account" />}>
        <AccountGate>{children}</AccountGate>
      </Suspense>
    </SiteShell>
  );
}
