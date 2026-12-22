'use client';

import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import type { PricingProduct, Selection } from '@/lib/pricing';
import type { FieldErrors, Quote, QuoteFailure } from '@/lib/pricing/types';
import { formatMoney } from '@/lib/format';
import styles from '@/styles/modules/components/designer.module.css';

type Props = {
  product: PricingProduct;
  selection: Selection;
  quote: Quote | QuoteFailure;
  onChange: (next: Selection) => void;
};

const firstError = (errors: FieldErrors | undefined, key: string) => errors?.[key]?.[0];

/** Size, quantity and options, with the live price and how it is made. */
export function OrderPanel({ product, selection, quote, onChange }: Props) {
  const errors = quote.ok ? undefined : quote.errors;
  const set = (patch: Partial<Selection>) => onChange({ ...selection, ...patch });
  const setOption = (key: string, value: string | number | boolean | null) => set({ options: { ...selection.options, [key]: value } });
  const s = product.sizing;
  const size = selection.size && 'widthMm' in selection.size ? selection.size : undefined;

  return (
    <div className={styles.stack}>
      {s.mode === 'preset' && (
        <Select
          label="Size"
          value={selection.size && 'preset' in selection.size ? selection.size.preset : s.presets[0]?.code}
          onValueChange={(preset) => set({ size: { preset } })}
          options={s.presets.map((p) => ({ value: p.code, label: `${p.label} (${p.widthMm} × ${p.heightMm} mm)` }))}
        />
      )}
      {s.mode === 'free' && (
        <div className={styles.two}>
          <Field label="Width (mm)" type="number" inputMode="decimal" min={s.minWidthMm} max={s.maxWidthMm} value={size?.widthMm ?? s.defaultWidthMm} error={firstError(errors, 'size.widthMm') ?? firstError(errors, 'size')} onChange={(e) => set({ size: { widthMm: Number(e.target.value), heightMm: size?.heightMm ?? s.defaultHeightMm } })} />
          <Field label="Height (mm)" type="number" inputMode="decimal" min={s.minHeightMm} max={s.maxHeightMm} value={size?.heightMm ?? s.defaultHeightMm} error={firstError(errors, 'size.heightMm')} onChange={(e) => set({ size: { widthMm: size?.widthMm ?? s.defaultWidthMm, heightMm: Number(e.target.value) } })} />
        </div>
      )}
      {s.mode === 'fixed' && (
        <p className={styles.hint}>
          Size: {s.widthMm} × {s.heightMm} mm
        </p>
      )}

      <Field label="Quantity" type="number" inputMode="numeric" min={product.qty.min} max={product.qty.max} step={product.qty.step} value={selection.qty} error={firstError(errors, 'qty')} onChange={(e) => set({ qty: Number(e.target.value) })} />

      {product.options
        .filter((o) => o.type !== 'file')
        .map((o) => {
          const value = selection.options?.[o.key];
          const err = firstError(errors, `options.${o.key}`);
          if (o.type === 'choice')
            return (
              <div key={o.key}>
                <Select label={o.label} value={typeof value === 'string' ? value : undefined} onValueChange={(v) => setOption(o.key, v)} options={o.values.map((v) => ({ value: v.code, label: v.label }))} />
                {err && <p className={styles.alert}>{err}</p>}
              </div>
            );
          if (o.type === 'toggle')
            return (
              <label key={o.key} className={styles.check}>
                <input type="checkbox" checked={value === true} onChange={(e) => setOption(o.key, e.target.checked)} />
                {o.label}
              </label>
            );
          if (o.type === 'number')
            return <Field key={o.key} label={o.label} hint={o.help || undefined} type="number" inputMode="decimal" value={typeof value === 'number' ? value : ''} error={err} onChange={(e) => setOption(o.key, e.target.value === '' ? null : Number(e.target.value))} />;
          return <Field key={o.key} label={o.label} hint={o.help || undefined} value={typeof value === 'string' ? value : ''} maxLength={o.maxLength ?? undefined} error={err} onChange={(e) => setOption(o.key, e.target.value)} />;
        })}

      <div className={styles.price} aria-live="polite">
        {quote.ok ? (
          <>
            <p className={styles.total}>{formatMoney(quote.totalPaise)}</p>
            <p className={styles.hint}>
              {quote.qty} × {formatMoney(quote.unitPaise)} each, {quote.taxLabel} {formatMoney(quote.taxPaise)} included
            </p>
            {quote.nextTier && (
              <p className={styles.hint}>
                Add {quote.nextTier.moreUnits} more to save {quote.nextTier.discountBp / 100}%.
              </p>
            )}
            <details>
              <summary>How this price is made</summary>
              <ul className={styles.steps}>
                {quote.steps.map((st) => (
                  <li key={st.key} className={st.kind === 'result' ? styles.stepResult : undefined}>
                    <span>
                      {st.label}
                      {st.note && <small> {st.note}</small>}
                    </span>
                    <span>{formatMoney(st.amountPaise)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          <p className={styles.alert} role="alert">
            {Object.values(quote.errors).flat()[0] ?? 'Check your choices to see the price.'}
          </p>
        )}
      </div>
    </div>
  );
}
