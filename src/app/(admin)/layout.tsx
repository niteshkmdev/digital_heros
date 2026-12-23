import type { Metadata } from 'next';
import { PRIVATE } from '@/lib/seo/meta';
import { Suspense } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { requireAdmin } from '@/server/auth/session';
import { ConsoleSkeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = { robots: PRIVATE };

/**
 * Every console page is for admins only. The check runs on the server for each
 * request; the proxy redirect in front of it is only a shortcut.
 */
async function AdminGate({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return <AdminShell user={{ name: user.name, role: user.role ?? '' }}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: LayoutProps<'/'>) {
  return (
    // the session is read per request, so it streams in behind a boundary (Cache Components)
    <Suspense fallback={<ConsoleSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
