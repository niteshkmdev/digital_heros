import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '@/server/db/seed/data';
import { allSeedProducts, fromSeed, seedProduct } from './fixtures';
import { mulDiv, mulDivMany } from './math';
import {
  buildSnapshot,
  checkProduct,
  compareToSnapshot,
  defaultSelection,
  priceQuote,
  selectionFromSnapshot,
  tierFor,
  type PricingProduct,
  type Quote,
  type Selection,
} from './index';

const ok = (product: PricingProduct, selection: Selection): Quote => {
  const q = priceQuote(product, selection);
  if (!q.ok) throw new Error(`Expected a price, got ${JSON.stringify(q.errors)}`);
  return q;
};
const errors = (product: PricingProduct, selection: Selection) => {
  const q = priceQuote(product, selection);
  if (q.ok) throw new Error('Expected errors');
  return q.errors;
};

const labels = seedProduct('labels');
const base: Selection = { size: { widthMm: 100, heightMm: 70 }, qty: 250, options: { material: 'matt', shape: 'rect', lam: false } };

describe('rounding maths', () => {
  it('rounds half up, exactly', () => {
    expect(mulDiv(1, 5000, 10000)).toBe(1); // 0.5
    expect(mulDiv(3, 5000, 10000)).toBe(2); // 1.5
    expect(mulDiv(5, 3333, 10000)).toBe(2); // 1.6665
    expect(mulDiv(5, 3000, 10000)).toBe(2); // 1.5
    expect(mulDiv(7, 1000, 10000)).toBe(1); // 0.7
    expect(mulDiv(4, 1000, 10000)).toBe(0); // 0.4
  });
  it('rounds once for several multipliers', () => {
    expect(mulDivMany(1000, [12000, 12000], 10000)).toBe(1440);
    expect(mulDivMany(720, [], 10000)).toBe(720);
  });
  it('stays exact where floating point would not', () => {
    // 633.6 is not exactly representable; the answer must still be 634
    expect(mulDiv(720, 8800, 10000)).toBe(634);
  });
  it('refuses negative or fractional money', () => {
    expect(() => mulDiv(-1, 1, 1)).toThrow();
    expect(() => mulDiv(1.5, 1, 1)).toThrow();
  });
});

describe('labels: the agreed worked examples (Plans/01-Product-Model.md)', () => {
  it('matt vinyl, 100 × 70 mm, 250 units: ₹1,870.30', () => {
    const q = ok(labels, base);
    expect(q).toMatchObject({ unitListPaise: 720, discountBp: 1200, unitPaise: 634, subtotalPaise: 158500, taxPaise: 28530, totalPaise: 187030 });
  });
  it('gloss vinyl: unit list ₹8.64, unit ₹7.60, total ₹2,242.00', () => {
    const q = ok(labels, { ...base, options: { ...base.options, material: 'gloss' } });
    expect(q).toMatchObject({ unitListPaise: 864, unitPaise: 760, subtotalPaise: 190000, taxPaise: 34200, totalPaise: 224200 });
  });
  it('the default selection is the matt example', () => {
    expect(ok(labels, defaultSelection(labels)).totalPaise).toBe(187030);
  });
});

describe('price rules', () => {
  it('kraft and clear multiply the size price only', () => {
    expect(ok(labels, { ...base, qty: 1, options: { ...base.options, material: 'kraft' } }).unitListPaise).toBe(576); // 720 × 0.8
    expect(ok(labels, { ...base, qty: 1, options: { ...base.options, material: 'clear' } }).unitListPaise).toBe(1080); // 720 × 1.5
  });

  it('lamination adds per-area money to every unit, not multiplied', () => {
    // 100 × 70 mm = 7,000 mm²; ₹200 per m² gives 140 paise
    const q = ok(labels, { ...base, options: { ...base.options, material: 'gloss', lam: true } });
    expect(q.unitListPaise).toBe(864 + 140);
  });

  it('a custom die is charged once per order and is not discounted', () => {
    const plain = ok(labels, base);
    const die = ok(labels, { ...base, options: { ...base.options, shape: 'die' } });
    expect(die.orderChargesPaise).toBe(30000);
    expect(die.subtotalPaise - plain.subtotalPaise).toBe(30000);
  });

  it('applies the minimum order, and says so', () => {
    const q = ok(labels, { ...base, qty: 10 });
    expect(q).toMatchObject({ unitPaise: 720, minOrderApplied: true, subtotalPaise: 30000 });
    expect(q.steps.find((s) => s.key === 'min')?.amountPaise).toBe(30000 - 7200);
  });

  it('size changes the price with area', () => {
    const small = ok(labels, { ...base, size: { widthMm: 50, heightMm: 50 }, qty: 1 });
    expect(small.unitListPaise).toBe(300 + 150); // 2,500 mm² × ₹600 per m² = 150 paise
  });

  it('turning a label round changes orientation, not the price', () => {
    const q = ok(labels, { ...base, size: { widthMm: 100, heightMm: 70 }, swap: true });
    expect([q.widthMm, q.heightMm]).toEqual([70, 100]);
    expect(q.totalPaise).toBe(187030);
  });

  it('zero tax gives total = subtotal', () => {
    const q = ok({ ...labels, tax: { label: 'Tax', rateBp: 0 } }, base);
    expect(q.taxPaise).toBe(0);
    expect(q.totalPaise).toBe(q.subtotalPaise);
  });
});

describe('volume discounts', () => {
  it.each([
    [1, 0],
    [99, 0],
    [100, 700],
    [249, 700],
    [250, 1200],
    [499, 1200],
    [500, 1800],
    [50000, 1800],
  ])('%i units gets %i basis points off', (qty, bp) => {
    expect(ok(labels, { ...base, qty }).discountBp).toBe(bp);
    expect(tierFor(labels.tiers, qty)?.discountBp ?? 0).toBe(bp);
  });

  it('points to the next tier, landing on an allowed quantity', () => {
    expect(ok(labels, { ...base, qty: 99 }).nextTier).toMatchObject({ minQty: 100, discountBp: 700, moreUnits: 1 });
    expect(ok(labels, { ...base, qty: 250 }).nextTier).toMatchObject({ minQty: 500, moreUnits: 250 });
    expect(ok(labels, { ...base, qty: 500 }).nextTier).toBeNull();
    const stepped: PricingProduct = { ...labels, qty: { min: 10, max: 1000, step: 10, default: 10 } };
    expect(ok(stepped, { ...base, qty: 10 }).nextTier?.moreUnits).toBe(90);
    // next tier at 100 but only reachable by passing the maximum: no promise is made
    expect(ok({ ...labels, qty: { ...labels.qty, max: 99 } }, { ...base, qty: 98 }).nextTier).toBeNull();
  });
});

describe('presets and CSV (race numbers)', () => {
  const numbers = seedProduct('numbers');

  it('prices a preset size and an optional pin charge per unit', () => {
    const a5 = ok(numbers, { size: { preset: 'a5' }, qty: 100, options: {} });
    const withPins = ok(numbers, { size: { preset: 'a5' }, qty: 100, options: { pins: true } });
    expect(withPins.unitListPaise - a5.unitListPaise).toBe(300);
    expect(a5.presetLabel).toBeTruthy();
  });

  it('adds the CSV setup once when a file is attached', () => {
    const none = ok(numbers, { size: { preset: 'a5' }, qty: 100, options: {} });
    const withCsv = ok(numbers, { size: { preset: 'a5' }, qty: 100, options: { riders: true } });
    expect(withCsv.subtotalPaise - none.subtotalPaise).toBe(25000);
    // a file id counts the same as "will attach"
    expect(ok(numbers, { size: { preset: 'a5' }, qty: 100, options: { riders: 'f-123' } }).subtotalPaise).toBe(withCsv.subtotalPaise);
  });

  it('refuses a width and height for a preset product, and an unknown preset', () => {
    expect(errors(numbers, { size: { widthMm: 100, heightMm: 100 }, qty: 10 }).size).toBeDefined();
    expect(errors(numbers, { size: { preset: 'a0' }, qty: 10 }).size).toBeDefined();
  });
});

describe('bad input is refused with field messages', () => {
  it('size limits', () => {
    expect(errors(labels, { ...base, size: { widthMm: 19, heightMm: 70 } })['size.widthMm']).toBeDefined();
    expect(errors(labels, { ...base, size: { widthMm: 100, heightMm: 501 } })['size.heightMm']).toBeDefined();
    expect(errors(labels, { ...base, size: { widthMm: 100.5, heightMm: 70 } })['size.widthMm']).toBeDefined();
    expect(errors(labels, { ...base, size: { preset: 'a5' } }).size).toBeDefined();
  });

  it('quantity limits and steps', () => {
    expect(errors(labels, { ...base, qty: 0 }).qty).toBeDefined();
    expect(errors(labels, { ...base, qty: 50001 }).qty).toBeDefined();
    expect(errors(labels, { ...base, qty: 2.5 }).qty).toBeDefined();
    expect(errors(labels, { ...base, qty: Number.NaN }).qty).toBeDefined();
    const stepped: PricingProduct = { ...labels, qty: { min: 10, max: 100, step: 10, default: 10 } };
    expect(errors(stepped, { ...base, qty: 15 }).qty?.[0]).toMatch(/steps of 10/);
    expect(priceQuote(stepped, { ...base, qty: 20 }).ok).toBe(true);
  });

  it('unknown options, bad choices, wrong types', () => {
    expect(errors(labels, { ...base, options: { ...base.options, colour: 'red' } })['options.colour']).toBeDefined();
    expect(errors(labels, { ...base, options: { ...base.options, material: 'gold' } })['options.material']).toBeDefined();
    expect(errors(labels, { ...base, options: { ...base.options, material: 5 } })['options.material']).toBeDefined();
    expect(errors(labels, { ...base, options: { ...base.options, lam: 'yes' } })['options.lam']).toBeDefined();
  });

  it('an inactive answer cannot be chosen', () => {
    const p: PricingProduct = {
      ...labels,
      options: labels.options.map((o) =>
        o.key === 'material' ? { ...o, values: o.values.map((v) => (v.code === 'gloss' ? { ...v, active: false } : v)) } : o,
      ),
    };
    expect(errors(p, { ...base, options: { ...base.options, material: 'gloss' } })['options.material']).toBeDefined();
    expect(priceQuote(p, base).ok).toBe(true);
  });

  it('required choices must be answered; leaving them out uses the default; null means none', () => {
    expect(priceQuote(labels, { ...base, options: {} }).ok).toBe(true);
    expect(errors(labels, { ...base, options: { material: null } })['options.material']).toBeDefined();
  });

  it('numbers stay in range, text stays short', () => {
    const mtb = seedProduct('mtb-boards');
    expect(
      errors(mtb, { size: { preset: mtb.sizing.mode === 'preset' ? mtb.sizing.presets[0].code : '' }, qty: 5, options: { holes: 9 } })['options.holes'],
    ).toBeDefined();
    expect(errors(mtb, { qty: 5, options: { holes: 3.5 } })['options.holes']).toBeDefined();
    const text: PricingProduct = {
      ...labels,
      options: [
        {
          key: 'name',
          label: 'Name',
          type: 'text',
          help: '',
          required: true,
          minValue: null,
          maxValue: null,
          defaultValue: null,
          maxLength: 5,
          priceMode: 'unit',
          amount: 100,
          values: [],
        },
      ],
    };
    expect(errors(text, { qty: 1, options: { name: 'toolong' } })['options.name']).toBeDefined();
    expect(errors(text, { qty: 1, options: {} })['options.name']).toBeDefined();
    expect(ok(text, { qty: 1, options: { name: '  Asha ' } }).unitListPaise).toBe(720 + 100);
  });

  it('a price too large to hold is refused, not rounded wrong', () => {
    const huge: PricingProduct = { ...labels, basePaise: Number.MAX_SAFE_INTEGER - 5, qty: { min: 1, max: 1_000_000, step: 1, default: 1 } };
    const q = priceQuote(huge, { ...base, qty: 1000 });
    expect(q.ok).toBe(false);
  });
});

describe('the steps add up', () => {
  it('for many selections, subtotal and total match their parts', () => {
    for (const product of allSeedProducts().filter((p) => p.sizing.mode !== 'fixed' || true)) {
      for (const qty of [1, 7, 99, 100, 249, 250, 499, 500, 1234]) {
        const sel = { ...defaultSelection(product), qty };
        const q = priceQuote(product, sel);
        if (!q.ok) continue; // quantity outside this product's limits
        const add = (keys: (s: string) => boolean) => q.steps.filter((s) => s.kind === 'add' && keys(s.key)).reduce((t, s) => t + s.amountPaise, 0);
        // unit parts: size + multipliers + extras + discount = unit
        const unitParts = add((k) => k === 'size' || k === 'mult' || k.startsWith('unit:') || k.startsWith('area:') || k === 'discount');
        expect(unitParts, `${product.slug} ${qty} unit`).toBe(q.unitPaise);
        // money parts: line + per-order charges + minimum-order top-up = subtotal
        const money = add((k) => k === 'line' || k === 'setup' || k.startsWith('order:') || k.startsWith('size:') || k === 'min');
        expect(money, `${product.slug} ${qty} subtotal`).toBe(q.subtotalPaise);
        expect(q.subtotalPaise + q.taxPaise).toBe(q.totalPaise);
        expect(q.unitPaise * q.qty + q.orderChargesPaise).toBeLessThanOrEqual(q.subtotalPaise);
      }
    }
  });

  it('a bigger order never costs more per unit', () => {
    for (const product of allSeedProducts()) {
      let last = Infinity;
      for (const qty of [1, 50, 100, 250, 500, 1000]) {
        const q = priceQuote(product, { ...defaultSelection(product), qty });
        if (!q.ok) continue;
        expect(q.unitPaise).toBeLessThanOrEqual(last);
        last = q.unitPaise;
      }
    }
  });
});

describe('order snapshots and reorder', () => {
  it('saves everything needed to price again, and shows the difference after a price change', () => {
    const q = ok(labels, { ...base, options: { ...base.options, material: 'gloss' } });
    const snap = buildSnapshot(labels, q);
    expect(snap).toMatchObject({ v: 1, totalPaise: 224200, product: { slug: 'labels', version: 1 }, tierMinQty: 250 });
    // JSON round trip, the way it is stored
    const stored = JSON.parse(JSON.stringify(snap));
    const sameDay = ok(labels, selectionFromSnapshot(stored));
    expect(compareToSnapshot(stored, sameDay)).toEqual({ changed: false, unitDeltaPaise: 0, totalDeltaPaise: 0 });

    const dearer = ok({ ...labels, basePaise: 400 }, selectionFromSnapshot(stored));
    const diff = compareToSnapshot(stored, dearer);
    expect(diff.changed).toBe(true);
    expect(diff.unitDeltaPaise).toBeGreaterThan(0);
    expect(diff.totalDeltaPaise).toBe(dearer.totalPaise - 224200);
  });
});

describe('product checks (D41)', () => {
  it('every seeded product is safe to publish, drafts included', () => {
    for (const p of PRODUCTS) expect(checkProduct(fromSeed(p)), p.slug).toEqual([]);
  });

  it('every seeded product prices at its defaults', () => {
    for (const p of allSeedProducts()) expect(priceQuote(p, defaultSelection(p)).ok, p.slug).toBe(true);
  });

  const broken = (change: (p: PricingProduct) => PricingProduct) => checkProduct(change(structuredClone(labels)));

  it('finds a discount that shrinks as the order grows', () => {
    expect(
      broken((p) => ({
        ...p,
        tiers: [
          { minQty: 100, discountBp: 1500 },
          { minQty: 200, discountBp: 500 },
        ],
      })).join(' '),
    ).toMatch(/smaller than the one before/);
  });
  it('finds duplicate codes, two defaults and a missing default', () => {
    const withValues = (values: PricingProduct['options'][number]['values']) => (p: PricingProduct) => ({
      ...p,
      options: p.options.map((o) => (o.key === 'material' ? { ...o, values } : o)),
    });
    const v = (code: string, isDefault = false) => ({ code, label: code, priceMode: 'none' as const, amount: 0, isDefault, active: true });
    expect(broken(withValues([v('a', true), v('a')])).join(' ')).toMatch(/same|use the code/);
    expect(broken(withValues([v('a', true), v('b', true)])).join(' ')).toMatch(/more than one default/);
    expect(broken(withValues([v('a'), v('b')])).join(' ')).toMatch(/one answer must be the default/);
    expect(broken(withValues([])).join(' ')).toMatch(/at least one available answer/);
  });
  it('finds bad sizing, quantities and money', () => {
    expect(broken((p) => ({ ...p, sizing: { ...(p.sizing as Extract<PricingProduct['sizing'], { mode: 'free' }>), defaultWidthMm: 5 } })).join(' ')).toMatch(
      /default size/,
    );
    expect(broken((p) => ({ ...p, qty: { ...p.qty, default: 0 } })).join(' ')).toMatch(/default quantity/);
    expect(broken((p) => ({ ...p, basePaise: -1 })).join(' ')).toMatch(/Base price/);
    expect(broken((p) => ({ ...p, tax: { ...p.tax, rateBp: 20000 } })).join(' ')).toMatch(/tax rate/);
  });
  it('refuses a preset that multiplies the price', () => {
    const numbers = seedProduct('numbers');
    const p: PricingProduct = {
      ...numbers,
      sizing: { mode: 'preset', presets: [{ code: 'x', label: 'X', widthMm: 10, heightMm: 10, priceMode: 'mult', amount: 12000, isDefault: true }] },
    };
    expect(checkProduct(p).join(' ')).toMatch(/cannot multiply/);
    expect(errors(p, { qty: p.qty.default })._?.[0]).toMatch(/not set up correctly/);
  });
  it('allows per-unit savings (the A6 bib is cheaper than A5) but only per-unit ones', () => {
    const numbers = seedProduct('numbers');
    const a5 = ok(numbers, { size: { preset: 'a5' }, qty: 100 });
    const a6 = ok(numbers, { size: { preset: 'a6' }, qty: 100 });
    expect(a6.unitListPaise).toBe(a5.unitListPaise - 600);
    const area: PricingProduct = { ...labels, options: labels.options.map((o) => (o.key === 'lam' ? { ...o, amount: -100 } : o)) };
    expect(checkProduct(area).join(' ')).toMatch(/only a per-unit price can be negative/);
  });
  it('refuses savings that could take a unit below zero', () => {
    const greedy: PricingProduct = {
      ...labels,
      basePaise: 100,
      areaRatePaise: 0,
      options: [
        {
          key: 'deal',
          label: 'Deal',
          type: 'toggle',
          help: '',
          required: false,
          minValue: null,
          maxValue: null,
          defaultValue: 0,
          maxLength: null,
          priceMode: 'unit',
          amount: -500,
          values: [],
        },
      ],
    };
    expect(checkProduct(greedy).join(' ')).toMatch(/savings can add up/);
    // and the engine will not charge a negative unit even if such a product slipped through
    expect(errors(greedy, { qty: 10, options: { deal: true } })._?.[0]).toMatch(/not set up correctly/);
  });
  it('allows a required file or text option by giving the check a stand-in', () => {
    const p: PricingProduct = {
      ...labels,
      options: [
        ...labels.options,
        {
          key: 'csv',
          label: 'Data file',
          type: 'file',
          help: '',
          required: true,
          minValue: null,
          maxValue: null,
          defaultValue: null,
          maxLength: null,
          priceMode: 'order',
          amount: 25000,
          values: [],
        },
      ],
    };
    expect(checkProduct(p)).toEqual([]);
  });
});
