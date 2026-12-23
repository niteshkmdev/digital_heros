/**
 * Sample logos for the gallery (D106): invented brands, drawn by us. Each sheet is 100 × 80 mm: a mark in SVG
 * and lettering that the shared renderer turns into outlines with the bundled fonts.
 */
export type LogoText = { text: string; font: string; weight: number; sizePt: number; y: number; colour: string; tracking?: number };
export type LogoSample = { slug: string; name: string; trade: string; background: string; mark: string; texts: LogoText[] };

const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const stroke = (d: string, colour: string, width: number) =>
  path(d, 'none', `stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);

export const LOGOS: LogoSample[] = [
  {
    slug: 'peak-trail',
    name: 'Peak and Trail',
    trade: 'Outdoor club',
    background: '#10343A',
    mark: circle(50, 27, 19, '#FFB25B') + path('M24 46L42 20L52 34L59 26L76 46Z', '#F6F1E7') + path('M42 20L48 29L43 27L40 31L37 27Z', '#10343A'),
    texts: [
      { text: 'PEAK & TRAIL', font: 'Barlow Condensed', weight: 800, sizePt: 30, y: 58, colour: '#F6F1E7', tracking: 0.06 },
      { text: 'EST. 2019 · PUNE', font: 'Jost', weight: 600, sizePt: 9, y: 69, colour: '#FFB25B', tracking: 0.2 },
    ],
  },
  {
    slug: 'kiln-clay',
    name: 'Kiln and Clay',
    trade: 'Pottery studio',
    background: '#F4E9DC',
    mark: path('M38 14H62L58 20Q74 30 66 46Q62 52 56 52H44Q38 52 34 46Q26 30 42 20Z', '#B5532F') + stroke('M34 34Q50 42 66 34', '#F4E9DC', 1.6),
    texts: [
      { text: 'Kiln & Clay', font: 'Playfair Display', weight: 700, sizePt: 28, y: 63, colour: '#5A2A17' },
      { text: 'HANDTHROWN STUDIO', font: 'Jost', weight: 400, sizePt: 8, y: 72, colour: '#B5532F', tracking: 0.22 },
    ],
  },
  {
    slug: 'sunny-sips',
    name: 'Sunny Sips',
    trade: 'Juice bar',
    background: '#FFF3B0',
    mark:
      circle(50, 29, 15, '#FF7B00') +
      circle(50, 29, 11.5, '#FFD166') +
      [0, 45, 90, 135].map((a) => stroke('M50 19V39', '#FF7B00', 1.2).replace('/>', ` transform="rotate(${a} 50 29)"/>`)).join('') +
      path('M58 14Q68 6 74 14Q66 22 58 14Z', '#4C956C'),
    texts: [
      { text: 'Sunny Sips', font: 'Pacifico', weight: 400, sizePt: 30, y: 58, colour: '#D9480F' },
      { text: 'COLD PRESSED DAILY', font: 'Nunito', weight: 700, sizePt: 8, y: 71, colour: '#4C956C', tracking: 0.18 },
    ],
  },
  {
    slug: 'pixel-forge',
    name: 'Pixel Forge',
    trade: 'Software studio',
    background: '#111827',
    mark:
      path('M50 10L69 21V43L50 54L31 43V21Z', 'none', 'stroke="#22D3EE" stroke-width="2.4"') +
      [
        [42, 24, '#22D3EE'],
        [50, 24, '#22D3EE'],
        [58, 24, '#818CF8'],
        [42, 32, '#22D3EE'],
        [42, 40, '#818CF8'],
        [50, 32, '#818CF8'],
      ]
        .map(([x, y, c]) => `<rect x="${Number(x) - 3.5}" y="${Number(y) - 3}" width="7" height="7" rx="1" fill="${c}"/>`)
        .join(''),
    texts: [
      { text: 'PIXEL FORGE', font: 'IBM Plex Mono', weight: 600, sizePt: 20, y: 65, colour: '#F9FAFB', tracking: 0.04 },
      { text: 'we build small sharp tools', font: 'IBM Plex Sans', weight: 400, sizePt: 8, y: 73, colour: '#9CA3AF' },
    ],
  },
  {
    slug: 'paws-co',
    name: 'Paws and Co',
    trade: 'Pet grooming',
    background: '#FFE5EC',
    mark:
      `<ellipse cx="50" cy="37" rx="11" ry="9" fill="#C9184A"/>` +
      [
        [36, 27],
        [44, 18],
        [56, 18],
        [64, 27],
      ]
        .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="5.4" fill="#C9184A"/>`)
        .join(''),
    texts: [
      { text: 'Paws & Co', font: 'Nunito', weight: 700, sizePt: 30, y: 60, colour: '#800F2F' },
      { text: 'gentle grooming', font: 'Nunito', weight: 400, sizePt: 10, y: 71, colour: '#C9184A' },
    ],
  },
  {
    slug: 'iron-works',
    name: 'Iron Works Gym',
    trade: 'Fitness',
    background: '#F5F5F4',
    mark:
      ['M22 24V40', 'M29 18V46', 'M71 18V46', 'M78 24V40'].map((d) => stroke(d, '#1C1917', 5)).join('') +
      stroke('M29 32H71', '#1C1917', 3.5) +
      path('M53 15L41 34H49L46 49L60 28H52Z', '#DC2626'),
    texts: [
      { text: 'IRON WORKS', font: 'Roboto Slab', weight: 700, sizePt: 24, y: 61, colour: '#1C1917', tracking: 0.05 },
      { text: 'STRENGTH CLUB', font: 'Barlow Condensed', weight: 500, sizePt: 12, y: 72, colour: '#DC2626', tracking: 0.35 },
    ],
  },
  {
    slug: 'leaf-loom',
    name: 'Leaf and Loom',
    trade: 'Organic textiles',
    background: '#1F3D2B',
    mark:
      circle(50, 30, 20, 'none', 'stroke="#D9C58B" stroke-width="1"') +
      stroke('M50 46V22', '#D9C58B', 1.4) +
      [
        [0, 24],
        [1, 32],
        [2, 40],
      ]
        .map(([, y]) => path(`M50 ${y}Q39 ${y - 3} 37 ${y - 11}Q48 ${y - 11} 50 ${y}ZM50 ${y}Q61 ${y - 3} 63 ${y - 11}Q52 ${y - 11} 50 ${y}Z`, '#A7C4A0'))
        .join(''),
    texts: [
      { text: 'Leaf & Loom', font: 'Playfair Display', weight: 400, sizePt: 26, y: 62, colour: '#F4EFDF' },
      { text: 'ORGANIC COTTON', font: 'Jost', weight: 400, sizePt: 8, y: 72, colour: '#D9C58B', tracking: 0.3 },
    ],
  },
  {
    slug: 'midnight-bakery',
    name: 'Midnight Bakery',
    trade: 'Bakery',
    background: '#2D1B4E',
    mark:
      path('M62 13A20 20 0 1 0 72 42A16 16 0 0 1 62 13Z', '#FFD166') +
      [
        [30, 16, 1.2],
        [38, 40, 0.8],
        [76, 24, 1],
      ]
        .map(([x, y, r]) => circle(x, y, r, '#FFFFFF'))
        .join(''),
    texts: [
      { text: 'Midnight', font: 'Pacifico', weight: 400, sizePt: 30, y: 57, colour: '#FFE8C2' },
      { text: 'BAKERY · OPEN LATE', font: 'Jost', weight: 600, sizePt: 9, y: 71, colour: '#C9B6F2', tracking: 0.22 },
    ],
  },
];
