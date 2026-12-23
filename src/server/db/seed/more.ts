// The rest of the seed catalogue: more products in every division, extra configurations and extra templates.
// Prices are illustrative, like the first ones; staff change them in the admin console.
import { ph, print, rupees, v, type SeedOption, type SeedPlaceholder, type SeedProduct, type SeedTemplate } from './kit';

type Size = { w: number; h: number };
type Text = [key: string, label: string, text: string, cx: number, cy: number, sizePt: number, extra?: Partial<SeedPlaceholder>];

/** One template: its artwork is the drawing with the same slug in art.ts. */
const tpl = (slug: string, name: string, size: Size, texts: Text[], o: Partial<Pick<SeedTemplate, 'shape' | 'cornerMm'>> = {}): SeedTemplate => ({
  slug,
  name,
  widthMm: size.w,
  heightMm: size.h,
  shape: o.shape ?? 'rect',
  cornerMm: o.cornerMm,
  placeholders: texts.map(([key, label, text, cx, cy, sizePt, extra]) => ph(size, key, label, text, cx, cy, sizePt, extra)),
});

const choice = (key: string, label: string, values: [code: string, label: string, extraRupees?: number][], help?: string): SeedOption => ({
  key,
  label,
  type: 'choice',
  required: true,
  help,
  values: values.map(([code, text, extra], i) => v(code, text, extra ? 'unit' : 'none', extra ? rupees(extra) : 0, i === 0)),
});
const toggle = (key: string, label: string, amount: number, mode: 'unit' | 'order' | 'area' = 'unit', help?: string): SeedOption => ({
  key,
  label,
  type: 'toggle',
  help,
  priceMode: mode,
  amount: rupees(amount),
});
const express = toggle('express', 'Express production', 350, 'order', 'Made 3 working days sooner.');
const proofCall = toggle('proofhelp', 'Designer help with the artwork', 250, 'order', 'We tidy the layout and send a proof.');
const csvList = (unit: string): SeedOption => ({
  key: 'riders',
  label: 'Name list (CSV)',
  type: 'file',
  help: `One ${unit} per row: number, name.`,
  priceMode: 'order',
  amount: rupees(250),
});

const preset = (code: string, label: string, widthMm: number, heightMm: number, extra = 0, isDefault = false) => ({
  code,
  label,
  widthMm,
  heightMm,
  isDefault,
  ...(extra ? { priceMode: 'unit' as const, amount: rupees(extra) } : {}),
});

const flat = (basePaise: number, minOrder = 0) => ({ basePaise: rupees(basePaise), areaRatePaise: 0, setupPaise: 0, minOrderPaise: rupees(minOrder) });
const tiers = (...t: [number, number][]) => t.map(([q, percent]) => [q, percent * 100] as [number, number]);

const white = { colour: '#FFFFFF' };
const serif = { font: 'Playfair Display', weight: 700 };
const script = { font: 'Pacifico', weight: 400 };
const condensed = { font: 'Barlow Condensed', weight: 800 };
const round = { font: 'Nunito', weight: 700 };

/* ---------- more configurations for the first products ---------- */

export const EXTRA_OPTIONS: Record<string, SeedOption[]> = {
  labels: [
    choice('adhesive', 'Adhesive', [
      ['permanent', 'Permanent'],
      ['removable', 'Removable', 0.5],
      ['freezer', 'Freezer safe', 1],
    ]),
    choice('pack', 'Supplied as', [
      ['sheet', 'Sheets'],
      ['roll', 'On a roll', 0.25],
      ['single', 'Cut singly', 0.4],
    ]),
    express,
  ],
  numbers: [toggle('chip', 'Timing-chip strip on the back', 8), toggle('sponsor', 'Sponsor strip along the bottom', 1.5), express],
  'mtb-boards': [
    choice('thick', 'Plate thickness', [
      ['t08', '0.8 mm'],
      ['t12', '1.2 mm', 20],
    ]),
    toggle('ties', 'Cable ties, 4 per plate', 6),
    express,
  ],
  stamps: [toggle('case', 'Storage case', 60), toggle('refill', 'Spare ink pad', 90), proofCall],
  trophies: [
    choice('base', 'Base', [
      ['wood', 'Wood'],
      ['marble', 'Marble', 150],
      ['acrylic', 'Acrylic', 80],
    ]),
    toggle('box', 'Gift box', 90),
    express,
  ],
  'laser-cut': [
    choice('finish', 'Finish', [
      ['raw', 'Natural'],
      ['oil', 'Oiled', 40],
      ['varnish', 'Matt varnish', 60],
    ]),
    toggle('hang', 'Hanging hole and cord', 20),
    express,
  ],
  'acrylic-keyrings': [
    choice('ring', 'Ring', [
      ['split', 'Split ring'],
      ['lobster', 'Lobster clasp', 5],
      ['strap', 'Phone strap', 8],
    ]),
    toggle('double', 'Print both sides', 12),
    express,
  ],
};

/* ---------- more templates for the first products ---------- */

export const EXTRA_TEMPLATES: Record<string, SeedTemplate[]> = {
  labels: [
    tpl('coffee-bag', 'Coffee bag label', { w: 90, h: 110 }, [
      ['brand', 'Roaster', 'Monsoon Roast', 0.5, 0.45, 17, serif],
      ['origin', 'Origin', 'CHIKMAGALUR ARABICA', 0.5, 0.57, 8, { w: 0.62 }],
      ['weight', 'Weight', '250 g whole bean', 0.5, 0.66, 8, { w: 0.55 }],
    ]),
  ],
  numbers: [
    tpl(
      'night-run',
      'Night run bib',
      { w: 210, h: 150 },
      [
        ['event', 'Event name', 'MIDNIGHT 10K', 0.5, 0.13, 28, { ...white, ...condensed }],
        ['number', 'Race number', '2048', 0.5, 0.56, 150, { ...condensed, colour: '#240046', csvColumn: 'number' }],
        ['name', 'Rider name', 'Rohan M.', 0.5, 0.86, 18, { ...white, w: 0.7, csvColumn: 'name' }],
      ],
      { cornerMm: 4 },
    ),
  ],
  'mtb-boards': [
    tpl(
      'xc-plate',
      'Cross-country plate',
      { w: 240, h: 200 },
      [
        ['event', 'Event name', 'NILGIRI XC CUP', 0.5, 0.1, 28, { ...white, ...condensed }],
        ['number', 'Race number', '114', 0.5, 0.52, 230, { ...condensed, colour: '#073B4C', csvColumn: 'number' }],
      ],
      { cornerMm: 14 },
    ),
  ],
  'acrylic-keyrings': [
    tpl('sunset-keyring', 'Sunset keyring', { w: 40, h: 40 }, [['name', 'Name', 'Goa 2027', 0.5, 0.78, 9, { ...script, ...white, w: 0.75 }]], { cornerMm: 5 }),
    tpl('paw-keyring', 'Pet tag keyring', { w: 40, h: 40 }, [['name', 'Pet name', 'BRUNO', 0.5, 0.74, 10, { ...round, w: 0.75, colour: '#8A1C4A' }]], {
      cornerMm: 8,
    }),
  ],
};

/* ---------- more products ---------- */

export const MORE_PRODUCTS: SeedProduct[] = [
  {
    slug: 'die-cut-stickers',
    division: 'labels',
    name: 'Die-cut stickers',
    status: 'live',
    artKey: 'sticker',
    summary: 'Weatherproof vinyl stickers cut to shape, from 30 to 300 mm.',
    sizing: { mode: 'free', min: [30, 30], max: [300, 300], def: [75, 75], allowSwap: true },
    print: print(),
    price: { basePaise: rupees(4), areaRatePaise: rupees(900), setupPaise: 0, minOrderPaise: rupees(250) },
    qty: { min: 10, max: 20000, step: 1, def: 100 },
    tiers: tiers([50, 5], [100, 10], [500, 20]),
    options: [
      choice('vinyl', 'Vinyl', [
        ['white', 'White gloss'],
        ['matte', 'White matte', 0.5],
        ['holo', 'Holographic', 3],
        ['clear', 'Clear', 2],
      ]),
      choice('cut', 'Cut', [
        ['kiss', 'Kiss cut on backing'],
        ['die', 'Die cut to shape', 1],
      ]),
      toggle('uv', 'UV protective coat', 300, 'area'),
      express,
    ],
    templates: [
      tpl('mountain-sticker', 'Mountain sticker', { w: 75, h: 75 }, [['name', 'Place', 'SPITI', 0.5, 0.7, 20, { ...condensed, ...white, w: 0.65 }]], {
        shape: 'round',
      }),
      tpl('cactus-sticker', 'Cactus sticker', { w: 70, h: 90 }, [['line', 'Caption', 'Stay sharp', 0.5, 0.9, 14, { ...script, ...white }]], { cornerMm: 10 }),
    ],
  },
  {
    slug: 'bottle-labels',
    division: 'labels',
    name: 'Bottle labels',
    status: 'live',
    artKey: 'bottle',
    summary: 'Water-resistant wrap labels for juice, soda, kombucha and sauces.',
    sizing: { mode: 'preset', presets: [preset('b330', '330 ml bottle', 200, 90, 0, true), preset('b750', '750 ml bottle', 240, 110, 3)] },
    print: print(),
    price: flat(9, 500),
    qty: { min: 50, max: 50000, step: 10, def: 250 },
    tiers: tiers([250, 8], [500, 14], [2000, 22]),
    options: [
      choice('material', 'Material', [
        ['film', 'White film'],
        ['paper', 'Textured paper'],
        ['metal', 'Silver film', 2],
      ]),
      choice('lam', 'Lamination', [
        ['gloss', 'Gloss'],
        ['matt', 'Matt', 0.5],
        ['soft', 'Soft touch', 1.5],
      ]),
      toggle('batch', 'Batch and best-before box', 0.3),
      express,
    ],
    templates: [
      tpl('kombucha', 'Kombucha label', { w: 200, h: 90 }, [
        ['brand', 'Brand name', 'BOOCH', 0.5, 0.4, 36, { ...condensed, colour: '#0F6E6A', w: 0.44 }],
        ['flavour', 'Flavour', 'ginger lime', 0.5, 0.62, 18, { ...script, colour: '#E4572E', w: 0.44 }],
        ['size', 'Volume', '330 ml  ·  raw and unfiltered', 0.5, 0.77, 9, { w: 0.44, colour: '#0F6E6A' }],
      ]),
      tpl('craft-soda', 'Craft soda label', { w: 200, h: 90 }, [
        ['brand', 'Brand name', 'Fizz & Co', 0.5, 0.42, 30, { ...script, colour: '#A4133C', w: 0.42 }],
        ['flavour', 'Flavour', 'CHERRY CREAM SODA', 0.5, 0.64, 12, { ...condensed, colour: '#590D22', w: 0.4 }],
      ]),
    ],
  },
  {
    slug: 'sports-numbers',
    division: 'numbers',
    name: 'Athlete back numbers',
    status: 'live',
    artKey: 'jersey',
    summary: 'Cloth-feel numbers for track, football and hockey, pinned or heat-applied.',
    sizing: { mode: 'preset', presets: [preset('back', 'Back number', 240, 200, 0, true), preset('chest', 'Chest number', 200, 150, -8)] },
    print: print(true),
    price: flat(48, 600),
    qty: { min: 5, max: 5000, step: 1, def: 30 },
    tiers: tiers([50, 7], [200, 14]),
    options: [
      choice('fabric', 'Fabric', [
        ['poly', 'Polyester'],
        ['tyvek', 'Tyvek', -4],
        ['reflect', 'Reflective', 25],
      ]),
      choice('fix', 'Fixing', [
        ['pins', 'Safety pins'],
        ['heat', 'Heat applied', 12],
        ['velcro', 'Velcro', 18],
      ]),
      csvList('athlete'),
      express,
    ],
    templates: [
      tpl('sports-number', 'Track number', { w: 240, h: 200 }, [
        ['club', 'Club or event', 'ATHLETICS MEET 2027', 0.5, 0.91, 26, { ...condensed, ...white }],
        ['number', 'Number', '07', 0.5, 0.5, 270, { ...condensed, colour: '#03045E', csvColumn: 'number' }],
      ]),
    ],
  },
  {
    slug: 'event-wristbands',
    division: 'numbers',
    name: 'Event wristbands',
    status: 'live',
    artKey: 'wristband',
    summary: 'Tear-proof wristbands for festivals, conferences and ticketed entry.',
    sizing: { mode: 'preset', presets: [preset('std', 'Standard 25 mm', 250, 25, 0, true), preset('wide', 'Wide 35 mm', 250, 35, 2)] },
    print: print(true, 0),
    price: flat(7, 500),
    qty: { min: 100, max: 50000, step: 50, def: 500 },
    tiers: tiers([500, 8], [2000, 18], [10000, 28]),
    options: [
      choice('band', 'Band', [
        ['tyvek', 'Tyvek'],
        ['vinyl', 'Vinyl', 3],
        ['fabric', 'Woven fabric', 9],
      ]),
      choice('clip', 'Closure', [
        ['tape', 'Sticky tab'],
        ['snap', 'Plastic snap', 1],
        ['slide', 'Slide lock', 2],
      ]),
      toggle('serial', 'Sequential serial numbers', 0.4),
      express,
    ],
    templates: [
      tpl('festival-band', 'Festival wristband', { w: 250, h: 25 }, [
        ['event', 'Event name', 'SUNBURST FESTIVAL 2027', 0.5, 0.5, 22, { ...condensed, colour: '#3C096C', w: 0.58 }],
      ]),
      tpl('vip-band', 'VIP wristband', { w: 250, h: 25 }, [['event', 'Pass', 'VIP ALL ACCESS', 0.5, 0.5, 20, { ...serif, colour: '#F3D675', w: 0.4 }]]),
    ],
  },
  {
    slug: 'bmx-plates',
    division: 'mtb',
    name: 'BMX number plates',
    status: 'live',
    artKey: 'bmx',
    summary: 'Bendable front plates for BMX racing, printed edge to edge.',
    sizing: { mode: 'preset', presets: [preset('pro', 'Pro', 260, 210, 0, true), preset('mini', 'Mini', 200, 160, -30)] },
    print: print(true),
    price: flat(190, 800),
    qty: { min: 1, max: 2000, step: 1, def: 10 },
    tiers: tiers([20, 6], [100, 14]),
    options: [
      choice('finish', 'Finish', [
        ['gloss', 'Gloss'],
        ['matt', 'Matt'],
        ['chrome', 'Chrome', 60],
      ]),
      choice('mount', 'Mounting', [
        ['straps', 'Velcro straps'],
        ['ties', 'Cable ties', -5],
      ]),
      toggle('spare', 'Spare number decals', 45),
      csvList('rider'),
    ],
    templates: [
      tpl(
        'bmx-plate',
        'Flame plate',
        { w: 260, h: 210 },
        [
          ['number', 'Race number', '96', 0.5, 0.46, 270, { ...condensed, colour: '#14141C', csvColumn: 'number' }],
          ['name', 'Rider name', 'PUNE BMX LEAGUE', 0.5, 0.1, 26, { ...condensed, ...white, csvColumn: 'name' }],
        ],
        { cornerMm: 30 },
      ),
    ],
  },
  {
    slug: 'frame-stickers',
    division: 'mtb',
    name: 'Bike frame stickers',
    status: 'live',
    artKey: 'frame',
    summary: 'Scratch-resistant name and team decals for frames and forks.',
    sizing: { mode: 'preset', presets: [preset('f200', '200 × 60 mm', 200, 60, 0, true), preset('f280', '280 × 80 mm', 280, 80, 40)] },
    print: print(),
    price: flat(70, 300),
    qty: { min: 2, max: 1000, step: 2, def: 4 },
    tiers: tiers([20, 10], [100, 20]),
    options: [
      choice('film', 'Film', [
        ['gloss', 'Gloss'],
        ['matt', 'Matt'],
        ['reflect', 'Reflective', 45],
      ]),
      toggle('mirror', 'Mirrored pair for both sides', 25),
      express,
    ],
    templates: [
      tpl('frame-bolt', 'Bolt decal', { w: 200, h: 60 }, [['name', 'Rider or team', 'TEAM THUNDER', 0.5, 0.46, 46, { ...condensed, ...white, w: 0.56 }]], {
        cornerMm: 12,
      }),
    ],
  },
  {
    slug: 'address-stamps',
    division: 'stamps',
    name: 'Address stamps',
    status: 'live',
    artKey: 'stamps',
    summary: 'Self-inking stamps with your name and address, a few lines at a time.',
    sizing: { mode: 'preset', presets: [preset('a58', '58 × 22 mm', 58, 22, 0, true), preset('a70', '70 × 30 mm', 70, 30, 90)] },
    print: print(false, 0),
    price: flat(340),
    qty: { min: 1, max: 200, step: 1, def: 1 },
    tiers: tiers([5, 8], [25, 15]),
    options: [
      choice('ink', 'Ink colour', [
        ['black', 'Black'],
        ['blue', 'Blue'],
        ['red', 'Red'],
        ['green', 'Green', 20],
      ]),
      choice('body', 'Body', [
        ['classic', 'Classic'],
        ['metal', 'Metal', 160],
        ['pocket', 'Pocket size', 60],
      ]),
      toggle('refill', 'Spare ink pad', 90),
    ],
    templates: [
      tpl('address-stamp', 'Home address', { w: 58, h: 22 }, [
        ['name', 'Name', 'The Sharma Family', 0.5, 0.33, 9, { ...serif, colour: '#2F5D50', w: 0.66, y: 5, h: 5 }],
        ['line1', 'Street', '14 Lake View Road', 0.5, 0.55, 7, { colour: '#2F5D50', w: 0.66, y: 10, h: 3.5 }],
        ['line2', 'City and PIN', 'Pune 411001', 0.5, 0.75, 7, { colour: '#2F5D50', w: 0.66, y: 13.5, h: 3.5 }],
      ]),
    ],
  },
  {
    slug: 'logo-stamps',
    division: 'stamps',
    name: 'Round logo stamps',
    status: 'live',
    artKey: 'stamps',
    summary: 'Round rubber stamps for seals, packaging and loyalty cards.',
    sizing: { mode: 'preset', presets: [preset('r40', '40 mm round', 40, 40, 0, true), preset('r50', '50 mm round', 50, 50, 110)] },
    print: print(false, 0),
    price: flat(380),
    qty: { min: 1, max: 200, step: 1, def: 1 },
    tiers: tiers([5, 8], [25, 15]),
    options: [
      choice('ink', 'Ink colour', [
        ['black', 'Black'],
        ['blue', 'Blue'],
        ['red', 'Red'],
        ['gold', 'Gold', 80],
      ]),
      choice('mount', 'Mount', [
        ['ink', 'Self-inking'],
        ['wood', 'Wood handle', -60],
      ]),
      proofCall,
    ],
    templates: [
      tpl(
        'logo-stamp',
        'Round seal',
        { w: 40, h: 40 },
        [
          ['brand', 'Name', 'KILN', 0.5, 0.44, 17, { ...serif, colour: '#1D3557', w: 0.6 }],
          ['line', 'Small line', 'HANDMADE', 0.5, 0.64, 7, { colour: '#1D3557', w: 0.55 }],
        ],
        { shape: 'round' },
      ),
    ],
  },
  {
    slug: 'medals',
    division: 'trophies',
    name: 'Finisher medals',
    status: 'live',
    artKey: 'medal',
    summary: 'Printed metal medals with a woven ribbon for races and school events.',
    sizing: { mode: 'preset', presets: [preset('d70', '70 mm', 70, 70, 0, true), preset('d50', '50 mm', 50, 50, -30)] },
    print: print(true),
    price: flat(120, 1000),
    qty: { min: 10, max: 10000, step: 5, def: 100 },
    tiers: tiers([100, 8], [500, 18]),
    options: [
      choice('metal', 'Metal', [
        ['gold', 'Gold'],
        ['silver', 'Silver'],
        ['bronze', 'Bronze'],
        ['antique', 'Antique', 15],
      ]),
      choice('ribbon', 'Ribbon', [
        ['tri', 'Tricolour'],
        ['blue', 'Blue'],
        ['red', 'Red'],
        ['print', 'Printed with your event', 25],
      ]),
      toggle('pouch', 'Velvet pouch', 22),
      express,
    ],
    templates: [
      tpl(
        'gold-medal',
        'Finisher medal',
        { w: 70, h: 70 },
        [
          ['title', 'Title', 'FINISHER', 0.5, 0.48, 16, { ...condensed, colour: '#5C3D00', w: 0.5 }],
          ['event', 'Event', 'Coast Run 2027', 0.5, 0.63, 8, { colour: '#5C3D00', w: 0.5 }],
        ],
        { shape: 'round' },
      ),
    ],
  },
  {
    slug: 'award-plaques',
    division: 'trophies',
    name: 'Award plaques',
    status: 'live',
    artKey: 'plaque',
    summary: 'Printed and framed award plaques for teams, staff and schools.',
    sizing: { mode: 'preset', presets: [preset('p150', '150 × 200 mm', 150, 200, 0, true), preset('p200', '200 × 250 mm', 200, 250, 260)] },
    print: print(true),
    price: flat(650),
    qty: { min: 1, max: 500, step: 1, def: 1 },
    tiers: tiers([10, 6], [50, 14]),
    options: [
      choice('board', 'Board', [
        ['wood', 'Walnut board'],
        ['glass', 'Glass', 420],
        ['metal', 'Brushed metal', 280],
      ]),
      choice('stand', 'Display', [
        ['stand', 'Desk stand'],
        ['wall', 'Wall mount', 40],
      ]),
      toggle('box', 'Presentation box', 180),
      express,
    ],
    templates: [
      tpl('excellence-plaque', 'Award of excellence', { w: 150, h: 200 }, [
        ['title', 'Award', 'Award of Excellence', 0.5, 0.27, 22, { ...serif, colour: '#0B3D2E', w: 0.84 }],
        ['to', 'Presented to', 'Priya Nair', 0.5, 0.46, 34, { ...script, colour: '#7A5A10', w: 0.84 }],
        ['reason', 'For', 'For outstanding work all year', 0.5, 0.58, 11, { colour: '#2B2B2B', w: 0.84 }],
        ['year', 'Year', '2027', 0.5, 0.79, 20, { ...serif, colour: '#0B3D2E', w: 0.3 }],
      ]),
    ],
  },
  {
    slug: 'wooden-coasters',
    division: 'laser',
    name: 'Wooden coasters',
    status: 'live',
    artKey: 'coaster',
    summary: 'Laser-engraved coasters in birch or teak, sold in sets.',
    sizing: { mode: 'preset', presets: [preset('c100', '100 mm', 100, 100, 0, true), preset('c90', '90 mm', 90, 90, -15)] },
    print: print(),
    price: flat(95, 400),
    qty: { min: 4, max: 2000, step: 4, def: 8 },
    tiers: tiers([24, 8], [100, 18]),
    options: [
      choice('wood', 'Wood', [
        ['birch', 'Birch'],
        ['teak', 'Teak', 45],
        ['mdf', 'MDF', -25],
      ]),
      choice('edge', 'Shape', [
        ['round', 'Round'],
        ['square', 'Square'],
        ['hex', 'Hexagon', 10],
      ]),
      toggle('cork', 'Cork backing', 12),
      express,
    ],
    templates: [
      tpl('mandala-coaster', 'Mandala coaster', { w: 100, h: 100 }, [['name', 'Initials', 'A & R', 0.5, 0.5, 16, { ...serif, colour: '#4A2A10', w: 0.3 }]], {
        shape: 'round',
      }),
      tpl(
        'tree-coaster',
        'Tree-ring coaster',
        { w: 100, h: 100 },
        [['name', 'Line', 'Home since 2014', 0.5, 0.5, 11, { ...script, colour: '#4A2A10', w: 0.66 }]],
        { shape: 'round' },
      ),
    ],
  },
  {
    slug: 'name-plates',
    division: 'laser',
    name: 'House name plates',
    status: 'live',
    artKey: 'sign',
    summary: 'Door and gate name plates in wood, acrylic or steel.',
    sizing: { mode: 'preset', presets: [preset('n200', '200 × 100 mm', 200, 100, 0, true), preset('n300', '300 × 150 mm', 300, 150, 350)] },
    print: print(),
    price: flat(520),
    qty: { min: 1, max: 100, step: 1, def: 1 },
    tiers: tiers([5, 5], [20, 12]),
    options: [
      choice('material', 'Material', [
        ['wood', 'Wood'],
        ['acrylic', 'Acrylic', 150],
        ['steel', 'Stainless steel', 480],
      ]),
      choice('fix', 'Fixing', [
        ['screws', 'Brass screws'],
        ['tape', 'Mounting tape'],
        ['stand', 'Standoffs', 90],
      ]),
      toggle('light', 'Weatherproof coat for outdoors', 120),
      proofCall,
    ],
    templates: [
      tpl(
        'house-sign',
        'Botanical name plate',
        { w: 200, h: 100 },
        [
          ['family', 'Family name', 'The Iyers', 0.5, 0.43, 38, { ...serif, colour: '#2F4A36', w: 0.66 }],
          ['number', 'House number and street', '27, Palm Grove', 0.5, 0.68, 15, { colour: '#3E5C45', w: 0.6 }],
        ],
        { cornerMm: 8 },
      ),
    ],
  },
  {
    // still a draft: staff see it in the console, customers do not until it is published
    slug: 'fridge-magnets',
    division: 'laser',
    name: 'Fridge magnets',
    status: 'draft',
    artKey: 'laser',
    summary: 'Cut and printed magnets, coming soon.',
    sizing: { mode: 'preset', presets: [preset('m60', '60 × 60 mm', 60, 60, 0, true)] },
    print: print(),
    price: flat(28, 300),
    qty: { min: 25, max: 2000, step: 25, def: 50 },
    tiers: tiers([100, 8]),
    options: [
      choice('magnet', 'Backing', [
        ['flexi', 'Flexible'],
        ['strong', 'Strong', 6],
      ]),
    ],
    templates: [],
  },
];
