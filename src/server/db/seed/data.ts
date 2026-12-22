// Seed data: the agreed product model (Plans/01-Product-Model.md) in database shape.
// Money in paise; discounts and multipliers in basis points; lengths in mm.

type PriceMode = 'none' | 'unit' | 'area' | 'mult' | 'order';
export type SeedValue = { code: string; label: string; priceMode?: PriceMode; amount?: number; isDefault?: boolean };
export type SeedOption = {
  key: string;
  label: string;
  type: 'choice' | 'toggle' | 'text' | 'number' | 'file';
  help?: string;
  required?: boolean;
  priceMode?: PriceMode;
  amount?: number;
  minValue?: number;
  maxValue?: number;
  defaultValue?: number;
  maxLength?: number;
  values?: SeedValue[];
};
export type SeedPreset = { code: string; label: string; widthMm: number; heightMm: number; priceMode?: PriceMode; amount?: number; isDefault?: boolean };
export type SeedPlaceholder = {
  key: string;
  label: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  font: string;
  weight: number;
  sizePt: number;
  minPt: number;
  maxPt: number;
  colour: string;
  csvColumn?: string;
};
export type SeedTemplate = {
  slug: string;
  name: string;
  widthMm: number;
  heightMm: number;
  shape: 'rect' | 'round' | 'oval';
  cornerMm?: number;
  /** fixed artwork the customer cannot move: a background colour and shapes, in the shared scene format */
  art?: { backgroundColour: string; shapes: SeedShape[] };
  placeholders: SeedPlaceholder[];
};
export type SeedShape = {
  id: string;
  kind: 'shape';
  form: 'rect' | 'ellipse' | 'line';
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  locked: boolean;
  fill: string | null;
  stroke: string | null;
  strokeMm: number;
};
export type SeedProduct = {
  slug: string;
  division: string;
  name: string;
  summary: string;
  status: 'draft' | 'live';
  artKey: string;
  sizing:
    | { mode: 'free'; min: [number, number]; max: [number, number]; def: [number, number]; allowSwap: boolean }
    | { mode: 'preset'; presets: SeedPreset[] }
    | { mode: 'fixed'; width: number; height: number };
  print: { bleedMm: number; safeMm: number; dpi: number; designer: boolean; upload: boolean; csv: boolean };
  price: { basePaise: number; areaRatePaise: number; setupPaise: number; minOrderPaise: number };
  qty: { min: number; max: number; step: number; def: number };
  tiers: [minQty: number, discountBp: number][];
  options: SeedOption[];
  templates: SeedTemplate[];
};

const rupees = (r: number) => Math.round(r * 100);
const v = (code: string, label: string, priceMode: PriceMode = 'none', amount = 0, isDefault = false): SeedValue => ({
  code,
  label,
  priceMode,
  amount,
  isDefault,
});
const print = (csv = false, bleedMm = 3) => ({ bleedMm, safeMm: 5, dpi: 300, designer: true, upload: true, csv });
// a text placeholder centred at (cx, cy) as fractions of the trim box
const ph = (
  t: { w: number; h: number },
  key: string,
  label: string,
  text: string,
  cx: number,
  cy: number,
  sizePt: number,
  // `w` here is the box width as a fraction of the template, not millimetres, so it is taken out of the overrides
  { w: widthFraction = 0.8, ...o }: Partial<SeedPlaceholder> = {},
): SeedPlaceholder => {
  const w = Math.round(t.w * widthFraction),
    h = Math.round(Math.max(sizePt * 0.45, 6));
  return {
    key,
    label,
    text,
    x: Math.round(t.w * cx - w / 2),
    y: Math.round(t.h * cy - h / 2),
    w,
    h,
    font: 'Jost',
    weight: 600,
    sizePt,
    minPt: Math.max(4, Math.round(sizePt * 0.4)),
    maxPt: Math.round(sizePt * 1.5),
    colour: '#171E2F',
    ...o,
  };
};

// a locked shape placed by fractions of the trim box, like the placeholders
const shape = (
  t: { w: number; h: number },
  id: string,
  form: SeedShape['form'],
  fx: number,
  fy: number,
  fw: number,
  fh: number,
  o: { fill?: string | null; stroke?: string | null; strokeMm?: number } = {},
): SeedShape => ({
  id,
  kind: 'shape',
  form,
  xMm: +(t.w * fx).toFixed(1),
  yMm: +(t.h * fy).toFixed(1),
  widthMm: +(t.w * fw).toFixed(1),
  heightMm: +(t.h * fh).toFixed(1),
  rotationDeg: 0,
  locked: true,
  fill: o.fill ?? null,
  stroke: o.stroke ?? null,
  strokeMm: o.strokeMm ?? 0,
});

export const DIVISIONS = [
  { slug: 'labels', name: 'Labels and stickers', icon: 'sticker', summary: 'Die-cut and roll labels in vinyl, paper and film.' },
  { slug: 'numbers', name: 'Race and event numbers', icon: 'hash', summary: 'Bibs for runs, rides and events, personalised from a CSV.' },
  { slug: 'mtb', name: 'MTB boards', icon: 'bike', summary: 'Weatherproof number plates for mountain bike events.' },
  { slug: 'stamps', name: 'Stamps', icon: 'stamp', summary: 'Self-inking and wood-mounted rubber stamps.' },
  { slug: 'trophies', name: 'Trophies', icon: 'trophy', summary: 'Cups and awards with engraved and printed plates.' },
  { slug: 'laser', name: 'Laser-cut work', icon: 'scan-line', summary: 'Plaques, signs and shapes cut and engraved to size.' },
];

export const TAX_CLASSES = [
  { name: 'GST 18%', label: 'GST', rateBp: 1800, isDefault: true },
  { name: 'GST 12%', label: 'GST', rateBp: 1200 },
  { name: 'GST 5%', label: 'GST', rateBp: 500 },
  { name: 'No tax', label: 'Tax', rateBp: 0 },
];

const bib = { w: 210, h: 150 };
const honey = { w: 100, h: 70 };
const bottle = { w: 200, h: 80 };
const plate = { w: 240, h: 200 };
const paid = { w: 60, h: 40 };
const cup = { w: 120, h: 150 };
const plaque = { w: 150, h: 150 };

export const PRODUCTS: SeedProduct[] = [
  {
    slug: 'labels',
    division: 'labels',
    name: 'Labels and stickers',
    status: 'live',
    artKey: 'labels',
    summary: 'Die-cut vinyl or paper labels, any size from 20 to 500 mm.',
    sizing: { mode: 'free', min: [20, 20], max: [500, 500], def: [100, 70], allowSwap: true },
    print: print(),
    price: { basePaise: rupees(3), areaRatePaise: rupees(600), setupPaise: 0, minOrderPaise: rupees(300) },
    qty: { min: 1, max: 50000, step: 1, def: 250 },
    tiers: [
      [100, 700],
      [250, 1200],
      [500, 1800],
    ],
    options: [
      {
        key: 'material',
        label: 'Material',
        type: 'choice',
        required: true,
        values: [
          v('matt', 'Matt vinyl', 'mult', 10000, true),
          v('gloss', 'Gloss vinyl', 'mult', 12000),
          v('kraft', 'Kraft paper', 'mult', 8000),
          v('clear', 'Clear film', 'mult', 15000),
        ],
      },
      {
        key: 'shape',
        label: 'Shape',
        type: 'choice',
        required: true,
        help: 'Custom shapes need a cutting die, made once per order.',
        values: [v('rect', 'Rounded rectangle', 'none', 0, true), v('round', 'Circle or oval'), v('die', 'Custom die-cut', 'order', rupees(300))],
      },
      { key: 'lam', label: 'Matt lamination', type: 'toggle', help: 'Protects against water and scuffs.', priceMode: 'area', amount: rupees(200) },
    ],
    templates: [
      {
        slug: 'round-jar',
        name: 'Round jar label',
        widthMm: honey.w,
        heightMm: honey.h,
        shape: 'oval',
        art: {
          backgroundColour: '#F5C400',
          shapes: [
            shape(honey, 'ring', 'ellipse', 0.06, 0.08, 0.88, 0.84, { stroke: '#FFFFFF', strokeMm: 1.2 }),
            shape(honey, 'smile', 'rect', 0.38, 0.8, 0.24, 0.025, { fill: '#171E2F' }),
          ],
        },
        placeholders: [ph(honey, 'brand', 'Brand name', 'HILLSIDE', 0.5, 0.45, 20), ph(honey, 'flavour', 'Flavour', 'wild honey', 0.5, 0.64, 14)],
      },
      {
        slug: 'bottle-wrap',
        name: 'Bottle wrap label',
        widthMm: bottle.w,
        heightMm: bottle.h,
        shape: 'rect',
        cornerMm: 3,
        art: {
          backgroundColour: '#F5C400',
          shapes: [
            shape(bottle, 'rule', 'rect', 0.1, 0.64, 0.8, 0.012, { fill: '#171E2F' }),
            shape(bottle, 'frame', 'rect', 0.04, 0.08, 0.92, 0.84, { stroke: '#171E2F', strokeMm: 0.6 }),
          ],
        },
        placeholders: [ph(bottle, 'brand', 'Brand name', 'HILLSIDE', 0.5, 0.52, 28), ph(bottle, 'line2', 'Line two', 'cold pressed oil', 0.5, 0.76, 12)],
      },
    ],
  },
  {
    slug: 'numbers',
    division: 'numbers',
    name: 'Race and event numbers',
    status: 'live',
    artKey: 'numbers',
    summary: 'Tear-proof bibs, one design per rider from your CSV.',
    sizing: {
      mode: 'preset',
      presets: [
        { code: 'a5', label: 'A5', widthMm: 210, heightMm: 150, isDefault: true },
        { code: 'a6', label: 'A6', widthMm: 148, heightMm: 105, priceMode: 'unit', amount: rupees(-6) },
      ],
    },
    print: print(true),
    price: { basePaise: rupees(22), areaRatePaise: 0, setupPaise: 0, minOrderPaise: rupees(500) },
    qty: { min: 10, max: 20000, step: 1, def: 300 },
    tiers: [
      [100, 700],
      [250, 1200],
      [500, 1800],
    ],
    options: [
      {
        key: 'material',
        label: 'Material',
        type: 'choice',
        required: true,
        values: [v('synthetic', 'Tear-proof synthetic', 'none', 0, true), v('paper', 'Paper, 170 gsm', 'unit', rupees(-5))],
      },
      { key: 'pins', label: 'Safety pins, 4 per bib', type: 'toggle', priceMode: 'unit', amount: rupees(3) },
      {
        key: 'riders',
        label: 'Rider list (CSV)',
        type: 'file',
        help: 'One bib per row: number, name. Leave empty for plain numbers.',
        priceMode: 'order',
        amount: rupees(250),
      },
    ],
    templates: [
      {
        slug: 'trail-bib',
        name: 'Trail run bib',
        widthMm: bib.w,
        heightMm: bib.h,
        shape: 'rect',
        cornerMm: 4,
        art: {
          backgroundColour: '#FFFFFF',
          shapes: [
            shape(bib, 'band', 'rect', 0, 0, 1, 0.2, { fill: '#C40F5E' }),
            shape(bib, 'hole-a', 'ellipse', 0.04, 0.3, 0.04, 0.056, { stroke: '#A9AFBC', strokeMm: 0.6 }),
            shape(bib, 'hole-b', 'ellipse', 0.92, 0.3, 0.04, 0.056, { stroke: '#A9AFBC', strokeMm: 0.6 }),
            shape(bib, 'hole-c', 'ellipse', 0.04, 0.88, 0.04, 0.056, { stroke: '#A9AFBC', strokeMm: 0.6 }),
            shape(bib, 'hole-d', 'ellipse', 0.92, 0.88, 0.04, 0.056, { stroke: '#A9AFBC', strokeMm: 0.6 }),
          ],
        },
        placeholders: [
          ph(bib, 'event', 'Event name', 'Coast Trail Run 2027', 0.5, 0.12, 16, { colour: '#FFFFFF' }),
          ph(bib, 'number', 'Race number', '1047', 0.5, 0.58, 72, { font: 'Barlow Condensed', weight: 800, csvColumn: 'number' }),
          ph(bib, 'name', 'Rider name', 'Ananya R.', 0.5, 0.86, 16, { w: 0.7, font: 'IBM Plex Sans', csvColumn: 'name' }),
        ],
      },
    ],
  },
  {
    slug: 'mtb-boards',
    division: 'mtb',
    name: 'MTB boards',
    status: 'live',
    artKey: 'mtb',
    summary: 'Weatherproof number plates with drilled mounting holes.',
    sizing: {
      mode: 'preset',
      presets: [
        { code: 'uci', label: 'UCI', widthMm: 240, heightMm: 200, isDefault: true },
        { code: 'large', label: 'Large', widthMm: 280, heightMm: 220, priceMode: 'unit', amount: rupees(40) },
      ],
    },
    print: print(true),
    price: { basePaise: rupees(140), areaRatePaise: 0, setupPaise: 0, minOrderPaise: rupees(1000) },
    qty: { min: 5, max: 5000, step: 1, def: 40 },
    tiers: [
      [50, 500],
      [100, 1000],
    ],
    options: [
      { key: 'finish', label: 'Finish', type: 'choice', required: true, values: [v('matt', 'Matt', 'none', 0, true), v('gloss', 'Gloss', 'unit', rupees(10))] },
      { key: 'holes', label: 'Mounting holes', type: 'number', help: 'Drilled at the top edge.', minValue: 2, maxValue: 6, defaultValue: 4 },
      { key: 'riders', label: 'Rider list (CSV)', type: 'file', help: 'One plate per row: number, name.', priceMode: 'order', amount: rupees(250) },
    ],
    templates: [
      {
        slug: 'enduro-plate',
        name: 'Enduro plate',
        widthMm: plate.w,
        heightMm: plate.h,
        shape: 'rect',
        cornerMm: 12,
        art: {
          backgroundColour: '#F5C400',
          shapes: [
            shape(plate, 'rim', 'rect', 0.03, 0.03, 0.94, 0.94, { stroke: '#171E2F', strokeMm: 3 }),
            shape(plate, 'bar', 'rect', 0.12, 0.34, 0.76, 0.012, { fill: '#171E2F' }),
          ],
        },
        placeholders: [
          ph(plate, 'event', 'Event name', 'Ridge Enduro', 0.5, 0.22, 16),
          ph(plate, 'number', 'Race number', '27', 0.5, 0.66, 90, { font: 'Barlow Condensed', weight: 800, csvColumn: 'number' }),
        ],
      },
    ],
  },
  {
    slug: 'stamps',
    division: 'stamps',
    name: 'Stamps',
    status: 'live',
    artKey: 'stamps',
    summary: 'Self-inking or wood-mounted rubber stamps.',
    sizing: {
      mode: 'preset',
      presets: [
        { code: 's38', label: 'Small', widthMm: 38, heightMm: 14, isDefault: true },
        { code: 's47', label: 'Medium', widthMm: 47, heightMm: 18, priceMode: 'unit', amount: rupees(40) },
        { code: 's60', label: 'Large', widthMm: 60, heightMm: 40, priceMode: 'unit', amount: rupees(80) },
      ],
    },
    print: print(false, 0),
    price: { basePaise: rupees(260), areaRatePaise: 0, setupPaise: 0, minOrderPaise: 0 },
    qty: { min: 1, max: 500, step: 1, def: 1 },
    tiers: [
      [10, 500],
      [50, 1000],
    ],
    options: [
      {
        key: 'mount',
        label: 'Mount',
        type: 'choice',
        required: true,
        values: [v('ink', 'Self-inking', 'none', 0, true), v('wood', 'Wood mount', 'unit', rupees(-80))],
      },
      { key: 'ink', label: 'Ink colour', type: 'choice', required: true, values: [v('black', 'Black', 'none', 0, true), v('blue', 'Blue'), v('red', 'Red')] },
    ],
    templates: [
      {
        slug: 'paid-stamp',
        name: 'Paid stamp',
        widthMm: paid.w,
        heightMm: paid.h,
        shape: 'rect',
        cornerMm: 2,
        art: { backgroundColour: '#FFFFFF', shapes: [shape(paid, 'frame', 'rect', 0.03, 0.06, 0.94, 0.88, { stroke: '#C40F5E', strokeMm: 0.8 })] },
        placeholders: [
          ph(paid, 'text', 'Stamp text', 'PAID IN FULL', 0.5, 0.5, 12, { colour: '#C40F5E' }),
          ph(paid, 'line2', 'Small line', 'Hillside Stores', 0.5, 0.78, 6, { colour: '#C40F5E' }),
        ],
      },
    ],
  },
  {
    slug: 'trophies',
    division: 'trophies',
    name: 'Trophies',
    status: 'live',
    artKey: 'trophies',
    summary: 'Cups with an engraved and printed plate.',
    sizing: {
      mode: 'preset',
      presets: [
        { code: 'h150', label: '150 mm tall', widthMm: 120, heightMm: 150, isDefault: true },
        { code: 'h180', label: '180 mm tall', widthMm: 120, heightMm: 180, priceMode: 'unit', amount: rupees(120) },
        { code: 'h240', label: '240 mm tall', widthMm: 140, heightMm: 240, priceMode: 'unit', amount: rupees(300) },
      ],
    },
    print: print(),
    price: { basePaise: rupees(450), areaRatePaise: 0, setupPaise: 0, minOrderPaise: 0 },
    qty: { min: 1, max: 1000, step: 1, def: 12 },
    tiers: [
      [10, 500],
      [25, 1000],
    ],
    options: [
      {
        key: 'finish',
        label: 'Finish',
        type: 'choice',
        required: true,
        values: [v('gold', 'Gold', 'none', 0, true), v('silver', 'Silver'), v('bronze', 'Bronze')],
      },
      {
        key: 'engrave',
        label: 'Engraving on the base',
        type: 'text',
        help: 'Up to 60 characters. Leave empty for none.',
        maxLength: 60,
        priceMode: 'unit',
        amount: rupees(60),
      },
    ],
    templates: [
      {
        slug: 'cup-plate',
        name: 'Cup plate',
        widthMm: cup.w,
        heightMm: cup.h,
        shape: 'rect',
        cornerMm: 3,
        art: {
          backgroundColour: '#171E2F',
          shapes: [
            shape(cup, 'frame', 'rect', 0.06, 0.04, 0.88, 0.92, { stroke: '#F5C400', strokeMm: 0.8 }),
            shape(cup, 'rule', 'rect', 0.2, 0.44, 0.6, 0.006, { fill: '#F5C400' }),
          ],
        },
        placeholders: [
          ph(cup, 'title', 'Award title', 'Champion', 0.5, 0.36, 18, { colour: '#F5C400' }),
          ph(cup, 'winner', 'Winner', 'Ananya Rao', 0.5, 0.52, 12, { colour: '#FFFFFF' }),
          ph(cup, 'year', 'Year', '2027', 0.5, 0.7, 16, { colour: '#FFFFFF', font: 'Barlow Condensed', weight: 800 }),
        ],
      },
    ],
  },
  {
    slug: 'laser-cut',
    division: 'laser',
    name: 'Laser-cut work',
    status: 'live',
    artKey: 'laser',
    summary: 'Plaques, signs and shapes cut and engraved to size.',
    sizing: { mode: 'free', min: [20, 20], max: [600, 600], def: [150, 150], allowSwap: false },
    print: print(false, 0),
    price: { basePaise: rupees(45), areaRatePaise: rupees(2000), setupPaise: 0, minOrderPaise: rupees(200) },
    qty: { min: 1, max: 2000, step: 1, def: 1 },
    tiers: [
      [25, 500],
      [100, 1000],
    ],
    options: [
      {
        key: 'material',
        label: 'Material',
        type: 'choice',
        required: true,
        values: [v('birch', 'Birch ply', 'mult', 10000, true), v('walnut', 'Walnut', 'mult', 16000), v('acrylic', 'Acrylic', 'mult', 13000)],
      },
      { key: 'thick', label: 'Thickness', type: 'choice', required: true, values: [v('t3', '3 mm', 'none', 0, true), v('t6', '6 mm', 'unit', rupees(40))] },
      { key: 'back', label: 'Engrave the back too', type: 'toggle', priceMode: 'unit', amount: rupees(25) },
    ],
    templates: [
      {
        slug: 'name-plaque',
        name: 'Name plaque',
        widthMm: plaque.w,
        heightMm: plaque.h,
        shape: 'round',
        art: {
          backgroundColour: '#D9A86B',
          shapes: [
            shape(plaque, 'ring', 'ellipse', 0.05, 0.05, 0.9, 0.9, { stroke: '#5B3A1C', strokeMm: 1.2 }),
            shape(plaque, 'peak', 'line', 0.3, 0.2, 0.4, 0.2, { stroke: '#5B3A1C', strokeMm: 1 }),
          ],
        },
        placeholders: [
          ph(plaque, 'family', 'Family name', 'The Verma cabin', 0.5, 0.56, 16, { colour: '#5B3A1C' }),
          ph(plaque, 'since', 'Since', 'since 2014', 0.5, 0.7, 10, { colour: '#5B3A1C' }),
        ],
      },
    ],
  },
  {
    // a second product in one division, still a draft: shows a division can hold several
    slug: 'acrylic-keyrings',
    division: 'laser',
    name: 'Acrylic keyrings',
    status: 'draft',
    artKey: 'laser',
    summary: 'Cut acrylic keyrings with a printed face.',
    sizing: {
      mode: 'preset',
      presets: [
        { code: 'k40', label: 'Square', widthMm: 40, heightMm: 40, isDefault: true },
        { code: 'k50', label: 'Tag', widthMm: 50, heightMm: 30 },
      ],
    },
    print: print(),
    price: { basePaise: rupees(35), areaRatePaise: 0, setupPaise: 0, minOrderPaise: rupees(500) },
    qty: { min: 25, max: 5000, step: 25, def: 50 },
    tiers: [
      [100, 1000],
      [500, 2000],
    ],
    options: [
      {
        key: 'colour',
        label: 'Acrylic',
        type: 'choice',
        required: true,
        values: [v('clear', 'Clear', 'none', 0, true), v('frost', 'Frosted', 'unit', rupees(4))],
      },
    ],
    templates: [],
  },
];

export const SETTINGS_LISTS = [
  { key: 'materials', name: 'Materials', items: ['Matt vinyl', 'Gloss vinyl', 'Kraft paper', 'Clear film', 'Birch ply', 'Walnut', 'Acrylic'] },
  { key: 'ink-colours', name: 'Ink colours', items: ['Black', 'Blue', 'Red', 'Green'] },
  { key: 'finishes', name: 'Finishes', items: ['Matt', 'Gloss', 'Gold', 'Silver', 'Bronze'] },
];

export const SETTINGS: Record<string, unknown> = {
  delivery: { mode: 'free' }, // D24
  business: { name: 'PressHouse', supportEmail: 'help@example.com', gstin: null, invoiceAddress: '' },
};
