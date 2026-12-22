import type { PricingProduct } from '@/lib/pricing';
import type { ProductDocument } from './document';

/** The product as the price engine reads it. Pure, so the editor can price a draft before it is saved. */
export function documentToPricing(doc: ProductDocument, meta: { id: string; version: number; tax: { label: string; rateBp: number } }): PricingProduct {
  const s = doc.sizing;
  return {
    id: meta.id,
    slug: doc.slug,
    name: doc.name,
    version: meta.version,
    sizing:
      s.mode === 'preset'
        ? { mode: 'preset', presets: s.presets.map((p) => ({ ...p })) }
        : s.mode === 'fixed'
          ? { mode: 'fixed', widthMm: s.widthMm, heightMm: s.heightMm }
          : { ...s },
    basePaise: doc.price.basePaise,
    areaRatePaise: doc.price.areaRatePaise,
    setupPaise: doc.price.setupPaise,
    minOrderPaise: doc.price.minOrderPaise,
    qty: { ...doc.qty },
    tiers: doc.tiers.map((t) => ({ ...t })),
    options: doc.options.map((o) => ({ ...o, values: o.values.map((v) => ({ ...v })) })),
    tax: meta.tax,
  };
}
