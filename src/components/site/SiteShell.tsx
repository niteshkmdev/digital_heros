import { Suspense } from 'react';
import { formatMoney } from '@/lib/format';
import { getCatalogue } from '@/server/services/catalogue';
import { SiteFooter } from './SiteFooter';
import { SiteHeader, type NavProduct } from './SiteHeader';
import styles from '@/styles/modules/components/site-shell.module.css';

/** Header, page and footer for the public site, the shop and the customer area (D97). */
export async function SiteShell({ children }: { children: React.ReactNode }) {
  const divisions = await getCatalogue();
  const products: NavProduct[] = divisions.flatMap((d) =>
    d.products.map((p) => ({ group: d.name, slug: p.slug, name: p.name, fromLabel: p.fromUnitPaise ? formatMoney(p.fromUnitPaise) : null })),
  );
  return (
    <div className={styles.frame}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      {/* the header reads the address and the session, so it streams in; the placeholder keeps the page from jumping */}
      <Suspense fallback={<div className={styles.headerSpace} />}>
        <SiteHeader products={products} />
      </Suspense>
      <div id="main" tabIndex={-1} className={styles.content}>
        {children}
      </div>
      <SiteFooter divisions={divisions.filter((d) => d.products.length > 0).map((d) => ({ slug: d.slug, name: d.name }))} />
    </div>
  );
}
