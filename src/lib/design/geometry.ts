import type { Scene, SceneElement } from './scene';

/**
 * Where things are, and the print-area rule (PRD section 6): customers can only work inside
 * the safe area, which is the trim box pulled in by the product's safe margin. For round and
 * oval templates it is the inset ellipse. All in millimetres.
 */
export type Point = { x: number; y: number };
export type Box = { x1: number; y1: number; x2: number; y2: number };
type Placed = Pick<SceneElement, 'xMm' | 'yMm' | 'widthMm' | 'heightMm' | 'rotationDeg'>;

const TOLERANCE = 0.01; // a hundredth of a millimetre, so rounding never makes a snug element "outside"

/** The four corners of the element's box after rotation about its centre. */
export function corners(el: Placed): Point[] {
  const cx = el.xMm + el.widthMm / 2;
  const cy = el.yMm + el.heightMm / 2;
  const a = (el.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const dx = (sx * el.widthMm) / 2;
    const dy = (sy * el.heightMm) / 2;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

export function bounds(el: Placed): Box {
  const c = corners(el);
  return { x1: Math.min(...c.map((p) => p.x)), y1: Math.min(...c.map((p) => p.y)), x2: Math.max(...c.map((p) => p.x)), y2: Math.max(...c.map((p) => p.y)) };
}

export const safeBox = (scene: Pick<Scene, 'widthMm' | 'heightMm' | 'safeMm'>): Box => ({
  x1: scene.safeMm,
  y1: scene.safeMm,
  x2: scene.widthMm - scene.safeMm,
  y2: scene.heightMm - scene.safeMm,
});

type SceneShape = Pick<Scene, 'widthMm' | 'heightMm' | 'safeMm' | 'shape'>;

const inEllipse = (p: Point, scene: SceneShape) => {
  const a = scene.widthMm / 2 - scene.safeMm;
  const b = scene.heightMm / 2 - scene.safeMm;
  if (a <= 0 || b <= 0) return false;
  const dx = (p.x - scene.widthMm / 2) / a;
  const dy = (p.y - scene.heightMm / 2) / b;
  return dx * dx + dy * dy <= 1 + 1e-6;
};

/** True when the whole rotated box is inside the safe area. */
export function insideSafe(scene: SceneShape, el: Placed): boolean {
  if (scene.shape === 'rect') {
    const s = safeBox(scene);
    const b = bounds(el);
    return b.x1 >= s.x1 - TOLERANCE && b.y1 >= s.y1 - TOLERANCE && b.x2 <= s.x2 + TOLERANCE && b.y2 <= s.y2 + TOLERANCE;
  }
  // an ellipse is convex, so a box is inside when its four corners are
  return corners(el).every((p) => inEllipse(p, scene));
}

/** Moves an element the shortest way into the safe area; shrinks it first if it is simply too big. */
export function constrainToSafe<T extends Placed>(scene: SceneShape, el: T): T {
  let out = { ...el };
  if (insideSafe(scene, out)) return out;

  if (scene.shape === 'rect') {
    const s = safeBox(scene);
    // too big for the area even when centred: scale about its centre until it fits
    const fitScale = (() => {
      let lo = 0.02;
      let hi = 1;
      const test = (k: number) => {
        const w = out.widthMm * k;
        const h = out.heightMm * k;
        const b = bounds({ ...out, xMm: out.xMm + (out.widthMm - w) / 2, yMm: out.yMm + (out.heightMm - h) / 2, widthMm: w, heightMm: h });
        return b.x2 - b.x1 <= s.x2 - s.x1 + TOLERANCE && b.y2 - b.y1 <= s.y2 - s.y1 + TOLERANCE;
      };
      if (test(1)) return 1;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (test(mid)) lo = mid;
        else hi = mid;
      }
      return lo;
    })();
    if (fitScale < 1) {
      out = { ...out, xMm: out.xMm + (out.widthMm * (1 - fitScale)) / 2, yMm: out.yMm + (out.heightMm * (1 - fitScale)) / 2, widthMm: out.widthMm * fitScale, heightMm: out.heightMm * fitScale };
    }
    const b = bounds(out);
    let dx = 0;
    let dy = 0;
    if (b.x1 < s.x1) dx = s.x1 - b.x1;
    else if (b.x2 > s.x2) dx = s.x2 - b.x2;
    if (b.y1 < s.y1) dy = s.y1 - b.y1;
    else if (b.y2 > s.y2) dy = s.y2 - b.y2;
    return { ...out, xMm: out.xMm + dx, yMm: out.yMm + dy };
  }

  // round and oval: slide toward the centre until inside, then shrink if even the centre is too tight
  const cx = scene.widthMm / 2;
  const cy = scene.heightMm / 2;
  // k scales the box about its own centre; t slides that centre toward the middle of the scene (0 = middle, 1 = where it was)
  const place = (k: number, t: number, o: T): T => {
    const w = o.widthMm * k;
    const h = o.heightMm * k;
    const offX = o.xMm + o.widthMm / 2 - cx;
    const offY = o.yMm + o.heightMm / 2 - cy;
    return { ...o, widthMm: w, heightMm: h, xMm: cx + offX * t - w / 2, yMm: cy + offY * t - h / 2 };
  };
  for (const k of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1]) {
    if (!insideSafe(scene, place(k, 0, out))) continue;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (insideSafe(scene, place(k, mid, out))) lo = mid;
      else hi = mid;
    }
    return place(k, lo, out);
  }
  return out;
}

/**
 * D48: the layout follows a resized template. Positions and boxes scale with each axis; text
 * sizes and line widths scale with the smaller ratio so letters keep their shape.
 */
export function scaleScene(scene: Scene, widthMm: number, heightMm: number): Scene {
  const sx = widthMm / scene.widthMm;
  const sy = heightMm / scene.heightMm;
  const k = Math.min(sx, sy);
  return {
    ...scene,
    widthMm,
    heightMm,
    cornerMm: scene.cornerMm * k,
    elements: scene.elements.map((el) => {
      const placed = { xMm: el.xMm * sx, yMm: el.yMm * sy, widthMm: el.widthMm * sx, heightMm: el.heightMm * sy };
      if (el.kind === 'text') return { ...el, ...placed, sizePt: el.sizePt * k, minPt: el.minPt * k, maxPt: el.maxPt * k };
      if (el.kind === 'shape') return { ...el, ...placed, strokeMm: el.strokeMm * k };
      return { ...el, ...placed };
    }),
  };
}

/** Dots per inch an image ends up at, given how large it is placed. Null for vector files. */
export function effectiveDpi(el: { srcWidthPx: number; srcHeightPx: number; widthMm: number; heightMm: number }): number | null {
  if (el.srcWidthPx <= 0 || el.srcHeightPx <= 0) return null;
  // the image is fitted inside its box without distortion, so the smaller millimetres-per-pixel decides
  const mmPerPx = Math.min(el.widthMm / el.srcWidthPx, el.heightMm / el.srcHeightPx);
  return mmPerPx > 0 ? 25.4 / mmPerPx : null;
}

/** D50: warn when an image would print at less than half the product's resolution. */
export const isLowResolution = (el: Parameters<typeof effectiveDpi>[0], productDpi: number) => {
  const dpi = effectiveDpi(el);
  return dpi !== null && dpi < productDpi / 2;
};
