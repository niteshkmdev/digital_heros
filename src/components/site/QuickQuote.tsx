'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { formatMoney } from '@/lib/format';
import { defaultSelection, priceQuote, type Selection } from '@/lib/pricing';
import { selectionToParams } from '@/lib/shop-url';
import type { PublicProduct } from '@/server/services/catalogue';
import styles from '@/styles/modules/pages/storefront.module.css';

/** The hero's quick quote: size and quantity for one product, with the live total (D99). Details are on the product page. */
export function QuickQuote({ product }: { product: PublicProduct }) {
  const pricing = product.pricing;
  const s = pricing.sizing;
  const [sel, setSel] = useState<Selection>(() => defaultSelection(pricing));
  const quote = useMemo(() => priceQuote(pricing, sel), [pricing, sel]);
  const size = sel.size && 'widthMm' in sel.size ? sel.size : undefined;

  return (
    <section className={styles.quick} aria-labelledby="quick">
      <div className={styles.quickHead}>
        <h2 id="quick">Quick quote</h2>
        <span>{product.name}</span>
      </div>
      <div className={styles.stack}>
        {s.mode === 'free' && (
          <div className={styles.sizeRow} style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Field
              label="Width (mm)"
              type="number"
              inputMode="decimal"
              min={s.minWidthMm}
              max={s.maxWidthMm}
              value={size?.widthMm ?? s.defaultWidthMm}
              onChange={(e) => setSel({ ...sel, size: { widthMm: Number(e.target.value), heightMm: size?.heightMm ?? s.defaultHeightMm } })}
            />
            <Field
              label="Height (mm)"
              type="number"
              inputMode="decimal"
              min={s.minHeightMm}
              max={s.maxHeightMm}
              value={size?.heightMm ?? s.defaultHeightMm}
              onChange={(e) => setSel({ ...sel, size: { widthMm: size?.widthMm ?? s.defaultWidthMm, heightMm: Number(e.target.value) } })}
            />
          </div>
        )}
        {s.mode === 'preset' && (
          <Select
            label="Size"
            value={sel.size && 'preset' in sel.size ? sel.size.preset : undefined}
            onValueChange={(preset) => setSel({ ...sel, size: { preset } })}
            options={s.presets.map((p) => ({ value: p.code, label: `${p.label} (${p.widthMm} × ${p.heightMm} mm)` }))}
          />
        )}
        <Field
          label="Quantity"
          type="number"
          inputMode="numeric"
          min={pricing.qty.min}
          max={pricing.qty.max}
          value={sel.qty}
          onChange={(e) => setSel({ ...sel, qty: Number(e.target.value) })}
        />
        <div aria-live="polite">
          {quote.ok ? (
            <>
              <p className={styles.totalRow}>
                <span>Total incl. {quote.taxLabel}</span>
                <strong className={styles.total}>{formatMoney(quote.totalPaise)}</strong>
              </p>
              <p className={styles.sub}>
                {formatMoney(quote.unitPaise)} each, {quote.qty.toLocaleString('en-IN')} units
                {quote.discountBp > 0 && <span className={styles.discount}> {quote.discountBp / 100}% volume discount</span>}
              </p>
            </>
          ) : (
            <p className={styles.error}>{Object.values(quote.errors).flat()[0] ?? 'Check your choices.'}</p>
          )}
        </div>
        <ButtonLink href={`/products/${product.slug}?${selectionToParams(sel).toString()}`} block icon={<SlidersHorizontal size={17} aria-hidden />}>
          Choose options and design
        </ButtonLink>
        <ButtonLink href="/calculator" kind="quiet" block>
          Open the full calculator
        </ButtonLink>
      </div>
    </section>
  );
}
