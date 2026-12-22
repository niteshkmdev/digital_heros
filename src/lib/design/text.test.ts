import { beforeAll, describe, expect, it } from 'vitest';
import { useDiskFonts } from '@/test/fonts';
import { loadFont, type LoadedFont } from './font-loader';
import { FONT_FAMILIES, isAllowedFont, nearestWeight } from './fonts';
import { drawText, fitText, layoutText, LINE_HEIGHT_EM, MIN_TRACKING_EM, MM_PER_PT } from './text';

let jost: LoadedFont;
let barlow: LoadedFont;
beforeAll(async () => {
  useDiskFonts();
  jost = await loadFont('Jost', 600);
  barlow = await loadFont('Barlow Condensed', 800);
});

const base: { sizePt: number; minPt: number; trackingEm: number; fit: 'shrink' | 'none'; widthMm: number; heightMm: number; align: 'left' | 'center' | 'right' } = { sizePt: 16, minPt: 6, trackingEm: 0, fit: 'shrink', widthMm: 50, heightMm: 12, align: 'center' };
/** Horizontal extent of a path in mm, from its numbers (control points are close enough for these checks). */
const extent = (d: string) => {
  const xs: number[] = [];
  d.replace(/([MLCQ])([^MLCQZ]*)/g, (_m, _t, args: string) => {
    const nums = args.trim().split(/[ ,]+/).map(Number);
    for (let i = 0; i < nums.length; i += 2) xs.push(nums[i]);
    return '';
  });
  return { min: Math.min(...xs), max: Math.max(...xs) };
};

describe('fonts', () => {
  it('has the eight agreed families, each with licensed files', () => {
    expect(FONT_FAMILIES.map((f) => f.name)).toEqual(['Jost', 'IBM Plex Sans', 'Barlow Condensed', 'Playfair Display', 'Roboto Slab', 'Pacifico', 'Nunito', 'IBM Plex Mono']);
  });
  it('knows which weights exist and picks the nearest otherwise', () => {
    expect(isAllowedFont('Jost', 600)).toBe(true);
    expect(isAllowedFont('Jost', 700)).toBe(false);
    expect(isAllowedFont('Comic Sans', 400)).toBe(false);
    expect(nearestWeight('Jost', 700)).toBe(600);
    expect(nearestWeight('Pacifico', 800)).toBe(400);
  });
  it('loads every family and weight in both script files', async () => {
    for (const f of FONT_FAMILIES) for (const w of f.weights) expect((await loadFont(f.name, w)).faces).toHaveLength(2);
  });
});

describe('layout', () => {
  it('measures a line the way the font library does, kerning included', () => {
    for (const text of ['Ananya R.', 'AVATAR To', 'Venkatanarasimharaju K.']) {
      const ours = layoutText(jost, text).lines[0].widthEm;
      const lib = jost.faces[0].getAdvanceWidth(text, jost.faces[0].unitsPerEm, { kerning: true }) / jost.faces[0].unitsPerEm;
      expect(ours).toBeCloseTo(lib, 3);
    }
  });
  it('finds letters in the second script file and reports ones no file has', () => {
    expect(layoutText(jost, 'Žuži Łukasz Ñandú').missing).toEqual([]);
    expect(layoutText(jost, 'नमस्ते').missing.length).toBeGreaterThan(0);
  });
  it('splits lines at newlines only', () => {
    expect(layoutText(jost, 'one\ntwo\nthree').lines).toHaveLength(3);
    expect(layoutText(jost, 'a very long single line with spaces').lines).toHaveLength(1);
  });
});

describe('fitText (PRD section 7)', () => {
  const fit = (text: string, over: Partial<typeof base> = {}, font = jost) => fitText(layoutText(font, text), { ...base, ...over });

  it('leaves text that fits alone', () => {
    expect(fit('Asha')).toMatchObject({ sizePt: 16, trackingEm: 0, overflow: false });
  });
  it('shrinks long text to the largest size that fits, never above the chosen size', () => {
    const r = fit('Venkatanarasimharaju K.');
    expect(r.overflow).toBe(false);
    expect(r.sizePt).toBeLessThan(16);
    expect(r.sizePt).toBeGreaterThanOrEqual(6);
    expect(r.widthMm).toBeLessThanOrEqual(50);
    // and it is the largest one-decimal size: a tenth bigger would not fit
    const bigger = fitText(layoutText(jost, 'Venkatanarasimharaju K.'), { ...base, sizePt: r.sizePt + 0.1, fit: 'none' });
    expect(bigger.overflow).toBe(true);
  });
  it('tightens tracking once the minimum size is reached', () => {
    const text = 'Venkatanarasimharaju Subramaniam';
    // the natural width at the smallest allowed size, then a box 3% narrower than that
    const natural = fit(text, { sizePt: 14, minPt: 14, fit: 'none', widthMm: 1000 });
    const r = fit(text, { minPt: 14, widthMm: natural.widthMm * 0.97 });
    expect(r.sizePt).toBe(14);
    expect(r.trackingEm).toBeLessThan(0);
    expect(r.trackingEm).toBeGreaterThanOrEqual(MIN_TRACKING_EM);
    expect(r.overflow).toBe(false);
  });
  it('flags overflow instead of cutting text off', () => {
    const r = fit('Venkatanarasimharaju Subramaniam Iyer', { minPt: 14, widthMm: 20 });
    expect(r).toMatchObject({ sizePt: 14, trackingEm: MIN_TRACKING_EM, overflow: true });
  });
  it('does nothing when fitting is switched off, except report overflow', () => {
    expect(fit('Venkatanarasimharaju K.', { fit: 'none' })).toMatchObject({ sizePt: 16, overflow: true });
    expect(fit('Asha', { fit: 'none' }).overflow).toBe(false);
  });
  it('respects height as well as width', () => {
    const r = fit('one\ntwo\nthree', { widthMm: 80, heightMm: 3 * LINE_HEIGHT_EM * 10 * MM_PER_PT });
    expect(r.sizePt).toBeLessThanOrEqual(10);
    expect(r.heightMm).toBeLessThanOrEqual(3 * LINE_HEIGHT_EM * 10 * MM_PER_PT + 1e-6);
  });
  it('a bib number in a condensed font fits and a long one shrinks', () => {
    expect(fitText(layoutText(barlow, '1047'), { ...base, sizePt: 72, minPt: 20, widthMm: 120, heightMm: 40 }).overflow).toBe(false);
    // 72 pt is 25 mm tall, so a 40 mm box takes it as it is
    expect(fitText(layoutText(barlow, '1047'), { ...base, sizePt: 72, minPt: 20, widthMm: 120, heightMm: 40 }).sizePt).toBe(72);
    const long = fitText(layoutText(barlow, '1047 1048 1049 1050'), { ...base, sizePt: 72, minPt: 20, widthMm: 120, heightMm: 60 });
    expect(long.sizePt).toBeLessThan(72);
    expect(long.widthMm).toBeLessThanOrEqual(120);
  });
});

describe('drawText', () => {
  it('returns closed outlines with no broken numbers', () => {
    const out = drawText(jost, 'Asha 12', base);
    expect(out.d.startsWith('M')).toBe(true);
    expect(out.d).not.toMatch(/NaN|Infinity|undefined/);
    expect(out.d).toMatch(/Z/);
  });
  it('is deterministic', () => {
    expect(drawText(jost, 'Asha', base).d).toBe(drawText(jost, 'Asha', base).d);
  });
  it('aligns left, centre and right inside the box', () => {
    const left = extent(drawText(jost, 'Asha', { ...base, align: 'left' }).d);
    const centre = extent(drawText(jost, 'Asha', { ...base, align: 'center' }).d);
    const right = extent(drawText(jost, 'Asha', { ...base, align: 'right' }).d);
    expect(left.min).toBeLessThan(1.5);
    expect((centre.min + centre.max) / 2).toBeCloseTo(25, 0);
    expect(right.max).toBeGreaterThan(48.5);
    expect(right.max).toBeLessThanOrEqual(50.5);
  });
  it('keeps text inside the box when it fits', () => {
    const e = extent(drawText(jost, 'Venkatanarasimharaju K.', base).d);
    expect(e.min).toBeGreaterThanOrEqual(-0.5);
    expect(e.max).toBeLessThanOrEqual(50.5);
  });
});
