import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { loadFontsFor } from '@/lib/design/font-loader';
import { buildSvg, serializeSvg } from '@/lib/design/svg';
import { LOGOS, type LogoSample } from '@/lib/logos';
import { mockupSvg } from '@/lib/mockup';
import { registerServerFonts } from '@/server/print/render';
import { CATALOGUE_TAG, getCatalogue } from './catalogue';
import { getProductTemplates } from './templates';

/** One piece of sample work: a live template drawn by the same renderer as the designer and the print engine (D98). */
export type ShowcaseItem = {
  id: string;
  name: string;
  product: { slug: string; name: string };
  division: { slug: string; name: string };
  widthMm: number;
  heightMm: number;
  /** a named size of the product, when the template is made for one */
  sizePresetCode: string | null;
  /** markup of the drawing; ours alone, built from numbers and outlined text */
  svg: string;
  /** the same drawing on the product it is printed on (D105) */
  mockup: string;
};

/**
 * Sample work for the home page, product pages and gallery. Cached with the catalogue and
 * cleared whenever a product or template is saved. No photographs exist, so nothing here pretends to be one.
 */
export async function getShowcase(): Promise<ShowcaseItem[]> {
  'use cache';
  cacheTag(CATALOGUE_TAG);
  cacheLife('hours');
  registerServerFonts();
  const out: ShowcaseItem[] = [];
  let n = 0;
  for (const d of await getCatalogue()) {
    for (const p of d.products) {
      const { templates } = await getProductTemplates(p.slug).catch(() => ({ templates: [] }));
      for (const t of templates) {
        const fonts = await loadFontsFor(t.scene.elements.flatMap((e) => (e.kind === 'text' ? [{ font: e.font, weight: e.weight }] : [])));
        // a suffix keeps clip-path ids apart when many drawings share one page
        const i = n++;
        const draw = (suffix: string) =>
          buildSvg(t.scene, { mode: 'preview', fonts, guides: false, imageHref: (id) => `/api/v1/template-art/${id}`, idSuffix: suffix }).node;
        out.push({
          id: t.id,
          name: t.name,
          product: { slug: p.slug, name: p.name },
          division: { slug: d.slug, name: d.name },
          widthMm: t.widthMm,
          heightMm: t.heightMm,
          sizePresetCode: t.sizePresetCode,
          svg: serializeSvg(draw(`-s${i}`)),
          mockup: mockupSvg(p.artKey, draw(`-m${i}`), `mk${i}`),
        });
      }
    }
  }
  return out;
}

export type LogoArt = { slug: string; name: string; trade: string; svg: string };

/** The mark with its lettering set by the shared renderer, so the gallery shows the real fonts. */
async function drawLogo(logo: LogoSample): Promise<LogoArt> {
  const elements = logo.texts.map((t, i) => ({
    id: `${logo.slug}-${i}`,
    kind: 'text' as const,
    key: null,
    xMm: 4,
    yMm: t.y - t.sizePt * 0.25,
    widthMm: 92,
    heightMm: t.sizePt * 0.5,
    rotationDeg: 0,
    locked: true,
    text: t.text,
    font: t.font,
    weight: t.weight,
    sizePt: t.sizePt,
    minPt: 4,
    maxPt: t.sizePt,
    trackingEm: t.tracking ?? 0,
    align: 'center' as const,
    colour: t.colour,
    fit: 'shrink' as const,
    csvColumn: null,
  }));
  const fonts = await loadFontsFor(elements.map((e) => ({ font: e.font, weight: e.weight })));
  const scene = {
    v: 1 as const,
    widthMm: 100,
    heightMm: 80,
    shape: 'rect' as const,
    cornerMm: 0,
    bleedMm: 0,
    safeMm: 0,
    background: { colour: logo.background },
    elements,
  };
  const { node } = buildSvg(scene, { mode: 'preview', fonts, guides: false, imageHref: () => null, idSuffix: `-l-${logo.slug}` });
  const svg = serializeSvg(node);
  // the mark goes under the lettering, straight after the definitions
  return { slug: logo.slug, name: logo.name, trade: logo.trade, svg: svg.replace('</svg>', `${logo.mark}</svg>`) };
}

export async function getLogos(): Promise<LogoArt[]> {
  'use cache';
  cacheLife('days');
  registerServerFonts();
  return Promise.all(LOGOS.map(drawLogo));
}
