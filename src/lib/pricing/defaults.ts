import type { PricingProduct, Selection } from './types';

/**
 * The configuration a customer sees before touching anything: default size, default quantity,
 * default answers. Used for the "from" price on product cards and for the publish check.
 */
export function defaultSelection(product: PricingProduct): Selection {
  const s = product.sizing;
  const size: Selection['size'] =
    s.mode === 'free'
      ? { widthMm: s.defaultWidthMm, heightMm: s.defaultHeightMm }
      : s.mode === 'preset'
        ? { preset: (s.presets.find((p) => p.isDefault) ?? s.presets[0])?.code ?? '' }
        : undefined;
  const options: NonNullable<Selection['options']> = {};
  for (const o of product.options) {
    if (o.type === 'choice') options[o.key] = o.values.find((v) => v.active && v.isDefault)?.code ?? null;
    else if (o.type === 'toggle') options[o.key] = o.defaultValue === 1;
    else if (o.type === 'number') options[o.key] = o.defaultValue;
    else if (o.type === 'text') options[o.key] = '';
    else options[o.key] = null;
  }
  return { size, qty: product.qty.default, options };
}
