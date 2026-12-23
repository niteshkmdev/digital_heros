// Background artwork for the seed templates, drawn here as SVG so it is ours to use and stays sharp in print.
// Each drawing covers the trim box plus bleed, in millimetres. Text is NOT drawn here: it is added as
// editable placeholders, so every drawing leaves quiet areas for it.

type Draw = (w: number, h: number) => string;

const n = (v: number) => Math.round(v * 100) / 100;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
/** same numbers on every run, so the file checksum does not change */
const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const stops = (cols: string[]) => cols.map((c, i) => `<stop offset="${n(i / (cols.length - 1))}" stop-color="${c}"/>`).join('');
const linear = (id: string, cols: string[], x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(cols)}</linearGradient>`;
const radial = (id: string, cols: string[], cx = 0.5, cy = 0.5, r = 0.7) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(cols)}</radialGradient>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;
const ring = (x: number, y: number, r: number, stroke: string, width: number, extra = '') =>
  circle(x, y, r, 'none', `stroke="${stroke}" stroke-width="${n(width)}" ${extra}`);
const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${extra}/>`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d: string, stroke: string, width: number, extra = '') =>
  path(d, 'none', `stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
const poly = (points: [number, number][], fill: string, extra = '') => path(`M${points.map((p) => p.map(n).join(' ')).join('L')}Z`, fill, extra);
const at = (x: number, y: number, scale: number, body: string, angle = 0) =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)}) scale(${n(scale)})">${body}</g>`;

/* ---------- motifs, drawn around 0,0 at about 10 units ---------- */

const leaf = (fill: string, vein = 'none') => path('M0 0C3 -5 9 -5 12 0C9 5 3 5 0 0Z', fill) + line('M1 0L10 0', vein, 0.4);
const star = (fill: string) =>
  poly(
    range(10).map((i) => {
      const r = i % 2 ? 2.2 : 5;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      return [r * Math.cos(a), r * Math.sin(a)];
    }),
    fill,
  );
const flower = (petal: string, heart: string) =>
  range(6)
    .map((i) => ellipse(0, -3.4, 1.9, 3.2, petal, `transform="rotate(${i * 60})"`))
    .join('') + circle(0, 0, 2, heart);
const bee =
  ellipse(-2.6, -3.2, 2.6, 3.4, '#FFFFFF', 'opacity="0.85" transform="rotate(-25 -2.6 -3.2)"') +
  ellipse(1.6, -3.6, 2.2, 3.2, '#FFFFFF', 'opacity="0.7" transform="rotate(20 1.6 -3.6)"') +
  ellipse(0, 0, 5, 3.4, '#F2B705') +
  path('M-1.6 -3.2Q0 0 -1.6 3.2L0.2 3.4Q1.8 0 0.2 -3.4ZM2 -3.1Q3.6 0 2 3.1L3.4 2.5Q4.8 0 3.4 -2.5Z', '#2A1B05') +
  circle(-4.6, -0.4, 2, '#2A1B05') +
  line('M-5.6 -2Q-6.6 -5 -8.4 -5M-4.4 -2.4Q-4.4 -5 -5.8 -6', '#2A1B05', 0.5);
const paw = (fill: string) =>
  ellipse(0, 3, 5, 4, fill) +
  [
    [-6, -2],
    [-2.2, -5.6],
    [2.2, -5.6],
    [6, -2],
  ]
    .map(([x, y]) => ellipse(x, y, 1.9, 2.5, fill))
    .join('');

const hexagon = (x: number, y: number, r: number) =>
  `M${range(6)
    .map((i) => `${n(x + r * Math.cos((Math.PI / 3) * i))} ${n(y + r * Math.sin((Math.PI / 3) * i))}`)
    .join('L')}Z`;
const honeycomb = (x: number, y: number, r: number, cols: number, rows: number, stroke: string, width = 0.6, opacity = 0.5) =>
  line(
    range(cols)
      .flatMap((c) => range(rows).map((k) => hexagon(x + c * r * 1.5, y + k * r * Math.sqrt(3) + (c % 2 ? (r * Math.sqrt(3)) / 2 : 0), r)))
      .join(''),
    stroke,
    width,
    `opacity="${opacity}"`,
  );

/** a range of hills: jagged ridge across the width, filled down to the bottom */
const ridge = (seed: number, x0: number, x1: number, base: number, height: number, bottom: number, fill: string, peaks = 7) => {
  const r = rand(seed);
  const points: [number, number][] = range(peaks + 1).map((i) => [
    x0 + ((x1 - x0) * i) / peaks,
    base - (i % 2 ? height * (0.55 + r() * 0.45) : height * r() * 0.3),
  ]);
  return poly([...points, [x1, bottom], [x0, bottom]], fill);
};
const pines = (seed: number, x0: number, x1: number, y: number, size: number, fill: string, count: number) => {
  const r = rand(seed);
  return range(count)
    .map((i) => {
      const x = x0 + ((x1 - x0) * (i + r() * 0.6)) / count;
      const s = size * (0.6 + r() * 0.5);
      return poly(
        [
          [x, y - s],
          [x + s * 0.32, y - s * 0.45],
          [x + s * 0.18, y - s * 0.45],
          [x + s * 0.42, y],
          [x - s * 0.42, y],
          [x - s * 0.18, y - s * 0.45],
          [x - s * 0.32, y - s * 0.45],
        ],
        fill,
      );
    })
    .join('');
};
const sunburst = (x: number, y: number, r: number, rays: number, fill: string, opacity: number) =>
  `<g opacity="${opacity}">${range(rays)
    .map((i) => {
      const a = (2 * Math.PI * i) / rays;
      const b = a + Math.PI / rays;
      return poly(
        [
          [x, y],
          [x + r * Math.cos(a), y + r * Math.sin(a)],
          [x + r * Math.cos(b), y + r * Math.sin(b)],
        ],
        fill,
      );
    })
    .join('')}</g>`;
/** two leafy branches curving up around a centre, open at the top */
const laurel = (x: number, y: number, r: number, fill: string, leaves = 11) =>
  [-1, 1]
    .map((side) =>
      range(leaves)
        .map((i) => {
          const a = Math.PI / 2 + side * (0.25 + (i / leaves) * 2.3);
          const [px, py] = [x + r * Math.cos(a), y + r * Math.sin(a)];
          const tangent = (a * 180) / Math.PI + side * 90;
          return at(px, py, r / 45, leaf(fill), tangent - side * 28) + at(px, py, r / 55, leaf(fill), tangent + side * 34);
        })
        .join(''),
    )
    .join('');
const scatter = (seed: number, x: number, y: number, w: number, h: number, count: number, size: number, body: string) => {
  const r = rand(seed);
  return range(count)
    .map(() => at(x + r() * w, y + r() * h, size * (0.6 + r() * 0.8), body, r() * 360))
    .join('');
};
const grain = (seed: number, x: number, y: number, w: number, h: number, stroke: string, lines: number) => {
  const r = rand(seed);
  return range(lines)
    .map((i) => {
      const yy = y + (h * i) / lines;
      return line(
        `M${n(x)} ${n(yy)}C${n(x + w * 0.3)} ${n(yy + (r() - 0.5) * h * 0.12)} ${n(x + w * 0.6)} ${n(yy + (r() - 0.5) * h * 0.12)} ${n(x + w)} ${n(yy + (r() - 0.5) * h * 0.08)}`,
        stroke,
        0.3 + r() * 1.1,
        `opacity="${n(0.15 + r() * 0.3)}"`,
      );
    })
    .join('');
};
const wood = (w: number, h: number, seed: number) =>
  `<defs>${linear('wood', ['#C9915A', '#E0AE74', '#B97F49'], 1, 0.4)}</defs>` +
  rect(-3, -3, w + 6, h + 6, 'url(#wood)') +
  grain(seed, -3, -3, w + 6, h + 6, '#7A4A22', 46);

/* ---------- one drawing per template (key is the template slug) ---------- */

export const ART: Record<string, Draw> = {
  'round-jar': (w, h) =>
    `<defs>${radial('g', ['#FFE27A', '#F5B700', '#C97F00'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    honeycomb(-4, -4, 6, 14, 9, '#8A5200', 0.5, 0.22) +
    ellipse(w / 2, h / 2, w * 0.34, h * 0.36, '#FFF9E8') +
    ellipse(w / 2, h / 2, w * 0.31, h * 0.32, 'none', 'stroke="#8A5200" stroke-width="0.6" stroke-dasharray="1.6 1.2"') +
    at(w * 0.5, h * 0.24, 0.75, bee) +
    at(w * 0.15, h * 0.68, 0.7, bee, -20) +
    at(w * 0.86, h * 0.28, 0.6, bee, 24) +
    [-1, 1].map((s) => at(w / 2, h * 0.8, 0.55, leaf('#3F7D3A', '#A8D08D'), s > 0 ? -12 : 192)).join(''),

  'bottle-wrap': (w, h) =>
    `<defs>${linear('g', ['#2F4A2A', '#1C2F1A'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    rect(w * 0.27, h * 0.12, w * 0.46, h * 0.76, '#F6F0DC', 'rx="3"') +
    rect(w * 0.285, h * 0.15, w * 0.43, h * 0.7, 'none', 'stroke="#8A7A3B" stroke-width="0.7" rx="2"') +
    [0.12, 0.86]
      .map(
        (cx, k) =>
          line(`M${n(w * cx)} ${n(h * 1.02)}Q${n(w * (cx + (k ? -0.05 : 0.05)))} ${n(h * 0.5)} ${n(w * cx)} ${n(h * 0.02)}`, '#9DB26B', 1) +
          range(7)
            .map((i) =>
              at(w * cx + (k ? -1 : 1) * (i % 2) * 1.5, h * (0.1 + i * 0.12), 1.2, leaf(i % 3 ? '#8FA85A' : '#B4C77B', '#5E7338'), i % 2 ? -35 : -145),
            )
            .join('') +
          [0.3, 0.55, 0.78].map((y, i) => ellipse(w * cx + (i % 2 ? 6 : -6), h * y, 3, 4, i % 2 ? '#1B1A12' : '#6B7B2A', 'transform-origin="center"')).join(''),
      )
      .join('') +
    at(w * 0.5, h * 0.27, 0.9, [-1, 1].map((s) => at(0, 0, 1, leaf('#8FA85A'), s > 0 ? -20 : 200)).join('') + ellipse(0, -1, 2.4, 3, '#5E7338')),

  'coffee-bag': (w, h) =>
    `<defs>${radial('g', ['#6B3F26', '#3A1F12'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    scatter(11, 0, 0, w, h, 34, 0.55, ellipse(0, 0, 6, 4.2, '#8A5A36') + line('M-5 0Q-1 -2 0 0T5 0', '#3A1F12', 1)) +
    circle(w / 2, h / 2, Math.min(w, h) * 0.38, '#F3E5CC') +
    ring(w / 2, h / 2, Math.min(w, h) * 0.34, '#6B3F26', 0.8) +
    at(w / 2, h * 0.24, 0.8, path('M-6 -2H5V3Q5 7 -0.5 7T-6 3Z', '#6B3F26') + line('M5 0Q9 0 8 3T5 4M-3 -5Q-1 -7 -3 -9M1 -5Q3 -7 1 -9', '#6B3F26', 0.9)),

  'mountain-sticker': (w, h) =>
    `<defs>${linear('g', ['#FFB25B', '#FF7A59', '#C9457A'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    circle(w * 0.5, h * 0.42, w * 0.17, '#FFE9A8') +
    ridge(3, -3, w + 3, h * 0.68, h * 0.36, h + 3, '#7B3F73') +
    ridge(8, -3, w + 3, h * 0.8, h * 0.28, h + 3, '#43285C', 9) +
    pines(5, -3, w + 3, h * 0.93, h * 0.16, '#1E1A3A', 14) +
    rect(-3, h * 0.92, w + 6, h * 0.12, '#1E1A3A') +
    line(`M${n(w * 0.16)} ${n(h * 0.24)}q3 -3 6 0q3 -3 6 0M${n(w * 0.7)} ${n(h * 0.18)}q2.4 -2.4 4.8 0q2.4 -2.4 4.8 0`, '#3A1F3F', 0.8),

  'cactus-sticker': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#FDE3C4') +
    sunburst(w / 2, h * 0.6, w, 24, '#FFD08A', 0.6) +
    ellipse(w / 2, h * 1.05, w * 0.7, h * 0.3, '#E58B5B') +
    path(`M${n(w * 0.43)} ${n(h * 0.84)}V${n(h * 0.34)}a${n(w * 0.07)} ${n(w * 0.07)} 0 0 1 ${n(w * 0.14)} 0V${n(h * 0.84)}Z`, '#2E7D5B') +
    line(`M${n(w * 0.44)} ${n(h * 0.62)}H${n(w * 0.3)}V${n(h * 0.46)}M${n(w * 0.56)} ${n(h * 0.55)}H${n(w * 0.7)}V${n(h * 0.4)}`, '#2E7D5B', w * 0.085) +
    line(
      `M${n(w * 0.5)} ${n(h * 0.34)}V${n(h * 0.8)}M${n(w * 0.465)} ${n(h * 0.4)}V${n(h * 0.8)}M${n(w * 0.535)} ${n(h * 0.4)}V${n(h * 0.8)}`,
      '#7FC29B',
      0.5,
      'stroke-dasharray="1 2"',
    ) +
    at(w * 0.5, h * 0.27, w / 110, flower('#FF5D8F', '#FFE066')),

  kombucha: (w, h) => {
    const slice = (fill: string, pith: string) =>
      circle(0, 0, 11, fill) +
      circle(0, 0, 9.4, pith) +
      range(8)
        .map((i) => path('M0 0L8 -2.8A8.4 8.4 0 0 1 8 2.8Z', fill, `transform="rotate(${i * 45})"`))
        .join('');
    return (
      rect(-3, -3, w + 6, h + 6, '#0F6E6A') +
      at(w * 0.1, h * 0.24, h / 45, slice('#FFB703', '#FFF3C4')) +
      at(w * 0.88, h * 0.8, h / 40, slice('#FF7B54', '#FFE0D2')) +
      at(w * 0.92, h * 0.14, h / 70, slice('#B5E655', '#F1FAD0')) +
      at(w * 0.14, h * 0.86, h / 75, slice('#B5E655', '#F1FAD0')) +
      scatter(21, 0, 0, w, h, 40, 0.25, ring(0, 0, 4, '#BFEDE6', 1)) +
      rect(w * 0.26, h * 0.14, w * 0.48, h * 0.72, '#FFF8E7', 'rx="6"')
    );
  },

  'craft-soda': (w, h) =>
    `<defs>${linear('g', ['#FF4D6D', '#C9184A'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    range(6)
      .map((i) =>
        line(
          `M-3 ${n(h * (0.08 + i * 0.18))}q${n(w * 0.125)} ${n(-h * 0.1)} ${n(w * 0.25)} 0t${n(w * 0.25)} 0t${n(w * 0.25)} 0t${n(w * 0.27)} 0`,
          '#FFB3C1',
          1.2,
          'opacity="0.5"',
        ),
      )
      .join('') +
    scatter(9, 0, 0, w, h, 26, 0.3, circle(0, 0, 4, '#FFFFFF', 'opacity="0.5"')) +
    ellipse(w / 2, h / 2, w * 0.25, h * 0.38, '#FFF0F3') +
    [-1, 1]
      .map((s) =>
        at(
          w * (0.5 + s * 0.33),
          h * 0.5,
          h / 40,
          circle(-3, 2, 4, '#7A0C2E') +
            circle(3, 3, 4, '#A4133C') +
            line('M-3 -2Q-1 -9 4 -10M3 -1Q2 -6 4 -10', '#2F5D1E', 0.9) +
            at(3.6, -10, 0.8, leaf('#70A34A'), -20),
        ),
      )
      .join(''),

  'trail-bib': (w, h) =>
    `<defs>${linear('g', ['#123C4A', '#1F7A6D'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, '#FFFFFF') +
    rect(-3, -3, w + 6, h * 0.22 + 3, 'url(#g)') +
    circle(w * 0.88, h * 0.075, h * 0.045, '#FFD166') +
    ridge(12, -3, w + 3, h * 0.22, h * 0.14, h * 0.22, '#0B2A33', 13) +
    rect(-3, h * 0.215, w + 6, h * 0.015, '#FF6B35') +
    ridge(30, -3, w + 3, h + 2, h * 0.14, h + 3, '#D8EAE4', 11) +
    pines(14, -3, w * 0.24, h * 0.99, h * 0.11, '#1F7A6D', 6) +
    pines(17, w * 0.76, w + 3, h * 0.99, h * 0.11, '#1F7A6D', 6) +
    [
      [0.04, 0.29],
      [0.96, 0.29],
      [0.04, 0.73],
      [0.96, 0.73],
    ]
      .map(([x, y]) => circle(w * x, h * y, 3, '#E9ECF1', 'stroke="#8A93A6" stroke-width="1"'))
      .join(''),

  'night-run': (w, h) =>
    `<defs>${linear('g', ['#10002B', '#240046', '#3C096C'])}${linear('glow', ['#00F5D4', '#F15BB5'], 1, 0)}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    scatter(41, 0, 0, w, h * 0.5, 60, 0.14, star('#FFFFFF')) +
    circle(w * 0.1, h * 0.14, h * 0.07, '#FFF3B0') +
    circle(w * 0.125, h * 0.12, h * 0.065, '#1D0038') +
    rect(-3, h * 0.24, w + 6, 2.4, 'url(#glow)') +
    rect(w * 0.1, h * 0.34, w * 0.8, h * 0.44, '#FFFFFF', 'rx="7"') +
    rect(-3, h * 0.94, w + 6, h * 0.09, 'url(#glow)'),

  'sports-number': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#FFFFFF') +
    poly(
      [
        [-3, -3],
        [w * 0.42, -3],
        [w * 0.25, h * 0.2],
        [-3, h * 0.2],
      ],
      '#D00000',
    ) +
    poly(
      [
        [w * 0.45, -3],
        [w * 0.55, -3],
        [w * 0.38, h * 0.2],
        [w * 0.28, h * 0.2],
      ],
      '#FFBA08',
    ) +
    poly(
      [
        [w * 0.58, -3],
        [w + 3, -3],
        [w + 3, h * 0.2],
        [w * 0.41, h * 0.2],
      ],
      '#03045E',
    ) +
    rect(-3, h * 0.82, w + 6, h * 0.2, '#03045E') +
    rect(-3, h * 0.8, w + 6, h * 0.02, '#D00000'),

  'festival-band': (w, h) =>
    `<defs>${linear('g', ['#FF006E', '#FB5607', '#FFBE0B', '#3A86FF', '#8338EC'], 1, 0)}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    sunburst(w * 0.08, h / 2, h * 1.4, 18, '#FFFFFF', 0.3) +
    scatter(51, w * 0.14, 0, w * 0.86, h, 36, 0.3, star('#FFFFFF')) +
    rect(w * 0.2, h * 0.16, w * 0.6, h * 0.68, '#FFFFFF', 'rx="4"'),

  'vip-band': (w, h) =>
    `<defs>${linear('gold', ['#F9E08E', '#B8892B', '#F3D675', '#9C7220'], 1, 0.6)}</defs>` +
    rect(-3, -3, w + 6, h + 6, '#111014') +
    rect(-3, h * 0.08, w + 6, h * 0.06, 'url(#gold)') +
    rect(-3, h * 0.86, w + 6, h * 0.06, 'url(#gold)') +
    range(14)
      .map((i) => at(w * (0.03 + i * 0.012), h / 2, h / 30, path('M0 -6L4 0L0 6L-4 0Z', 'url(#gold)'), 0))
      .filter((_, i) => i % 3 === 0)
      .join('') +
    [-1, 1].map((s) => at(w * (0.5 + s * 0.3), h / 2, h / 16, star('url(#gold)'))).join('') +
    at(w * 0.9, h / 2, h / 40, path('M-12 6L-14 -8L-6 -2L0 -11L6 -2L14 -8L12 6Z', 'url(#gold)')),

  'enduro-plate': (w, h) =>
    `<defs>${linear('g', ['#FFD60A', '#FFB000'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    range(7)
      .map((i) =>
        line(
          `M-3 ${n(h * 0.5 + i * 8)}C${n(w * 0.25)} ${n(h * 0.3 + i * 10)} ${n(w * 0.6)} ${n(h * 0.75 + i * 6)} ${n(w + 3)} ${n(h * 0.45 + i * 9)}`,
          '#C98500',
          0.7,
          'opacity="0.55"',
        ),
      )
      .join('') +
    rect(-3, -3, w + 6, h * 0.34, '#171E2F') +
    ridge(61, -3, w + 3, h * 0.31, h * 0.2, h * 0.31, '#2E3A57', 9) +
    pines(62, -3, w + 3, h * 0.312, h * 0.07, '#11182A', 24) +
    rect(-3, h * 0.31, w + 6, h * 0.025, '#E63946') +
    rect(w * 0.12, h * 0.4, w * 0.76, h * 0.5, '#FFFFFF', 'rx="10"'),

  'xc-plate': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#F4F7F5') +
    [
      ['#06D6A0', 0.02],
      ['#118AB2', 0.14],
      ['#073B4C', 0.26],
    ]
      .map(([c, o]) =>
        poly(
          [
            [-3, h * (0.34 - Number(o))],
            [w * 0.55, -3],
            [w * (0.72 - Number(o)), -3],
            [-3, h * (0.55 - Number(o))],
          ],
          String(c),
        ),
      )
      .join('') +
    [
      ['#EF476F', 0],
      ['#FFD166', 0.12],
    ]
      .map(([c, o]) =>
        poly(
          [
            [w + 3, h * (0.62 + Number(o))],
            [w + 3, h * (0.76 + Number(o))],
            [w * 0.55, h + 3],
            [w * (0.3 + Number(o)), h + 3],
          ],
          String(c),
        ),
      )
      .join('') +
    rect(-3, -3, w + 6, h * 0.2, '#073B4C') +
    at(
      w * 0.14,
      h * 0.9,
      h / 90,
      ring(-9, 0, 7, '#073B4C', 2) + ring(9, 0, 7, '#073B4C', 2) + line('M-9 0L-2 -9H7L9 0M-2 -9L1 0H-9M7 -9L1 0M5 -12H10', '#073B4C', 1.6),
    ),

  'bmx-plate': (w, h) => {
    const flame = (fill: string, s: number) =>
      path(
        `M-3 ${n(h + 3)}V${n(h * (1 - 0.34 * s))}Q${n(w * 0.12)} ${n(h * (1 - 0.1 * s))} ${n(w * 0.14)} ${n(h * (1 - 0.42 * s))}Q${n(w * 0.2)} ${n(h * (1 - 0.14 * s))} ${n(w * 0.32)} ${n(h * (1 - 0.36 * s))}Q${n(w * 0.36)} ${n(h * (1 - 0.08 * s))} ${n(w * 0.5)} ${n(h * (1 - 0.3 * s))}Q${n(w * 0.64)} ${n(h * (1 - 0.08 * s))} ${n(w * 0.68)} ${n(h * (1 - 0.36 * s))}Q${n(w * 0.8)} ${n(h * (1 - 0.14 * s))} ${n(w * 0.86)} ${n(h * (1 - 0.42 * s))}Q${n(w * 0.88)} ${n(h * (1 - 0.1 * s))} ${n(w + 3)} ${n(h * (1 - 0.34 * s))}V${n(h + 3)}Z`,
        fill,
      );
    return (
      rect(-3, -3, w + 6, h + 6, '#14141C') +
      flame('#D00000', 1) +
      flame('#F77F00', 0.72) +
      flame('#FFD60A', 0.44) +
      rect(w * 0.14, h * 0.2, w * 0.72, h * 0.52, '#FFFFFF', 'rx="9"')
    );
  },

  'frame-bolt': (w, h) =>
    `<defs>${linear('g', ['#03071E', '#023E8A'], 1, 0)}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    [0, 1, 2]
      .map((i) =>
        poly(
          [
            [w * (0.02 + i * 0.05), h + 3],
            [w * (0.07 + i * 0.05), -3],
            [w * (0.095 + i * 0.05), -3],
            [w * (0.045 + i * 0.05), h + 3],
          ],
          ['#00B4D8', '#48CAE4', '#90E0EF'][i],
        ),
      )
      .join('') +
    at(w * 0.88, h / 2, h / 26, path('M2 -12L-7 2H-1L-3 12L7 -3H1Z', '#FFD60A')) +
    line(`M${n(w * 0.24)} ${n(h * 0.86)}H${n(w * 0.78)}`, '#00B4D8', 1),

  'paid-stamp': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#FFFFFF') +
    rect(2, 2, w - 4, h - 4, 'none', 'stroke="#C40F5E" stroke-width="1.4" rx="3"') +
    rect(4, 4, w - 8, h - 8, 'none', 'stroke="#C40F5E" stroke-width="0.5" rx="2"') +
    [-1, 1].map((s) => at(w / 2 + s * w * 0.3, h * 0.2, 0.45, star('#C40F5E'))).join('') +
    at(w / 2, h * 0.2, 0.7, star('#C40F5E')),

  'address-stamp': (w, h) => {
    const sprig = at(
      0,
      0,
      0.55,
      line('M0 14Q2 2 14 0', '#2F5D50', 0.9) +
        at(2, 7, 0.6, leaf('#2F5D50'), -150) +
        at(4, 3, 0.6, leaf('#2F5D50'), 40) +
        at(9, 1, 0.55, leaf('#2F5D50'), -100) +
        at(14, 0, 0.55, flower('#2F5D50', '#FFFFFF')),
    );
    return rect(-3, -3, w + 6, h + 6, '#FFFFFF') + at(1.5, 1.5, 0.75, sprig) + at(w - 1.5, h - 1.5, 0.75, sprig, 180);
  },

  'logo-stamp': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#FFFFFF') +
    ring(w / 2, h / 2, h * 0.46, '#1D3557', 0.9) +
    ring(w / 2, h / 2, h * 0.37, '#1D3557', 0.35) +
    range(36)
      .map((i) => circle(w / 2 + h * 0.415 * Math.cos((i * Math.PI) / 18), h / 2 + h * 0.415 * Math.sin((i * Math.PI) / 18), 0.45, '#1D3557'))
      .join(''),

  'cup-plate': (w, h) =>
    `<defs>${radial('g', ['#26314F', '#0D1224'])}${linear('gold', ['#FBE7A1', '#C4952F', '#F6DA7C', '#A87A1F'], 1, 1)}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    sunburst(w / 2, h * 0.45, h, 32, '#C4952F', 0.08) +
    rect(5, 5, w - 10, h - 10, 'none', 'stroke="url(#gold)" stroke-width="1.6"') +
    rect(8, 8, w - 16, h - 16, 'none', 'stroke="url(#gold)" stroke-width="0.4"') +
    laurel(w / 2, h * 0.54, w * 0.38, 'url(#gold)') +
    at(
      w / 2,
      h * 0.17,
      w / 140,
      path('M-12 -10H12V-4Q12 6 3 8V13H8V16H-8V13H-3V8Q-12 6 -12 -4Z', 'url(#gold)') + line('M-12 -7H-18Q-18 2 -10 3M12 -7H18Q18 2 10 3', 'url(#gold)', 2.2),
    ),

  'gold-medal': (w, h) =>
    `<defs>${radial('g', ['#FFF1B8', '#E9B949', '#A9761C'], 0.4, 0.35, 0.75)}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    sunburst(w / 2, h / 2, w * 0.5, 36, '#FFF6D0', 0.35) +
    ring(w / 2, h / 2, w * 0.46, '#8A5E10', 1.2) +
    range(48)
      .map((i) => circle(w / 2 + w * 0.425 * Math.cos((i * Math.PI) / 24), h / 2 + h * 0.425 * Math.sin((i * Math.PI) / 24), w * 0.008, '#8A5E10'))
      .join('') +
    circle(w / 2, h / 2, w * 0.3, '#FBE59A') +
    laurel(w / 2, h / 2, w * 0.35, '#8A5E10', 12) +
    at(w / 2, h * 0.3, w / 90, star('#8A5E10')),

  'excellence-plaque': (w, h) => {
    const r = rand(71);
    return (
      rect(-3, -3, w + 6, h + 6, '#F4F1EC') +
      range(14)
        .map(() => {
          const [x, y] = [r() * w, r() * h];
          return line(
            `M${n(x)} ${n(y)}c${n(r() * 30 - 15)} ${n(r() * 30)} ${n(r() * 40 - 20)} ${n(r() * 20)} ${n(r() * 60 - 30)} ${n(r() * 50 - 10)}`,
            '#9A948C',
            0.2 + r() * 0.9,
            'opacity="0.4"',
          );
        })
        .join('') +
      rect(-3, -3, w + 6, h * 0.2, '#0B3D2E') +
      rect(-3, h * 0.17, w + 6, 2, '#C9A227') +
      rect(6, 6, w - 12, h - 12, 'none', 'stroke="#C9A227" stroke-width="1.2"') +
      at(w / 2, h * 0.09, w / 190, star('#F0D36B')) +
      [-1, 1].map((s) => at(w / 2 + s * w * 0.12, h * 0.09, w / 300, star('#F0D36B'))).join('') +
      laurel(w / 2, h * 0.8, w * 0.13, '#C9A227', 8)
    );
  },

  'name-plaque': (w, h) =>
    wood(w, h, 81) +
    ring(w / 2, h / 2, w * 0.45, '#4A2A10', 1.6) +
    ring(w / 2, h / 2, w * 0.42, '#4A2A10', 0.5) +
    circle(w * 0.64, h * 0.24, w * 0.05, 'none', 'stroke="#4A2A10" stroke-width="1.4"') +
    line(
      `M${n(w * 0.2)} ${n(h * 0.45)}L${n(w * 0.38)} ${n(h * 0.24)}L${n(w * 0.47)} ${n(h * 0.34)}L${n(w * 0.56)} ${n(h * 0.28)}L${n(w * 0.78)} ${n(h * 0.45)}`,
      '#4A2A10',
      1.6,
    ) +
    pines(82, w * 0.26, w * 0.74, h * 0.45, h * 0.08, '#4A2A10', 9) +
    at(w / 2, h * 0.82, w / 200, at(-2, 0, 1.6, leaf('#4A2A10'), 190) + at(2, 0, 1.6, leaf('#4A2A10'), -10)),

  'mandala-coaster': (w, h) =>
    wood(w, h, 91) +
    ring(w / 2, h / 2, w * 0.47, '#4A2A10', 0.8) +
    range(16)
      .map((i) => at(w / 2, h / 2, w / 90, ellipse(0, -34, 4, 8, 'none', 'stroke="#4A2A10" stroke-width="0.9"') + circle(0, -34, 1.2, '#4A2A10'), i * 22.5))
      .join('') +
    range(32)
      .map((i) => at(w / 2, h / 2, w / 90, circle(0, -23, 1, '#4A2A10') + line('M0 -21L3.4 -17.5L0 -14', '#4A2A10', 0.6), i * 11.25))
      .join('') +
    circle(w / 2, h / 2, w * 0.17, '#E8BC86', 'stroke="#4A2A10" stroke-width="0.8"'),

  'tree-coaster': (w, h) => {
    const r = rand(93);
    return (
      rect(-3, -3, w + 6, h + 6, '#8A5A32') +
      circle(w / 2, h / 2, w * 0.47, '#DDB07A') +
      range(11)
        .map((i) =>
          ellipse(
            w / 2 + r() * 2 - 1,
            h / 2 + r() * 2 - 1,
            w * (0.04 + i * 0.038),
            h * (0.037 + i * 0.038),
            'none',
            `stroke="#9C6B3C" stroke-width="${n(0.4 + r() * 0.8)}" opacity="0.7"`,
          ),
        )
        .join('') +
      line(`M${n(w / 2)} ${n(h / 2)}L${n(w * 0.95)} ${n(h * 0.62)}M${n(w / 2)} ${n(h / 2)}L${n(w * 0.22)} ${n(h * 0.08)}`, '#6E4423', 0.6, 'opacity="0.6"') +
      rect(w * 0.14, h * 0.38, w * 0.72, h * 0.24, '#F6E3C6', 'rx="3" opacity="0.92"')
    );
  },

  'sunset-keyring': (w, h) =>
    `<defs>${linear('g', ['#2B2D73', '#A8327E', '#FF7A45', '#FFC15E'])}</defs>` +
    rect(-3, -3, w + 6, h + 6, 'url(#g)') +
    circle(w / 2, h * 0.52, w * 0.28, '#FFE08A') +
    range(4)
      .map((i) => rect(-3, h * (0.55 + i * 0.045), w + 6, 0.7 + i * 0.45, '#B4417A'))
      .join('') +
    rect(-3, h * 0.7, w + 6, h * 0.34, '#1B1140') +
    line(`M${n(w * 0.78)} ${n(h * 0.72)}Q${n(w * 0.74)} ${n(h * 0.5)} ${n(w * 0.77)} ${n(h * 0.34)}`, '#1B1140', 1.6) +
    range(6)
      .map((i) => at(w * 0.77, h * 0.34, w / 40, path('M0 0Q6 -5 12 0Q6 -2 0 0Z', '#1B1140'), [-170, -135, -95, -55, -15, 20][i]))
      .join(''),

  'paw-keyring': (w, h) =>
    rect(-3, -3, w + 6, h + 6, '#FFE5EC') +
    scatter(95, 0, 0, w, h, 14, 0.45, paw('#FFC2D1')) +
    at(w / 2, h * 0.36, w / 26, paw('#D6336C')) +
    rect(w * 0.08, h * 0.62, w * 0.84, h * 0.24, '#FFFFFF', 'rx="4"'),

  'house-sign': (w, h) => {
    const branch =
      line('M0 40Q4 12 30 0', '#3E5C45', 1.4) +
      range(9)
        .map((i) => at(1 + i * i * 0.34, 38 - i * 4.6, 1.2, leaf(i % 2 ? '#5B8266' : '#3E5C45', '#CFE0C3'), i % 2 ? 0 : -130))
        .join('');
    return (
      rect(-3, -3, w + 6, h + 6, '#F7F3E8') +
      rect(4, 4, w - 8, h - 8, 'none', 'stroke="#3E5C45" stroke-width="1.6" rx="6"') +
      at(6, 8, h / 120, branch) +
      at(w - 6, h - 8, h / 120, branch, 180) +
      at(w * 0.86, h * 0.2, h / 110, flower('#D98C5F', '#F7E1A0')) +
      at(w * 0.14, h * 0.8, h / 110, flower('#D98C5F', '#F7E1A0'))
    );
  },
};

/** The SVG file for one template: trim plus bleed, in millimetres. */
export function artSvg(key: string, w: number, h: number, bleed: number): string {
  const draw = ART[key];
  if (!draw) throw new Error(`No artwork for template ${key}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-bleed} ${-bleed} ${w + 2 * bleed} ${h + 2 * bleed}" width="${w + 2 * bleed}mm" height="${h + 2 * bleed}mm">${draw(w, h)}</svg>`;
}
