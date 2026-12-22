import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Admin console' };

// Placeholder; section 12 builds the console.
export default async function AdminHome() {
  // Every console page checks for itself: Next renders a page in parallel with its layout,
  // so the layout's check alone would still send this page's content to the browser.
  await requireAdmin();
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-12">
      <h1 className="m-0 text-3xl">Admin console</h1>
      <p className="text-ink-2">Jobs, products, templates, users and reports will appear here.</p>
      <Link href="/">Back to the shop</Link>
    </main>
  );
}
