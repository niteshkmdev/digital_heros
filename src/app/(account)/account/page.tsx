import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Your account' };

// Placeholder; section 11 builds the dashboard.
export default async function AccountHome() {
  // pages check for themselves (see the admin page); the layout check is not enough on its own
  await requireUser('/account');
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-12">
      <h1 className="m-0 text-3xl">Your account</h1>
      <p className="text-ink-2">Orders, proofs, saved designs and invoices will appear here.</p>
      <Link href="/">Back to the shop</Link>
    </main>
  );
}
