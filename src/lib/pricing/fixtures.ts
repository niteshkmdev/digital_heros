import { PRODUCTS, type SeedProduct } from '@/server/db/seed/data';
import type { PricingProduct } from './types';

/** Turns seed data into the shape the engine prices (the database loader does the same from rows). Test helper. */
export function fromSeed(p: SeedProduct, tax = { label: 'GST', rateBp: 1800 }): PricingProduct {
  const sizing: PricingProduct['sizing'] =
    p.sizing.mode === 'free'
      ? {
          mode: 'free',
          minWidthMm: p.sizing.min[0],
          minHeightMm: p.sizing.min[1],
          maxWidthMm: p.sizing.max[0],
          maxHeightMm: p.sizing.max[1],
          defaultWidthMm: p.sizing.def[0],
          defaultHeightMm: p.sizing.def[1],
          allowSwap: p.sizing.allowSwap,
        }
      : p.sizing.mode === 'preset'
        ? {
            mode: 'preset',
            presets: p.sizing.presets.map((x) => ({
              code: x.code,
              label: x.label,
              widthMm: x.widthMm,
              heightMm: x.heightMm,
              priceMode: x.priceMode ?? 'none',
              amount: x.amount ?? 0,
              isDefault: x.isDefault ?? false,
            })),
          }
        : { mode: 'fixed', widthMm: p.sizing.width, heightMm: p.sizing.height };
  return {
    id: p.slug,
    slug: p.slug,
    name: p.name,
    version: 1,
    sizing,
    basePaise: p.price.basePaise,
    areaRatePaise: p.price.areaRatePaise,
    setupPaise: p.price.setupPaise,
    minOrderPaise: p.price.minOrderPaise,
    qty: { min: p.qty.min, max: p.qty.max, step: p.qty.step, default: p.qty.def },
    tiers: p.tiers.map(([minQty, discountBp]) => ({ minQty, discountBp })),
    options: p.options.map((o) => ({
      key: o.key,
      label: o.label,
      type: o.type,
      help: o.help ?? '',
      required: o.required ?? false,
      minValue: o.minValue ?? null,
      maxValue: o.maxValue ?? null,
      defaultValue: o.defaultValue ?? null,
      maxLength: o.maxLength ?? null,
      priceMode: o.priceMode ?? 'none',
      amount: o.amount ?? 0,
      values: (o.values ?? []).map((v) => ({
        code: v.code,
        label: v.label,
        priceMode: v.priceMode ?? 'none',
        amount: v.amount ?? 0,
        isDefault: v.isDefault ?? false,
        active: true,
      })),
    })),
    tax,
  };
}

export const seedProduct = (slug: string) => {
  const p = PRODUCTS.find((x) => x.slug === slug);
  if (!p) throw new Error(`No seed product ${slug}`);
  return fromSeed(p);
};
export const allSeedProducts = () => PRODUCTS.map((p) => fromSeed(p));
