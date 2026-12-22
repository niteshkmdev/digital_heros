import { beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { loadFontsFor } from '@/lib/design/font-loader';
import { addText, blankScene, updateElement } from '@/lib/design/scene-ops';
import { buildSvg } from '@/lib/design/svg';
import type { Scene } from '@/lib/design/scene';
import { MAX_PNG_SIDE_PX, pictureHref, renderPdf, renderPng, registerServerFonts } from './render';

const scene = (): Scene => {
  const base = { ...blankScene({ widthMm: 100, heightMm: 60 }, { bleedMm: 3, safeMm: 4 }), background: { colour: '#FBE9F1' } };
  const a = addText(base, 'Ananya R. 1047');
  return updateElement(a.scene, a.id, { rotationDeg: 15, widthMm: 60, heightMm: 14, sizePt: 30, colour: '#C40F5E' });
};
const page = { widthMm: 100, heightMm: 60, bleedMm: 3 };

describe('print renderers', () => {
  let node: ReturnType<typeof buildSvg>['node'];
  beforeAll(async () => {
    registerServerFonts();
    const s = scene();
    node = buildSvg(s, { mode: 'print', fonts: await loadFontsFor([{ font: 'Jost', weight: 600 }]), imageHref: () => null }).node;
  });

  it('PDF is one page of trim plus bleed with trim and bleed boxes', async () => {
    const pdf = Buffer.from(await renderPdf(node, page, 'test')).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    const mm = 72 / 25.4;
    const media = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)!;
    expect(Number(media[1])).toBeCloseTo(106 * mm, 1);
    expect(Number(media[2])).toBeCloseTo(66 * mm, 1);
    const trim = /\/TrimBox \[([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)\]/.exec(pdf)!;
    expect(Number(trim[1])).toBeCloseTo(3 * mm, 1);
    expect(Number(trim[3])).toBeCloseTo(103 * mm, 1);
    expect(pdf).toMatch(/\/BleedBox/);
    expect((pdf.match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
  });

  it('PNG has the pixel size and density of the product dpi', async () => {
    const png = await renderPng(node, page, 300);
    const meta = await sharp(png).metadata();
    expect(meta.width).toBe(Math.round((106 / 25.4) * 300));
    expect(meta.height).toBe(Math.round((66 / 25.4) * 300));
    expect(meta.density).toBeCloseTo(300, 0);
    // the corner is the background colour, the text is drawn somewhere in the middle
    const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // colour conversion in the rasteriser may be one level off\n    [0xfb, 0xe9, 0xf1].forEach((v, i) => expect(Math.abs(data[i] - v)).toBeLessThanOrEqual(1));
    expect(new Set(Array.from({ length: data.length / 3 }, (_, i) => data[i * 3])).size).toBeGreaterThan(2);
  });

  it('refuses a PNG that would be too large', async () => {
    await expect(renderPng(node, { widthMm: 3000, heightMm: 3000, bleedMm: 3 }, 600)).rejects.toThrow(String(MAX_PNG_SIDE_PX));
  });

  it('turns vector and webp pictures into PNG data', async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>');
    expect(await pictureHref(svg, 'svg', 25.4, 100)).toMatch(/^data:image\/png;base64,/);
    const webp = new Uint8Array(
      await sharp({ create: { width: 4, height: 4, channels: 3, background: '#f00' } })
        .webp()
        .toBuffer(),
    );
    expect(await pictureHref(webp, 'webp', 10, 100)).toMatch(/^data:image\/png;base64,/);
  });
});
