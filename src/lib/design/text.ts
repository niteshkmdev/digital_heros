import type { Glyph, PathCommand } from './opentype';
import type { LoadedFont } from './font-loader';

/**
 * Text as shapes (D43). The same code measures, fits and outlines text in the editor and in the
 * print engine, so what fits on screen fits in print. Everything is in millimetres.
 *
 * Layout rules, kept deliberately simple so they are identical everywhere:
 * - a line is the letters drawn left to right with the font's own kerning, plus tracking
 *   between letters (not after the last one, so centred text is truly centred)
 * - lines break only at "\n"; each line box is LINE_HEIGHT_EM tall; the block sits in the middle of its box
 * - no ligatures: every letter is its own shape
 */
export const MM_PER_PT = 25.4 / 72;
export const LINE_HEIGHT_EM = 1.2;
/** Tracking is never tightened below this to make text fit (PRD: tracking is a fitting tool, but letters must stay readable). */
export const MIN_TRACKING_EM = -0.05;

type Placed = { glyph: Glyph; face: number; xEm: number };
type Line = { glyphs: Placed[]; widthEm: number; text: string };

/** Which characters no font file could draw; the editor warns about them. */
export type Layout = { lines: Line[]; missing: string[] };

const glyphFor = (font: LoadedFont, ch: string): { glyph: Glyph; face: number; found: boolean } => {
  for (let i = 0; i < font.faces.length; i++) {
    const index = font.faces[i].charToGlyphIndex(ch);
    if (index > 0) return { glyph: font.faces[i].glyphs.get(index), face: i, found: true };
  }
  // draw the font's own "missing letter" box so the gap is visible, and report it
  return { glyph: font.faces[0].glyphs.get(0), face: 0, found: false };
};

/** Positions every letter of every line in em units (1 em = the font size), before any tracking. */
export function layoutText(font: LoadedFont, text: string): Layout {
  const missing = new Set<string>();
  const lines: Line[] = text.split('\n').map((line) => {
    const placed: Placed[] = [];
    let x = 0;
    let prev: Placed | null = null;
    for (const ch of Array.from(line)) {
      const { glyph, face, found } = glyphFor(font, ch);
      if (!found && ch.trim()) missing.add(ch);
      const upm = font.faces[face].unitsPerEm;
      if (prev && prev.face === face) x += font.faces[face].getKerningValue(prev.glyph, glyph) / upm;
      const p: Placed = { glyph, face, xEm: x };
      placed.push(p);
      x += (glyph.advanceWidth ?? 0) / upm;
      prev = p;
    }
    return { glyphs: placed, widthEm: x, text: line };
  });
  return { lines, missing: [...missing] };
}

/** Width of a line in em once tracking is added between its letters. */
const lineWidthEm = (line: Line, trackingEm: number) => line.widthEm + Math.max(0, line.glyphs.length - 1) * trackingEm;

export type FitInput = {
  sizePt: number;
  minPt: number;
  trackingEm: number;
  fit: 'shrink' | 'none';
  widthMm: number;
  heightMm: number;
};
export type FitResult = { sizePt: number; trackingEm: number; overflow: boolean; widthMm: number; heightMm: number };

/**
 * PRD section 7: make variable text fit its box.
 *  1. draw at the chosen size; done if it fits
 *  2. otherwise the largest size that fits, but not below the minimum
 *  3. at the minimum size, tighten tracking down to the floor
 *  4. still too big: flag overflow (never cut off silently)
 * Widths and heights grow in step with the size, so step 2 is one division, not a search.
 */
export function fitText(layout: Layout, input: FitInput): FitResult {
  const eps = 1e-6;
  const lineCount = Math.max(1, layout.lines.length);
  const measure = (sizePt: number, tracking: number) => {
    const em = sizePt * MM_PER_PT;
    const w = Math.max(0, ...layout.lines.map((l) => lineWidthEm(l, tracking))) * em;
    return { widthMm: w, heightMm: lineCount * LINE_HEIGHT_EM * em };
  };
  const fits = (m: { widthMm: number; heightMm: number }) => m.widthMm <= input.widthMm + eps && m.heightMm <= input.heightMm + eps;

  let sizePt = input.sizePt;
  let tracking = input.trackingEm;
  let m = measure(sizePt, tracking);
  if (input.fit === 'none' || fits(m)) return { sizePt, trackingEm: tracking, overflow: !fits(m), ...m };

  // 2. shrink: the largest size, to a tenth of a point, at which both width and height fit
  const scale = Math.min(m.widthMm > 0 ? input.widthMm / m.widthMm : Infinity, m.heightMm > 0 ? input.heightMm / m.heightMm : Infinity);
  sizePt = Math.max(input.minPt, Math.floor(sizePt * scale * 10) / 10);
  m = measure(sizePt, tracking);
  if (fits(m)) return { sizePt, trackingEm: tracking, overflow: false, ...m };

  // 3. at the smallest size, tighten the letter spacing just enough, down to the floor
  if (m.heightMm <= input.heightMm + eps) {
    const em = sizePt * MM_PER_PT;
    const needed = layout.lines
      .filter((l) => l.glyphs.length > 1)
      .map((l) => (input.widthMm / em - l.widthEm) / (l.glyphs.length - 1));
    const wanted = needed.length ? Math.min(...needed) : tracking;
    tracking = Math.max(MIN_TRACKING_EM, Math.min(tracking, Math.floor(wanted * 1000) / 1000));
    m = measure(sizePt, tracking);
  }
  // 4. whatever is left is reported, not hidden
  return { sizePt, trackingEm: tracking, overflow: !fits(m), ...m };
}

const n = (v: number) => {
  const r = Math.round(v * 1000) / 1000; // thousandths of a millimetre
  return Object.is(r, -0) ? '0' : String(r);
};

const commandToPath = (c: PathCommand): string => {
  switch (c.type) {
    case 'M':
    case 'L':
      return `${c.type}${n(c.x)} ${n(c.y)}`;
    case 'C':
      return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
    case 'Q':
      return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
    case 'Z':
      return 'Z';
  }
};

export type DrawInput = FitInput & { align: 'left' | 'center' | 'right' };
export type DrawnText = FitResult & { d: string; missing: string[] };

/**
 * Fits the text and returns its outlines as one SVG path, in millimetres with the origin at
 * the top-left of the element's box. The caller moves and rotates it into place.
 */
export function drawText(font: LoadedFont, text: string, input: DrawInput): DrawnText {
  const layout = layoutText(font, text);
  const fit = fitText(layout, input);
  const em = fit.sizePt * MM_PER_PT;
  const lineBox = LINE_HEIGHT_EM * em;
  const top = (input.heightMm - lineBox * layout.lines.length) / 2;
  const parts: string[] = [];

  layout.lines.forEach((line, i) => {
    const widthMm = lineWidthEm(line, fit.trackingEm) * em;
    const x0 = input.align === 'left' ? 0 : input.align === 'right' ? input.widthMm - widthMm : (input.widthMm - widthMm) / 2;
    for (const [gi, placed] of line.glyphs.entries()) {
      const face = font.faces[placed.face];
      // centre the font's ascent-to-descent band inside the line box, then sit the letters on the baseline
      const bandEm = (face.ascender - face.descender) / face.unitsPerEm;
      const baselineMm = top + i * lineBox + (lineBox - bandEm * em) / 2 + (face.ascender / face.unitsPerEm) * em;
      const x = x0 + (placed.xEm + gi * fit.trackingEm) * em;
      // glyph.getPath draws at (x, baseline) scaled to the font size in millimetres, y pointing down
      // TrueType outlines arrive without explicit close commands; every contour is closed here
      let open = false;
      for (const cmd of placed.glyph.getPath(x, baselineMm, em).commands) {
        if (cmd.type === 'M' && open) parts.push('Z');
        parts.push(commandToPath(cmd));
        open = cmd.type !== 'Z';
      }
      if (open) parts.push('Z');
    }
  });
  return { ...fit, d: parts.join(''), missing: layout.missing };
}
