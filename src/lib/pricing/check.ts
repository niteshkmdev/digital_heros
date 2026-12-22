import { defaultSelection } from './defaults';
import { priceQuote } from './quote';
import type { PricingProduct, Selection } from './types';

/**
 * Checks a product definition for mistakes that would make prices wrong or impossible (D41).
 * Returns plain sentences for the admin; an empty list means the product is safe to publish.
 * The database already refuses some of this; these are the rules it cannot express.
 */
export function checkProduct(product: PricingProduct): string[] {
  const problems: string[] = [];
  const unique = (what: string, codes: string[]) => {
    const dup = codes.find((c, i) => codes.indexOf(c) !== i);
    if (dup !== undefined) problems.push(`Two ${what} use the code "${dup}".`);
  };

  for (const [label, value] of [
    ['Base price', product.basePaise],
    ['Area rate', product.areaRatePaise],
    ['Setup fee', product.setupPaise],
    ['Minimum order', product.minOrderPaise],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) problems.push(`${label} must be zero or more.`);
  }
  if (product.tax.rateBp < 0 || product.tax.rateBp > 10_000) problems.push('The tax rate must be between 0% and 100%.');

  const { min, max, step, default: def } = product.qty;
  if (min < 1 || max < min || step < 1) problems.push('Quantity limits are not valid.');
  else if (def < min || def > max || (def - min) % step !== 0) problems.push('The default quantity must be inside the limits and on a step.');

  const s = product.sizing;
  if (s.mode === 'free') {
    if (s.minWidthMm < 1 || s.minHeightMm < 1 || s.maxWidthMm < s.minWidthMm || s.maxHeightMm < s.minHeightMm) problems.push('Size limits are not valid.');
    else if (s.defaultWidthMm < s.minWidthMm || s.defaultWidthMm > s.maxWidthMm || s.defaultHeightMm < s.minHeightMm || s.defaultHeightMm > s.maxHeightMm)
      problems.push('The default size must be inside the size limits.');
  } else if (s.mode === 'preset') {
    if (s.presets.length === 0) problems.push('Add at least one size.');
    unique(
      'sizes',
      s.presets.map((p) => p.code),
    );
    if (s.presets.filter((p) => p.isDefault).length > 1) problems.push('Only one size can be the default.');
    for (const p of s.presets) {
      if (p.widthMm < 1 || p.heightMm < 1) problems.push(`Size "${p.label}" needs a width and height.`);
      if (p.priceMode === 'mult') problems.push(`Size "${p.label}" cannot multiply the price; use a per-unit or per-order amount.`);
      if (p.amount < 0 && p.priceMode !== 'unit') problems.push(`Size "${p.label}": only a per-unit price can be negative (a saving per unit).`);
    }
  } else if (s.widthMm < 1 || s.heightMm < 1) problems.push('The fixed size needs a width and height.');

  unique(
    'options',
    product.options.map((o) => o.key),
  );
  for (const o of product.options) {
    if (o.amount < 0 && o.priceMode !== 'unit') problems.push(`Option "${o.label}": only a per-unit price can be negative (a saving per unit).`);
    if (o.priceMode === 'mult' && o.type !== 'toggle') problems.push(`Option "${o.label}" can only multiply the price when it is a toggle.`);
    if (o.type !== 'choice') continue;
    unique(
      `answers of "${o.label}"`,
      o.values.map((v) => v.code),
    );
    const active = o.values.filter((v) => v.active);
    if (active.length === 0) problems.push(`Option "${o.label}" needs at least one available answer.`);
    if (active.filter((v) => v.isDefault).length > 1) problems.push(`Option "${o.label}" has more than one default answer.`);
    if (o.required && active.length > 0 && !active.some((v) => v.isDefault))
      problems.push(`Option "${o.label}" is required, so one answer must be the default.`);
    for (const v of o.values) {
      if (v.amount < 0 && v.priceMode !== 'unit')
        problems.push(`Answer "${v.label}" of "${o.label}": only a per-unit price can be negative (a saving per unit).`);
      if (v.priceMode === 'mult' && v.amount <= 0) problems.push(`Answer "${v.label}" of "${o.label}" needs a multiplier above zero.`);
    }
  }

  const tiers = [...product.tiers].sort((a, b) => a.minQty - b.minQty);
  unique(
    'discount tiers',
    tiers.map((t) => String(t.minQty)),
  );
  tiers.forEach((t, i) => {
    if (t.minQty < 1 || t.discountBp < 0 || t.discountBp > 9999) problems.push('Discount tiers need a quantity of 1 or more and a discount under 100%.');
    // a bigger order must never cost more per unit than a smaller one
    if (i > 0 && t.discountBp < tiers[i - 1].discountBp) problems.push(`The discount at ${t.minQty} units is smaller than the one before it.`);
  });

  // savings must never push a unit below zero, whatever the customer picks: add up the best case
  if (problems.length === 0 && lowestUnitPaise(product) < 0)
    problems.push('The per-unit savings can add up to more than the unit price. Lower them or raise the base price.');

  // the product must price at its defaults; options the customer must fill in get a stand-in
  if (problems.length === 0) {
    const sel: Selection = defaultSelection(product);
    for (const o of product.options) {
      if (o.required && o.type === 'text') sel.options![o.key] = 'x';
      if (o.required && o.type === 'file') sel.options![o.key] = true;
      if (o.required && o.type === 'number' && sel.options![o.key] === null) sel.options![o.key] = o.minValue ?? 1;
    }
    const quote = priceQuote(product, sel);
    if (!quote.ok)
      problems.push(
        ...Object.values(quote.errors)
          .flat()
          .map((m) => `The default setup cannot be priced: ${m}`),
      );
  }
  return problems;
}

/** Cheapest unit price any selection could reach, counting only per-unit savings (area and multipliers never lower a price below the base). */
function lowestUnitPaise(product: PricingProduct): number {
  const sizeSaving = product.sizing.mode === 'preset' ? Math.min(...product.sizing.presets.map((p) => (p.priceMode === 'unit' ? p.amount : 0))) : 0;
  let low = product.basePaise + Math.min(0, sizeSaving);
  for (const o of product.options) {
    const effects =
      o.type === 'choice' ? o.values.filter((v) => v.active && v.priceMode === 'unit').map((v) => v.amount) : o.priceMode === 'unit' ? [o.amount] : [];
    low += Math.min(0, ...effects);
  }
  return low;
}
