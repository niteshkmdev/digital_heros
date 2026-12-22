import { Scissors } from 'lucide-react';
import { SiteShell } from '@/components/site/SiteShell';
import { ButtonLink } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <SiteShell>
      <main className="mx-auto grid max-w-xl justify-items-center gap-3 px-4 py-20 text-center">
        <Scissors size={30} aria-hidden />
        <h1 className="m-0 text-2xl">This page was trimmed off</h1>
        <p className="m-0 text-ink-2">The link is wrong or the page has moved. Your orders and designs are safe.</p>
        <ButtonLink href="/">Back to the shop</ButtonLink>
      </main>
    </SiteShell>
  );
}
