'use client';

import { useRouter } from 'next/navigation';
import { Select } from '@/components/ui/Select';
import type { Selection } from '@/lib/pricing';
import type { PublicProduct } from '@/server/services/catalogue';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Configurator } from './Configurator';

/** The calculator page: pick a product, then the same configurator as the product page (D99). */
export function CalculatorView({ products, product, initial }: { products: { slug: string; name: string }[]; product: PublicProduct; initial: Selection }) {
  const router = useRouter();
  return (
    <div className={styles.stack}>
      <div style={{ maxWidth: 420 }}>
        <Select
          label="Product"
          value={product.slug}
          onValueChange={(slug) => router.push(`/calculator?product=${slug}`)}
          options={products.map((p) => ({ value: p.slug, label: p.name }))}
        />
      </div>
      {/* a new key restarts the controls from the new product's defaults */}
      <Configurator key={product.slug} product={product} initial={initial} variant="calculator" />
    </div>
  );
}
