import { pageMeta } from '@/lib/seo/meta';
import { FileCheck2, History, MessageSquareText, Package, PencilRuler, SlidersHorizontal, Stamp } from 'lucide-react';
import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/Button';
import styles from '@/styles/modules/pages/storefront.module.css';

export const metadata: Metadata = pageMeta({
  title: 'How it works',
  description: 'From choosing a size to delivery: design online or upload artwork, approve a proof, then we print.',
  path: '/how-it-works',
});

const STEPS = [
  {
    icon: SlidersHorizontal,
    title: 'Configure',
    text: 'Pick a size, material and quantity. The price, with GST, updates as you choose. Volume discounts apply on their own.',
  },
  {
    icon: PencilRuler,
    title: 'Design or upload',
    text: 'Edit a template inside the safe area, or upload finished artwork as PDF, SVG, AI, PNG or JPG. Lists of names and numbers can come from a CSV.',
  },
  {
    icon: FileCheck2,
    title: 'Approve the proof',
    text: 'We send a proof after payment. Ask for changes as often as you need; a new version comes back each time.',
  },
  { icon: Package, title: 'Made and delivered', text: 'Printed once you approve, delivered free. Reorder later in one click.' },
];

export default function HowItWorksPage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>How an order runs</h1>
      <p className={styles.lead}>Four steps, and nothing prints before you say yes.</p>
      <ol className={styles.steps4}>
        {STEPS.map((s, i) => (
          <li key={s.title} className={styles.step}>
            <span className={styles.stepNo}>{i + 1}</span>
            <s.icon size={22} aria-hidden />
            <h2 className={styles.stepTitle}>{s.title}</h2>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <section className={styles.promise} aria-labelledby="promise">
        <h2 id="promise">Nothing prints until you approve it</h2>
        <p>The file we print is the version you said yes to. Every step is on record in your account.</p>
        <ul>
          <li>
            <History size={18} aria-hidden /> <strong>Every version kept</strong>Version 1, 2, 3 and on, side by side in your account.
          </li>
          <li>
            <Stamp size={18} aria-hidden /> <strong>Approval on record</strong>Who approved which version, and when.
          </li>
          <li>
            <MessageSquareText size={18} aria-hidden /> <strong>Changes as often as you need</strong>Tell us what to change; a new version comes back to you.
          </li>
        </ul>
      </section>
      <p className={styles.band}>
        Ready to start?
        <ButtonLink href="/products">Browse products</ButtonLink>
      </p>
    </main>
  );
}
