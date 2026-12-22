import { describe, expect, it } from 'vitest';
import type { PricingProduct } from '@/lib/pricing';
import { selectionFromParams, selectionToParams } from './shop-url';

const free: PricingProduct = {
  id: 'p',
  slug: 'labels',
  name: 'Labels',
  version: 1,
  sizing: { mode: 'free', minWidthMm: 20, minHeightMm: 20, maxWidthMm: 500, maxHeightMm: 500, defaultWidthMm: 100, defaultHeightMm: 70, allowSwap: true },
  basePaise: 100,
  areaRatePaise: 0,
  setupPaise: 0,
  minOrderPaise: 0,
  qty: { min: 10, max: 5000, step: 1, default: 250 },
  tiers: [],
  options: [
    {
      key: 'material',
      label: 'Material',
      type: 'choice',
      help: '',
      required: true,
      minValue: null,
      maxValue: null,
      defaultValue: null,
      maxLength: null,
      priceMode: 'none',
      amount: 0,
      values: [
        { code: 'matt', label: 'Matt', priceMode: 'none', amount: 0, isDefault: true, active: true },
        { code: 'gloss', label: 'Gloss', priceMode: 'none', amount: 0, isDefault: false, active: true },
      ],
    },
    {
      key: 'lam',
      label: 'Lamination',
      type: 'toggle',
      help: '',
      required: false,
      minValue: null,
      maxValue: null,
      defaultValue: null,
      maxLength: null,
      priceMode: 'unit',
      amount: 100,
      values: [],
    },
  ],
  tax: { label: 'GST', rateBp: 1800 },
};

describe('selectionFromParams', () => {
  it('reads size, quantity and options from a link', () => {
    const sel = selectionFromParams(free, { size: '120x80', qty: '500', 'o.material': 'gloss', 'o.lam': '1' });
    expect(sel.size).toEqual({ widthMm: 120, heightMm: 80 });
    expect(sel.qty).toBe(500);
    expect(sel.options).toMatchObject({ material: 'gloss', lam: true });
  });

  it('ignores anything that does not fit the product', () => {
    const sel = selectionFromParams(free, { size: '9000x80', qty: '1', 'o.material': 'gold', 'o.nothing': 'x' });
    expect(sel.size).toEqual({ widthMm: 100, heightMm: 70 });
    expect(sel.qty).toBe(250);
    expect(sel.options?.material).toBe('matt');
    expect(sel.options).not.toHaveProperty('nothing');
  });

  it('takes the first of a repeated parameter and survives junk', () => {
    expect(selectionFromParams(free, { qty: ['300', '400'] }).qty).toBe(300);
    expect(selectionFromParams(free, { qty: 'abc', size: '<script>' }).qty).toBe(250);
  });

  it('round-trips through a link', () => {
    const sel = selectionFromParams(free, { size: '120x80', qty: '500', 'o.material': 'gloss', 'o.lam': '1' });
    const again = selectionFromParams(free, selectionToParams(sel));
    expect(again).toEqual(sel);
  });
});
