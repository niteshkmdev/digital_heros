'use client';

import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

// Shown when a page fails to render. The digest lets staff find the server log entry.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-xl justify-items-center gap-3 px-4 py-20 text-center">
      <h1 className="m-0 text-2xl">This page did not load</h1>
      <p className="m-0 text-ink-2">
        Something went wrong on our side. Try again; if it keeps happening, contact us{error.digest ? ` and quote reference ${error.digest}` : ''}.
      </p>
      <Button onClick={reset} icon={<RotateCcw size={17} aria-hidden />}>
        Try again
      </Button>
    </main>
  );
}
