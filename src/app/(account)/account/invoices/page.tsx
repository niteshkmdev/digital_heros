import type { Metadata } from 'next';
import { Suspense } from 'react';
import { InvoicesList } from '@/components/account/InvoicesList';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Invoices' };

async function Gate() {
  // pages check for themselves; the layout check is not enough on its own
  await requireUser('/account/invoices');
  return <InvoicesList />;
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Gate />
    </Suspense>
  );
}
