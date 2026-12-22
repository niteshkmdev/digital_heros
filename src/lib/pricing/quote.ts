import { formatMoney } from '../format';
import { mulDiv, mulDivMany, PricingError } from './math';
import type { ChosenOption, FieldErrors, PricingOption, PricingPreset, PricingProduct, PricingTier, Quote, QuoteResult, QuoteStep, Selection } from './types';

/**
 * The one price function (D37). Rules are in Plans/06-Catalogue-Pricing-Plan.md; in short:
 *
 *   size price  = base + area × area rate (free) | base + preset price (preset) | base (fixed)
 *   unit list   = size price × multipliers + per-unit extras + per-area extras
 *   unit        = unit list less the volume discount
 *   subtotal    = unit × quantity + setup and per-order charges, but at least the minimum order
 *   total       = subtotal + tax
 *
 * Every step is rounded half up to the paisa, so the steps shown to the customer add up exactly.
 * The browser runs this for the instant price; the server runs it again for anything charged.
 */
const BP = 10_000;
const MM2_PER_M2 = 1_000_000;
const NOT_SET_UP = 'This product is not set up correctly. Please contact us.';

export function priceQuote(product: PricingProduct, input: Selection): QuoteResult {
  try {
    return calculate(product, input);
  } catch (error) {
    // a price too large to hold, or a product set up with an impossible price rule
    if (error instanceof PricingError) return { ok: false, errors: { _: [error.message] } };
    throw error;
  }
}

type Fail = (key: string, message: string) => void;
type SizeResult = {
  widthMm: number;
  heightMm: number;
  presetCode: string | null;
  presetLabel: string | null;
  preset: PricingPreset | null;
  swap: boolean;
  selectionSize: Quote['selection']['size'];
};
type Option = PricingOption;

function calculate(product: PricingProduct, input: Selection): QuoteResult {
  const errors: FieldErrors = {};
  const fail: Fail = (key, message) => void (errors[key] ??= []).push(message);

  const qty = resolveQty(product, input.qty, fail);
  const size = resolveSize(product, input, fail);
  const resolved = resolveOptions(product, input.options ?? {}, fail);
  if (Object.keys(errors).length || qty === null || !size) return { ok: false, errors };

  const { chosen, effects, values } = resolved;
  const areaMm2 = size.widthMm * size.heightMm;
  const m2 = Number((areaMm2 / MM2_PER_M2).toFixed(6)).toString();
  const steps: QuoteStep[] = [];
  const add = (key: string, label: string, note: string, amountPaise: number) => steps.push({ key, label, note, amountPaise, kind: 'add' });
  const result = (key: string, label: string, note: string, amountPaise: number) => steps.push({ key, label, note, amountPaise, kind: 'result' });

  /* size price */
  let sizePrice = product.basePaise;
  const orderCharges: { key: string; label: string; note: string; paise: number }[] = [];
  let sizeNote: string;
  if (product.sizing.mode === 'free') {
    sizePrice += mulDiv(areaMm2, product.areaRatePaise, MM2_PER_M2);
    sizeNote = `${size.widthMm} × ${size.heightMm} mm = ${m2} m². ${formatMoney(product.basePaise)} base + ${formatMoney(product.areaRatePaise)} per m²`;
  } else if (size.preset) {
    const p = size.preset;
    if (p.priceMode === 'mult') throw new PricingError(NOT_SET_UP);
    if (p.priceMode === 'unit') sizePrice += p.amount;
    if (p.priceMode === 'area') sizePrice += mulDiv(areaMm2, p.amount, MM2_PER_M2);
    if (p.priceMode === 'order') orderCharges.push({ key: `size:${p.code}`, label: p.label, note: 'Charged once for this size', paise: p.amount });
    sizeNote = `${p.label} (${p.widthMm} × ${p.heightMm} mm)`;
  } else {
    sizeNote = `${size.widthMm} × ${size.heightMm} mm, one size`;
  }
  // a saving per unit can never take the price below nothing (the product check also guards this)
  if (sizePrice < 0) throw new PricingError(NOT_SET_UP);
  add('size', 'Size price', sizeNote, sizePrice);

  /* multipliers, extras */
  const mults = effects.filter((e) => e.priceMode === 'mult');
  const multiplied = mults.length
    ? mulDivMany(
        sizePrice,
        mults.map((e) => e.amount),
        BP,
      )
    : sizePrice;
  if (mults.length) add('mult', 'Material and finish', mults.map((e) => `${e.answer} ×${(e.amount / BP).toFixed(2)}`).join(', '), multiplied - sizePrice);

  let unitList = multiplied;
  for (const e of effects.filter((x) => x.priceMode === 'unit')) {
    unitList += e.amount;
    add(`unit:${e.key}`, e.label, `${e.answer}: ${formatMoney(e.amount)} per unit`, e.amount);
  }
  for (const e of effects.filter((x) => x.priceMode === 'area')) {
    const part = mulDiv(areaMm2, e.amount, MM2_PER_M2);
    unitList += part;
    add(`area:${e.key}`, e.label, `${e.answer}: ${formatMoney(e.amount)} per m² × ${m2} m²`, part);
  }
  for (const e of effects.filter((x) => x.priceMode === 'order'))
    orderCharges.push({ key: `order:${e.key}`, label: e.label, note: `${e.answer}: charged once`, paise: e.amount });
  if (unitList < 0 || orderCharges.some((c) => c.paise < 0)) throw new PricingError(NOT_SET_UP);
  if (product.setupPaise > 0) orderCharges.unshift({ key: 'setup', label: 'Setup', note: 'Charged once for this product', paise: product.setupPaise });

  /* volume discount */
  const tier = tierFor(product.tiers, qty);
  const discountBp = tier?.discountBp ?? 0;
  const unit = mulDiv(unitList, BP - discountBp, BP);
  if (discountBp > 0 && tier) {
    result('list', 'Unit price before discount', 'Price of one unit', unitList);
    add('discount', 'Volume discount', `${discountBp / 100}% off from ${tier.minQty} units`, unit - unitList);
  }
  result('unit', 'Unit price', 'Price of one unit', unit);

  /* quantity, per-order charges, minimum order */
  const linePaise = unit * qty;
  if (!Number.isSafeInteger(linePaise)) throw new PricingError('A price is too large to calculate.');
  add('line', 'Quantity', `${formatMoney(unit)} × ${qty}`, linePaise);
  let rawSubtotal = linePaise;
  let orderChargesPaise = 0;
  for (const c of orderCharges) {
    add(c.key, c.label, c.note, c.paise);
    rawSubtotal += c.paise;
    orderChargesPaise += c.paise;
  }
  const minOrderApplied = product.minOrderPaise > rawSubtotal;
  const subtotal = minOrderApplied ? product.minOrderPaise : rawSubtotal;
  if (minOrderApplied)
    add('min', 'Minimum order', `Orders under ${formatMoney(product.minOrderPaise)} are charged ${formatMoney(product.minOrderPaise)}`, subtotal - rawSubtotal);
  result('subtotal', 'Subtotal', 'Before tax', subtotal);

  const taxPaise = mulDiv(subtotal, product.tax.rateBp, BP);
  add('tax', `${product.tax.label} ${product.tax.rateBp / 100}%`, 'On the subtotal. Delivery is free.', taxPaise);
  const totalPaise = subtotal + taxPaise;
  result('total', 'Total', 'Including tax', totalPaise);

  return {
    ok: true,
    selection: { size: size.selectionSize, swap: size.swap, qty, options: values },
    widthMm: size.widthMm,
    heightMm: size.heightMm,
    presetCode: size.presetCode,
    presetLabel: size.presetLabel,
    qty,
    options: chosen,
    unitListPaise: unitList,
    discountBp,
    tier: tier && tier.discountBp > 0 ? tier : null,
    nextTier: nextTier(product, qty, discountBp),
    unitPaise: unit,
    orderChargesPaise,
    minOrderApplied,
    subtotalPaise: subtotal,
    taxLabel: product.tax.label,
    taxRateBp: product.tax.rateBp,
    taxPaise,
    totalPaise,
    steps,
  };
}

/* ---------- volume discounts ---------- */

/** The highest tier the quantity reaches. */
export function tierFor(tiers: PricingTier[], qty: number): PricingTier | null {
  let best: PricingTier | null = null;
  for (const t of tiers) if (t.minQty <= qty && (!best || t.minQty > best.minQty)) best = t;
  return best;
}

function nextTier(product: PricingProduct, qty: number, currentBp: number): Quote['nextTier'] {
  const higher = product.tiers.filter((t) => t.minQty > qty && t.discountBp > currentBp).sort((a, b) => a.minQty - b.minQty)[0];
  if (!higher) return null;
  // the customer must land on a quantity this product allows
  const steps = Math.ceil((higher.minQty - qty) / product.qty.step);
  const reachable = qty + steps * product.qty.step;
  return reachable <= product.qty.max ? { ...higher, moreUnits: reachable - qty } : null;
}

/* ---------- quantity and size ---------- */

function resolveQty(product: PricingProduct, qty: unknown, fail: Fail): number | null {
  const { min, max, step } = product.qty;
  if (typeof qty !== 'number' || !Number.isInteger(qty)) {
    fail('qty', 'Enter a whole number of units.');
    return null;
  }
  if (qty < min || qty > max) {
    fail('qty', `Quantity must be between ${min} and ${max}.`);
    return null;
  }
  if ((qty - min) % step !== 0) {
    fail('qty', step === 1 ? 'Enter a whole number of units.' : `Quantity goes up in steps of ${step}, from ${min}.`);
    return null;
  }
  return qty;
}

function resolveSize(product: PricingProduct, input: Selection, fail: Fail): SizeResult | null {
  const s = product.sizing;
  if (s.mode === 'fixed')
    return { widthMm: s.widthMm, heightMm: s.heightMm, presetCode: null, presetLabel: null, preset: null, swap: false, selectionSize: null };

  if (s.mode === 'preset') {
    if (input.size && 'widthMm' in input.size) {
      fail('size', 'Choose one of the listed sizes.');
      return null;
    }
    const code = input.size && 'preset' in input.size ? input.size.preset : (s.presets.find((p) => p.isDefault) ?? s.presets[0])?.code;
    const preset = s.presets.find((p) => p.code === code);
    if (!preset) {
      fail('size', 'That size is not available.');
      return null;
    }
    return {
      widthMm: preset.widthMm,
      heightMm: preset.heightMm,
      presetCode: preset.code,
      presetLabel: preset.label,
      preset,
      swap: false,
      selectionSize: { preset: preset.code },
    };
  }

  // free sizing
  if (input.size && 'preset' in input.size) {
    fail('size', 'Enter a width and height in millimetres.');
    return null;
  }
  const given = input.size && 'widthMm' in input.size ? input.size : undefined;
  const width = given?.widthMm ?? s.defaultWidthMm;
  const height = given?.heightMm ?? s.defaultHeightMm;
  let ok = true;
  if (!Number.isInteger(width) || width < s.minWidthMm || width > s.maxWidthMm) {
    fail('size.widthMm', `Width must be a whole number between ${s.minWidthMm} and ${s.maxWidthMm} mm.`);
    ok = false;
  }
  if (!Number.isInteger(height) || height < s.minHeightMm || height > s.maxHeightMm) {
    fail('size.heightMm', `Height must be a whole number between ${s.minHeightMm} and ${s.maxHeightMm} mm.`);
    ok = false;
  }
  if (!ok) return null;
  const swap = Boolean(input.swap) && s.allowSwap;
  return {
    widthMm: swap ? height : width,
    heightMm: swap ? width : height,
    presetCode: null,
    presetLabel: null,
    preset: null,
    swap,
    selectionSize: { widthMm: width, heightMm: height },
  };
}

/* ---------- options ---------- */

type Effect = ChosenOption;
type Raw = string | number | boolean | null;

function resolveOptions(product: PricingProduct, given: Record<string, Raw>, fail: Fail) {
  const chosen: ChosenOption[] = [];
  const values: Record<string, Raw> = {};
  const known = new Set(product.options.map((o) => o.key));
  for (const key of Object.keys(given)) if (!known.has(key)) fail(`options.${key}`, 'That option does not exist for this product.');

  for (const option of product.options) {
    const provided = Object.hasOwn(given, option.key);
    const raw = provided ? given[option.key] : undefined;
    const outcome = resolveOne(option, raw, provided, (m) => fail(`options.${option.key}`, m));
    values[option.key] = outcome.value;
    if (outcome.chosen) chosen.push(outcome.chosen);
  }
  // only options with a price effect are summed; the rest are kept for the order record
  const effects: Effect[] = chosen.filter((c) => c.priceMode !== 'none');
  return { chosen, effects, values };
}

function resolveOne(o: Option, raw: Raw | undefined, provided: boolean, fail: (m: string) => void): { value: Raw; chosen: ChosenOption | null } {
  const base = { key: o.key, label: o.label };
  switch (o.type) {
    case 'choice': {
      const active = o.values.filter((v) => v.active);
      // left out means "use the default"; an explicit null means "nothing chosen"
      const code = !provided ? (active.find((v) => v.isDefault)?.code ?? null) : raw;
      if (code === null || code === undefined) {
        if (o.required) fail(`Choose a ${o.label.toLowerCase()}.`);
        return { value: null, chosen: null };
      }
      const value = typeof code === 'string' ? active.find((v) => v.code === code) : undefined;
      if (!value) {
        fail('That choice is not available.');
        return { value: null, chosen: null };
      }
      return { value: value.code, chosen: { ...base, answer: value.label, code: value.code, priceMode: value.priceMode, amount: value.amount } };
    }
    case 'toggle': {
      const on = !provided ? o.defaultValue === 1 : raw;
      if (typeof on !== 'boolean') {
        fail('Choose yes or no.');
        return { value: false, chosen: null };
      }
      return { value: on, chosen: on ? { ...base, answer: 'Yes', code: null, priceMode: o.priceMode, amount: o.amount } : null };
    }
    case 'text': {
      const text = !provided || raw === null ? '' : raw;
      if (typeof text !== 'string') {
        fail('Enter text.');
        return { value: '', chosen: null };
      }
      const trimmed = text.trim();
      if (o.maxLength !== null && trimmed.length > o.maxLength) fail(`Use ${o.maxLength} characters or fewer.`);
      if (!trimmed) {
        if (o.required) fail(`Enter the ${o.label.toLowerCase()}.`);
        return { value: '', chosen: null };
      }
      return { value: trimmed, chosen: { ...base, answer: trimmed, code: null, priceMode: o.priceMode, amount: o.amount } };
    }
    case 'number': {
      const n = !provided ? o.defaultValue : raw;
      if (n === null || n === undefined) {
        if (o.required) fail(`Enter the ${o.label.toLowerCase()}.`);
        return { value: null, chosen: null };
      }
      if (typeof n !== 'number' || !Number.isInteger(n) || (o.minValue !== null && n < o.minValue) || (o.maxValue !== null && n > o.maxValue)) {
        fail(`Enter a whole number${o.minValue !== null && o.maxValue !== null ? ` from ${o.minValue} to ${o.maxValue}` : ''}.`);
        return { value: null, chosen: null };
      }
      return { value: n, chosen: { ...base, answer: String(n), code: null, priceMode: o.priceMode, amount: o.amount } };
    }
    case 'file': {
      // a file id once uploaded, or true while the customer only says they will attach one
      const attached = typeof raw === 'string' ? raw.trim().length > 0 : raw === true;
      if (provided && raw !== null && raw !== undefined && typeof raw !== 'string' && typeof raw !== 'boolean') fail('Attach a file.');
      if (!attached) {
        if (o.required) fail(`Attach the ${o.label.toLowerCase()}.`);
        return { value: null, chosen: null };
      }
      return {
        value: typeof raw === 'string' ? raw : true,
        chosen: { ...base, answer: 'File attached', code: null, priceMode: o.priceMode, amount: o.amount },
      };
    }
  }
}
