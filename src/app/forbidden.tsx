import { Lock } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';

// Shown when someone is signed in but their role does not allow the page (forbidden() in a layout).
export default function Forbidden() {
  return (
    <main className="mx-auto grid max-w-xl justify-items-center gap-3 px-4 py-20 text-center">
      <Lock size={30} aria-hidden />
      <h1 className="m-0 text-2xl">This area is for staff</h1>
      <p className="m-0 text-ink-2">Your account does not have access to this page. Your own orders and designs are in your account.</p>
      <ButtonLink href="/account">Go to your account</ButtonLink>
    </main>
  );
}
