import { describe, expect, it } from 'vitest';
import { insideSafe } from '@/lib/design/geometry';
import { ART, artSvg } from './art';
import { DIVISIONS, PRODUCTS, TAX_CLASSES } from './data';

const unique = (list: string[]) => new Set(list).size === list.length;

describe('seed data', () => {
  it('has the six divisions of the PRD, each with a live product', () => {
    expect(DIVISIONS.map((d) => d.slug)).toEqual(['labels', 'numbers', 'mtb', 'stamps', 'trophies', 'laser']);
    for (const d of DIVISIONS) expect(PRODUCTS.some((p) => p.division === d.slug && p.status === 'live')).toBe(true);
  });

  it('has a drawing for every template, and no drawing without one', () => {
    const slugs = PRODUCTS.flatMap((p) => p.templates.map((t) => t.slug));
    expect(unique(slugs)).toBe(true);
    expect(Object.keys(ART).sort()).toEqual([...slugs].sort());
    for (const p of PRODUCTS) for (const t of p.templates) expect(artSvg(t.slug, t.widthMm, t.heightMm, p.print.bleedMm)).not.toMatch(/NaN|undefined|<text/);
  });

  it('has exactly one default tax class', () => {
    expect(TAX_CLASSES.filter((t) => t.isDefault)).toHaveLength(1);
  });

  describe.each(PRODUCTS.map((p) => [p.slug, p] as const))('%s', (_, p) => {
    it('has valid sizing', () => {
      const s = p.sizing;
      if (s.mode === 'free') {
        expect(s.min[0]).toBeLessThan(s.max[0]);
        expect(s.def[0]).toBeGreaterThanOrEqual(s.min[0]);
        expect(s.def[0]).toBeLessThanOrEqual(s.max[0]);
        expect(s.def[1]).toBeGreaterThanOrEqual(s.min[1]);
        expect(s.def[1]).toBeLessThanOrEqual(s.max[1]);
        expect(p.price.areaRatePaise).toBeGreaterThan(0);
      }
      if (s.mode === 'preset') {
        expect(s.presets.length).toBeGreaterThan(0);
        expect(s.presets.filter((x) => x.isDefault)).toHaveLength(1);
        expect(unique(s.presets.map((x) => x.code))).toBe(true);
      }
    });

    it('has options with unique keys and one default per choice', () => {
      expect(unique(p.options.map((o) => o.key))).toBe(true);
      for (const o of p.options.filter((x) => x.type === 'choice')) {
        expect(o.values?.length).toBeGreaterThan(0);
        expect(o.values!.filter((x) => x.isDefault)).toHaveLength(1);
        expect(unique(o.values!.map((x) => x.code))).toBe(true);
        for (const x of o.values!) if (x.priceMode === 'mult') expect(x.amount).toBeGreaterThan(0);
      }
    });

    it('has ascending discount tiers below 100%', () => {
      const mins = p.tiers.map(([q]) => q);
      expect([...mins].sort((a, b) => a - b)).toEqual(mins);
      expect(unique(mins.map(String))).toBe(true);
      for (const [, bp] of p.tiers) {
        expect(bp).toBeGreaterThan(0);
        expect(bp).toBeLessThan(10000);
      }
    });

    it('starts at a quantity it allows', () => {
      expect(p.qty.def).toBeGreaterThanOrEqual(p.qty.min);
      expect(p.qty.def).toBeLessThanOrEqual(p.qty.max);
    });

    it('keeps every placeholder inside the safe area, so a template saves without edits', () => {
      for (const t of p.templates) {
        const scene = { widthMm: t.widthMm, heightMm: t.heightMm, shape: t.shape ?? 'rect', safeMm: p.print.safeMm, bleedMm: p.print.bleedMm, cornerMm: 0 };
        const outside = t.placeholders.filter((x) => !insideSafe(scene, { xMm: x.x, yMm: x.y, widthMm: x.w, heightMm: x.h, rotationDeg: 0 }));
        expect(outside.map((x) => `${t.slug}.${x.key}`)).toEqual([]);
      }
    });

    it('has placeholders that sit inside their template with sane sizes', () => {
      for (const t of p.templates) {
        expect(unique(t.placeholders.map((x) => x.key))).toBe(true);
        for (const x of t.placeholders) {
          expect(x.x).toBeGreaterThanOrEqual(0);
          expect(x.x + x.w).toBeLessThanOrEqual(t.widthMm);
          expect(x.y).toBeGreaterThanOrEqual(0);
          expect(x.y + x.h).toBeLessThanOrEqual(t.heightMm);
          expect(x.minPt).toBeLessThanOrEqual(x.sizePt);
          expect(x.sizePt).toBeLessThanOrEqual(x.maxPt);
        }
      }
    });
  });
});
