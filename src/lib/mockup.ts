import { serializeSvg, type SvgNode } from '@/lib/design/svg';

/**
 * Puts a template's flat drawing on the thing it is printed on: a jar, a race bib, a plate, a trophy (D105).
 * Everything here is drawn by us; nothing is a photograph. The result is one SVG, 400 by 340.
 */
type Slot = [x: number, y: number, w: number, h: number];
type Scene = { bg: [string, string]; slot: Slot; behind: (id: string) => string; front?: (id: string) => string };

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const stroke = (d: string, colour: string, width: number, extra = '') =>
  path(d, 'none', `stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
const grad = (id: string, colours: string[], x2 = 1, y2 = 0) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${colours.map((c, i) => `<stop offset="${i / (colours.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
const shadow = (cx: number, cy: number, rx: number, ry = 10) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="0.18"/>`;
const metal = ['#8E97A8', '#F4F6FA', '#A9B1C0', '#E3E7EE', '#7B8496'];
const gold = ['#A8791C', '#FBE7A1', '#C4952F', '#F6DA7C', '#8F6712'];
const planks = (colour: string) => [0, 1, 2, 3, 4].map((i) => rect(0, i * 68, 400, 2, colour, 'opacity="0.35"')).join('');
const pin = (x: number, y: number) => circle(x, y, 4.5, '#C9D0DC', 'stroke="#6B7486" stroke-width="1"') + stroke(`M${x} ${y}L${x + 11} ${y + 7}`, '#AAB2C1', 2);

const bikePlate = (bg: [string, string], slot: Slot, bar: string): Scene => ({
  bg,
  slot,
  behind: (id) =>
    grad(`${id}t`, ['#3A4050', '#8C93A3', '#2B303D']) +
    stroke('M20 96Q110 70 160 78H240Q290 70 380 96', `url(#${id}t)`, 17) +
    stroke('M20 96L52 88M380 96L348 88', bar, 23) +
    stroke('M182 80L168 330M218 80L232 330', `url(#${id}t)`, 16) +
    shadow(200, 312, 120, 12),
  front: () => [120, 280].map((x) => rect(x - 6, 70, 12, 36, '#15171E', 'rx="4"')).join(''),
});

const SCENES: Record<string, Scene> = {
  labels: {
    bg: ['#FFF3D6', '#F4D9A0'],
    slot: [112, 142, 176, 128],
    behind: (id) =>
      grad(`${id}h`, ['#B86A00', '#F5A800', '#FFC53D', '#D98500']) +
      shadow(200, 316, 108) +
      rect(104, 82, 192, 232, `url(#${id}h)`, 'rx="34"') +
      rect(116, 62, 168, 34, '#F3E7C8', 'rx="6" opacity="0.6"') +
      grad(`${id}l`, metal) +
      rect(108, 40, 184, 40, `url(#${id}l)`, 'rx="8"') +
      [0, 1, 2].map((i) => rect(108, 50 + i * 10, 184, 1.5, '#6B7486', 'opacity="0.45"')).join(''),
    front: () => rect(116, 96, 16, 200, '#FFFFFF', 'rx="8" opacity="0.22"'),
  },
  bottle: {
    bg: ['#E3F6F1', '#B7E2D8'],
    slot: [132, 160, 136, 112],
    behind: (id) =>
      grad(`${id}g`, ['#5A2E0E', '#A55A1E', '#C77B30', '#4A240A']) +
      shadow(200, 318, 80) +
      path('M176 46H224V96Q224 110 244 130Q268 150 268 178V300Q268 316 250 316H150Q132 316 132 300V178Q132 150 156 130Q176 110 176 96Z', `url(#${id}g)`) +
      grad(`${id}c`, gold) +
      rect(172, 24, 56, 28, `url(#${id}c)`, 'rx="5"'),
    front: () => rect(142, 130, 10, 176, '#FFFFFF', 'rx="5" opacity="0.18"'),
  },
  sticker: {
    bg: ['#D9DEEA', '#AEB6CA'],
    slot: [126, 92, 148, 150],
    behind: (id) =>
      grad(`${id}a`, ['#5B6477', '#8B94A8', '#4C5467'], 1, 1) +
      shadow(200, 302, 170, 9) +
      rect(52, 50, 296, 236, `url(#${id}a)`, 'rx="14"') +
      path('M22 286H378L366 300H34Z', '#3D4454') +
      circle(92, 90, 17, '#FFD166') +
      path('M92 80L95 87L103 88L97 93L99 101L92 97L85 101L87 93L81 88L89 87Z', '#7A4A00') +
      rect(278, 232, 52, 26, '#EF476F', 'rx="13" transform="rotate(-12 304 245)"'),
  },
  numbers: {
    bg: ['#FDE9DF', '#F6C6AE'],
    slot: [102, 126, 196, 144],
    behind: () =>
      shadow(200, 326, 140, 8) +
      path('M130 34L170 22Q200 46 230 22L270 34L352 84L322 138L298 124V326H102V124L78 138L48 84Z', '#2B3A55') +
      stroke('M170 22Q200 52 230 22', '#1B2438', 7),
    front: () =>
      [
        [116, 138],
        [278, 138],
        [116, 254],
        [278, 254],
      ]
        .map(([x, y]) => pin(x, y))
        .join(''),
  },
  jersey: {
    bg: ['#E4EEFF', '#B9CDF5'],
    slot: [110, 98, 180, 156],
    behind: () =>
      shadow(200, 326, 140, 8) +
      path('M128 32L172 24Q200 40 228 24L272 32L356 92L322 148L300 134V326H100V134L78 148L44 92Z', '#C1121F') +
      stroke('M172 24Q200 46 228 24', '#FFFFFF', 7) +
      stroke('M56 108L86 130M344 108L314 130M100 300H300', '#FFFFFF', 6),
  },
  wristband: {
    bg: ['#2E1A55', '#140A2B'],
    slot: [34, 134, 332, 58],
    behind: (id) =>
      grad(`${id}s`, ['#C98A62', '#E7AE86', '#B9764F'], 0, 1) +
      [...Array(30).keys()].map((i) => circle((i * 67) % 400, (i * 43) % 110, 2.4, ['#FF006E', '#FFBE0B', '#3A86FF'][i % 3])).join('') +
      path('M-10 108Q150 92 270 124Q330 130 344 96Q360 78 372 96L366 128Q408 122 408 150Q410 182 372 188Q320 238 260 214Q140 236 -10 228Z', `url(#${id}s)`),
    front: () => rect(346, 134, 7, 58, '#000000', 'opacity="0.2"'),
  },
  mtb: bikePlate(['#DCEBD9', '#A8C9A2'], [96, 76, 208, 176], '#FF6B00'),
  bmx: bikePlate(['#FFE9C9', '#F9C784'], [94, 72, 212, 180], '#D00000'),
  frame: {
    bg: ['#EAF1F7', '#C3D4E3'],
    slot: [104, 90, 192, 66],
    behind: (id) =>
      grad(`${id}f`, ['#0B132B', '#1C2541', '#0B132B'], 0, 1) +
      shadow(200, 306, 180, 8) +
      [86, 314]
        .map(
          (x) =>
            circle(x, 240, 66, 'none', 'stroke="#1F2430" stroke-width="11"') +
            circle(x, 240, 52, 'none', 'stroke="#9AA3B5" stroke-width="2"') +
            circle(x, 240, 7, '#6B7486'),
        )
        .join('') +
      stroke('M86 240L150 134L200 244ZM150 134H272L200 244M272 134L314 240M272 134L264 96H292', '#1C2541', 13) +
      stroke('M150 134L142 108M122 108H164', '#1C2541', 9) +
      rect(96, 96, 208, 54, `url(#${id}f)`, 'rx="14"'),
  },
  stamps: {
    bg: ['#F1EDE4', '#D8CEBB'],
    slot: [52, 168, 230, 128],
    behind: (id) =>
      rect(40, 150, 256, 164, '#000000', 'opacity="0.12" rx="4"') +
      rect(34, 144, 256, 164, '#FFFDF7', 'rx="4"') +
      grad(`${id}w`, ['#8A5426', '#C98D55', '#7A461E']) +
      shadow(306, 156, 66, 9) +
      rect(258, 110, 100, 24, '#2A2F3A', 'rx="4"') +
      rect(252, 88, 112, 30, `url(#${id}w)`, 'rx="7"') +
      path('M294 90V66Q270 46 282 24Q308 4 334 24Q346 46 322 66V90Z', `url(#${id}w)`),
  },
  trophies: {
    bg: ['#24304F', '#0E1428'],
    slot: [142, 176, 116, 126],
    behind: (id) =>
      grad(`${id}g`, gold) +
      grad(`${id}w`, ['#3A1F0E', '#6B4023', '#2C170A']) +
      shadow(200, 322, 118, 10) +
      stroke('M140 40H112Q108 100 160 108M260 40H288Q292 100 240 108', `url(#${id}g)`, 12) +
      path('M136 24H264V60Q264 112 212 128V146H236V166H164V146H188V128Q136 112 136 60Z', `url(#${id}g)`) +
      path('M200 48L209 66L229 69L214 83L218 103L200 93L182 103L186 83L171 69L191 66Z', '#FFF3C4', 'opacity="0.8"') +
      rect(122, 164, 156, 154, `url(#${id}w)`, 'rx="8"'),
  },
  medal: {
    bg: ['#F4F6FB', '#CDD5E6'],
    slot: [112, 138, 176, 176],
    behind: (id) =>
      grad(`${id}g`, gold, 1, 1) +
      shadow(200, 330, 90, 7) +
      path('M106 0H164L220 140H170Z', '#FF9933') +
      path('M236 0H294L230 140H180Z', '#138808') +
      path('M164 0H236L200 96Z', '#FFFFFF') +
      rect(184, 118, 32, 26, `url(#${id}g)`, 'rx="6"') +
      circle(200, 226, 96, `url(#${id}g)`),
  },
  plaque: {
    bg: ['#D9CDBB', '#B7A68E'],
    slot: [126, 40, 148, 236],
    behind: (id) =>
      grad(`${id}w`, ['#4A2C17', '#8A5A32', '#3B210F'], 1, 1) +
      shadow(200, 312, 120, 9) +
      rect(108, 30, 196, 270, '#000000', 'opacity="0.2" rx="8"') +
      rect(100, 22, 196, 270, `url(#${id}w)`, 'rx="8"') +
      path('M168 292L148 318H172L188 292ZM232 292L252 318H228L212 292Z', '#3B210F'),
  },
  coaster: {
    bg: ['#C79A6B', '#9C6F45'],
    slot: [72, 76, 216, 216],
    behind: () =>
      planks('#5A3A1C') +
      shadow(192, 292, 108, 16) +
      circle(180, 190, 110, '#000000', 'opacity="0.18"') +
      circle(330, 80, 54, '#000000', 'opacity="0.18"') +
      circle(322, 72, 54, '#F2F2EE') +
      circle(322, 72, 42, '#5B341B') +
      circle(322, 72, 30, '#7B4A28') +
      stroke('M372 58q26 8 4 30', '#F2F2EE', 11),
  },
  keyring: {
    bg: ['#FFE3EC', '#F7B8CC'],
    slot: [112, 138, 176, 176],
    behind: (id) =>
      grad(`${id}m`, metal, 1, 1) +
      shadow(200, 326, 92, 8) +
      circle(200, 48, 34, 'none', `stroke="url(#${id}m)" stroke-width="10"`) +
      [88, 112].map((y) => `<ellipse cx="200" cy="${y}" rx="9" ry="17" fill="none" stroke="url(#${id}m)" stroke-width="6"/>`).join('') +
      circle(200, 134, 10, 'none', `stroke="url(#${id}m)" stroke-width="5"`),
  },
  laser: {
    bg: ['#E9E4DA', '#C9C0AE'],
    slot: [70, 50, 260, 250],
    behind: () => shadow(204, 308, 120, 14),
  },
  sign: {
    bg: ['#7D9A8E', '#52695F'],
    slot: [66, 96, 268, 148],
    behind: () =>
      [...Array(9).keys()].map((i) => rect(i * 46, 0, 2, 340, '#2F4038', 'opacity="0.35"')).join('') +
      rect(72, 108, 268, 140, '#000000', 'opacity="0.22" rx="10"'),
    front: (id) =>
      grad(`${id}g`, gold, 1, 1) +
      [
        [52, 170],
        [348, 170],
      ]
        .map(([x, y]) => circle(x, y, 8, `url(#${id}g)`) + stroke(`M${x - 4} ${y}H${x + 4}`, '#5A4310', 2))
        .join(''),
  },
};

/** `art` is the flat drawing from `buildSvg()`; `id` keeps gradient names apart when many share a page. */
export function mockupSvg(artKey: string | null, art: SvgNode, id: string): string {
  const scene = SCENES[artKey ?? ''] ?? SCENES.laser;
  const [x, y, width, height] = scene.slot;
  const placed = serializeSvg({ ...art, attrs: { ...art.attrs, x, y, width, height, preserveAspectRatio: 'xMidYMid meet' } });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice">` +
    grad(`${id}bg`, scene.bg, 0, 1) +
    rect(0, 0, 400, 340, `url(#${id}bg)`) +
    scene.behind(id) +
    placed +
    (scene.front?.(id) ?? '') +
    `</svg>`
  );
}
