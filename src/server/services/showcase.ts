import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { loadFontsFor } from '@/lib/design/font-loader';
import { buildSvg, serializeSvg } from '@/lib/design/svg';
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
        const { node } = buildSvg(t.scene, { mode: 'preview', fonts, guides: false, imageHref: () => null, idSuffix: `-s${n++}` });
        out.push({
          id: t.id,
          name: t.name,
          product: { slug: p.slug, name: p.name },
          division: { slug: d.slug, name: d.name },
          widthMm: t.widthMm,
          heightMm: t.heightMm,
          sizePresetCode: t.sizePresetCode,
          svg: serializeSvg(node),
        });
      }
    }
  }
  return out;
}
