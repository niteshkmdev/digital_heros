import { Calculator, PenTool } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { formatMoney } from '@/lib/format';
import styles from '@/styles/modules/pages/home.module.css';

// Placeholder storefront. Replaced by the home page from Design/home.html in section 14;
// for now it proves fonts, tokens and the UI primitives render.
export default function Home() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>PressHouse</h1>
      <p className="text-ink-2">Labels, race numbers, MTB boards, stamps, trophies and laser-cut work. The storefront is built in later sections.</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/account" icon={<PenTool size={17} aria-hidden />}>
          Customer area
        </ButtonLink>
        <ButtonLink href="/admin" kind="secondary" icon={<Calculator size={17} aria-hidden />}>
          Admin console
        </ButtonLink>
      </div>
      <form className={styles.card} aria-label="Sample fields">
        <Field label="Width (mm)" type="number" defaultValue={100} hint="Any size from 20 to 500 mm." />
        <Select
          label="Material"
          defaultValue="matt"
          options={[
            { value: 'matt', label: 'Matt vinyl' },
            { value: 'gloss', label: 'Gloss vinyl' },
          ]}
        />
        <p className={styles.total}>{formatMoney(187030)}</p>
      </form>
    </main>
  );
}
