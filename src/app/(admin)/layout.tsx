import { Suspense } from 'react';
import { requireAdmin } from '@/server/auth/session';

/**
 * Every console page is for admins only. The check runs on the server for each
 * request; the proxy redirect in front of it is only a shortcut.
 * Section 12 replaces the plain wrapper with the console shell.
 */
async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}

export default function AdminLayout({ children }: LayoutProps<'/'>) {
  return (
    // the session is read per request, so it streams in behind a boundary (Cache Components)
    <Suspense fallback={<p className="px-4 py-12 text-center text-ink-2">Checking your access…</p>}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
