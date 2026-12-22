'use client';

import { ArrowLeftRight, PenTool, Upload } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { cx, formatMoney } from '@/lib/format';
import { priceQuote, type PricingOption, type PricingProduct, type Selection } from '@/lib/pricing';
import type { FieldErrors } from '@/lib/pricing/types';
import { selectionToParams } from '@/lib/shop-url';
import type { PublicProduct } from '@/server/services/catalogue';
import styles from '@/styles/modules/pages/storefront.module.css';

type Props = {
  product: PublicProduct;
  initial: Selection;
  /** the calculator is the same controls without the product picture */
  variant?: 'page' | 'calculator';
  /** called when the customer changes anything, so a page can keep its drawing or links in step */
  onChange?: (sel: Selection) => void;
};

const firstError = (errors: FieldErrors | undefined, key: string) => errors?.[key]?.[0];

/** A group of radio buttons drawn as chips: keyboard and screen reader behaviour comes from real inputs. */
function Chips<T extends string>({
  legend,
  value,
  options,
  onPick,
  note,
}: {
  legend: string;
  value: T | undefined;
  options: { value: T; label: string; sub?: string }[];
  onPick: (v: T) => void;
  note?: string;
}) {
  const name = useId();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.chips}>
        {options.map((o) => (
          <label key={o.value} className={cx(styles.chip, value === o.value && styles.chipOn)}>
            <input type="radio" name={name} className={styles.chipInput} checked={value === o.value} onChange={() => onPick(o.value)} />
            <span>{o.label}</span>
            {o.sub && <small>{o.sub}</small>}
          </label>
        ))}
      </div>
      {note && <p className={styles.hint}>{note}</p>}
    </fieldset>
  );
}

const effectNote = (o: PricingOption, v: PricingOption['values'][number]) => {
  if (v.priceMode === 'mult') return v.amount === 10000 ? undefined : `× ${v.amount / 10000}`;
  if (v.priceMode === 'none' || v.amount === 0) return undefined;
  const money = formatMoney(v.amount);
  return v.priceMode === 'unit' ? `+${money} each` : v.priceMode === 'area' ? `+${money} per m²` : `+${money} per order`;
};

/**
 * Size, quantity and options with the instant price. It prices in the browser with the same
 * `priceQuote()` the server uses (D99); the cart and checkout price again on the server (D39).
 * What is chosen is kept in the address bar, so the link can be shared (D100).
 */
export function Configurator({ product, initial, variant = 'page', onChange }: Props) {
  const pricing: PricingProduct = product.pricing;
  const [sel, setSel] = useState<Selection>(initial);
  const quote = useMemo(() => priceQuote(pricing, sel), [pricing, sel]);
  const errors = quote.ok ? undefined : quote.errors;
  const s = pricing.sizing;

  const set = (patch: Partial<Selection>) =>
    setSel((cur) => {
      const next = { ...cur, ...patch };
      onChange?.(next);
      return next;
    });
  const setOption = (key: string, value: string | number | boolean | null) => set({ options: { ...sel.options, [key]: value } });

  // keep the address bar in step, without adding history entries or reloading
  useEffect(() => {
    const q = selectionToParams(sel).toString();
    window.history.replaceState(null, '', `${window.location.pathname}?${q}`);
  }, [sel]);

  const size = sel.size && 'widthMm' in sel.size ? sel.size : undefined;
  const linkQuery = selectionToParams(sel).toString();
  const unitLadder = useMemo(() => {
    // the price of one unit at each volume step, with the choices as they are now
    const stops = [pricing.qty.min, ...pricing.tiers.map((t) => t.minQty)]
      .filter((q, i, a) => a.indexOf(q) === i && q >= pricing.qty.min)
      .sort((a, b) => a - b);
    return stops.flatMap((qty) => {
      const q = priceQuote(pricing, { ...sel, qty });
      return q.ok ? [{ qty, unitPaise: q.unitPaise }] : [];
    });
  }, [pricing, sel]);
  const topUnit = Math.max(...unitLadder.map((r) => r.unitPaise), 1);
  const activeStep = quote.ok ? ([...unitLadder].reverse().find((r) => r.qty <= quote.qty)?.qty ?? null) : null;

  return (
    <div className={cx(styles.configurator, variant === 'calculator' && styles.configuratorWide)}>
      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Your choices</h2>

        {s.mode === 'free' && (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Size in millimetres</legend>
            <div className={styles.sizeRow}>
              <Field
                label="Width"
                type="number"
                inputMode="decimal"
                min={s.minWidthMm}
                max={s.maxWidthMm}
                value={size?.widthMm ?? s.defaultWidthMm}
                error={firstError(errors, 'size.widthMm') ?? firstError(errors, 'size')}
                onChange={(e) => set({ size: { widthMm: Number(e.target.value), heightMm: size?.heightMm ?? s.defaultHeightMm } })}
              />
              {s.allowSwap && (
                <button
                  type="button"
                  className={styles.swap}
                  aria-label="Swap width and height"
                  onClick={() => set({ size: { widthMm: size?.heightMm ?? s.defaultHeightMm, heightMm: size?.widthMm ?? s.defaultWidthMm } })}
                >
                  <ArrowLeftRight size={17} aria-hidden />
                </button>
              )}
              <Field
                label="Height"
                type="number"
                inputMode="decimal"
                min={s.minHeightMm}
                max={s.maxHeightMm}
                value={size?.heightMm ?? s.defaultHeightMm}
                error={firstError(errors, 'size.heightMm')}
                onChange={(e) => set({ size: { widthMm: size?.widthMm ?? s.defaultWidthMm, heightMm: Number(e.target.value) } })}
              />
            </div>
            <p className={styles.hint}>
              Any size from {s.minWidthMm} × {s.minHeightMm} to {s.maxWidthMm} × {s.maxHeightMm} mm.
            </p>
          </fieldset>
        )}
        {s.mode === 'preset' && (
          <Chips
            legend="Size"
            value={sel.size && 'preset' in sel.size ? sel.size.preset : undefined}
            onPick={(preset) => set({ size: { preset } })}
            options={s.presets.map((p) => ({ value: p.code, label: p.label, sub: `${p.widthMm} × ${p.heightMm} mm` }))}
          />
        )}
        {s.mode === 'fixed' && (
          <p className={styles.fixed}>
            Size: {s.widthMm} × {s.heightMm} mm
          </p>
        )}

        {pricing.options
          .filter((o) => o.type !== 'file')
          .map((o) => {
            const value = sel.options?.[o.key];
            const err = firstError(errors, `options.${o.key}`);
            if (o.type === 'choice')
              return (
                <div key={o.key}>
                  <Chips
                    legend={o.label}
                    value={typeof value === 'string' ? value : undefined}
                    onPick={(v) => setOption(o.key, v)}
                    options={o.values.map((v) => ({ value: v.code, label: v.label, sub: effectNote(o, v) }))}
                    note={o.help || undefined}
                  />
                  {err && <p className={styles.error}>{err}</p>}
                </div>
              );
            if (o.type === 'toggle')
              return (
                <div key={o.key} className={styles.group}>
                  <label className={styles.check}>
                    <input type="checkbox" checked={value === true} onChange={(e) => setOption(o.key, e.target.checked)} />
                    <span>
                      {o.label}
                      {o.amount > 0 && o.priceMode !== 'none' && (
                        <small>
                          {' '}
                          +{formatMoney(o.amount)}
                          {o.priceMode === 'unit' ? ' each' : o.priceMode === 'area' ? ' per m²' : ' per order'}
                        </small>
                      )}
                    </span>
                  </label>
                  {o.help && <p className={styles.hint}>{o.help}</p>}
                </div>
              );
            if (o.type === 'number')
              return (
                <Field
                  key={o.key}
                  label={o.label}
                  hint={o.help || undefined}
                  type="number"
                  inputMode="decimal"
                  value={typeof value === 'number' ? value : ''}
                  error={err}
                  onChange={(e) => setOption(o.key, e.target.value === '' ? null : Number(e.target.value))}
                />
              );
            return (
              <Field
                key={o.key}
                label={o.label}
                hint={o.help || undefined}
                value={typeof value === 'string' ? value : ''}
                maxLength={o.maxLength ?? undefined}
                error={err}
                onChange={(e) => setOption(o.key, e.target.value)}
              />
            );
          })}

        <div className={styles.group}>
          <div className={styles.qtyRow}>
            <Field
              label="Quantity"
              type="number"
              inputMode="numeric"
              min={pricing.qty.min}
              max={pricing.qty.max}
              step={pricing.qty.step}
              value={sel.qty}
              error={firstError(errors, 'qty')}
              onChange={(e) => set({ qty: Number(e.target.value) })}
            />
            {pricing.tiers.map((t) => (
              <button
                key={t.minQty}
                type="button"
                className={cx(styles.tierChip, quote.ok && quote.tier?.minQty === t.minQty && styles.chipOn)}
                onClick={() => set({ qty: t.minQty })}
              >
                <strong>{t.minQty.toLocaleString('en-IN')}</strong>
                <small>{t.discountBp / 100}% off</small>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* the wrapper is as tall as the choices, so the sticky card stops above the ladder instead of sliding over it */}
      <div className={styles.priceSide}>
        <div className={styles.priceCard}>
          <div aria-live="polite" aria-atomic="true">
            {quote.ok ? (
              <>
                <div className={styles.totalRow}>
                  <span>Total incl. {quote.taxLabel}</span>
                  <strong className={styles.total}>{formatMoney(quote.totalPaise)}</strong>
                </div>
                <p className={styles.sub}>
                  {formatMoney(quote.unitPaise)} each, {quote.qty.toLocaleString('en-IN')} {quote.qty === 1 ? 'unit' : 'units'}
                  {quote.discountBp > 0 && <span className={styles.discount}> {quote.discountBp / 100}% volume discount</span>}
                </p>
                {quote.nextTier && (
                  <p className={styles.nudge}>
                    Order {quote.nextTier.minQty.toLocaleString('en-IN')} or more for {quote.nextTier.discountBp / 100}% off.
                  </p>
                )}
                <dl className={styles.lines}>
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{formatMoney(quote.subtotalPaise)}</dd>
                  </div>
                  <div>
                    <dt>{quote.taxLabel}</dt>
                    <dd>{formatMoney(quote.taxPaise)}</dd>
                  </div>
                  <div>
                    <dt>Delivery</dt>
                    <dd>Free</dd>
                  </div>
                </dl>
                <details className={styles.steps}>
                  <summary>How this price is made</summary>
                  <ul>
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
              <p className={styles.error} role="alert">
                {Object.values(quote.errors).flat()[0] ?? 'Check your choices to see the price.'}
              </p>
            )}
          </div>
          <div className={styles.cta}>
            {product.routes.designer && (
              <ButtonLink href={`/design/${product.slug}?${linkQuery}`} block icon={<PenTool size={17} aria-hidden />} aria-disabled={!quote.ok}>
                Design it online
              </ButtonLink>
            )}
            {product.routes.upload && (
              <ButtonLink
                href={`/upload?product=${product.slug}&${linkQuery}`}
                kind="secondary"
                block
                icon={<Upload size={17} aria-hidden />}
                aria-disabled={!quote.ok}
              >
                Upload finished artwork
              </ButtonLink>
            )}
          </div>
        </div>
      </div>

      {unitLadder.length > 1 && (
        <section className={cx(styles.panel, styles.ladder)} aria-labelledby="ladder">
          <h2 id="ladder" className={styles.panelTitle}>
            Unit price by quantity
          </h2>
          <p className={styles.hint}>For the choices above. Bigger runs cost less per unit.</p>
          <ul className={styles.bars}>
            {unitLadder.map((r) => (
              <li key={r.qty} className={cx(activeStep === r.qty && styles.barOn)}>
                <span>{r.qty.toLocaleString('en-IN')}+</span>
                <span className={styles.barTrack} aria-hidden>
                  <span className={styles.barFill} style={{ width: `${Math.max(8, (r.unitPaise / topUnit) * 100)}%` }} />
                </span>
                <span>{formatMoney(r.unitPaise)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
