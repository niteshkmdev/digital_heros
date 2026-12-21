import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Your account' };

// Placeholder. Section 04 protects this area; section 11 builds the dashboard.
export default function AccountHome() {
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-12">
      <h1 className="m-0 text-3xl">Your account</h1>
      <p className="text-ink-2">Orders, proofs, saved designs and invoices will appear here.</p>
      <Link href="/">Back to the shop</Link>
    </main>
  );
}
