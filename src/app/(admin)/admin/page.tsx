import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Admin console' };

// Placeholder. Section 04 limits this area to staff roles; section 12 builds the console.
export default function AdminHome() {
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-12">
      <h1 className="m-0 text-3xl">Admin console</h1>
      <p className="text-ink-2">Jobs, products, templates, users, roles and reports will appear here.</p>
      <Link href="/">Back to the shop</Link>
    </main>
  );
}
