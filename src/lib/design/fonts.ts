/**
 * The fonts customers can use (D47). All are free for commercial use and embeddable. The files
 * live in `public/fonts/` (made by `npm run fonts:sync` from the @fontsource packages) and are
 * read by the browser editor and by the print engine, so both draw the same shapes (D43).
 * Latin and Latin-extended only: Hindi and other complex scripts are a known limit.
 *
 * Each weight comes in two files because the source splits them by script. A letter such as
 * "ž" lives in the second one, so a font is really two files searched in order.
 */
export const FONT_SUBSETS = ['latin', 'latin-ext'] as const;
export type FontSubset = (typeof FONT_SUBSETS)[number];

export type FontFamily = {
  /** shown to customers and stored in scenes */
  name: string;
  /** @fontsource package and file prefix */
  pkg: string;
  category: 'Sans' | 'Serif' | 'Slab' | 'Script' | 'Rounded' | 'Mono' | 'Condensed';
  weights: readonly number[];
  licence: 'OFL-1.1' | 'Apache-2.0';
};

export const FONT_FAMILIES: readonly FontFamily[] = [
  { name: 'Jost', pkg: 'jost', category: 'Sans', weights: [400, 600, 800], licence: 'OFL-1.1' },
  { name: 'IBM Plex Sans', pkg: 'ibm-plex-sans', category: 'Sans', weights: [400, 600], licence: 'OFL-1.1' },
  { name: 'Barlow Condensed', pkg: 'barlow-condensed', category: 'Condensed', weights: [500, 800], licence: 'OFL-1.1' },
  { name: 'Playfair Display', pkg: 'playfair-display', category: 'Serif', weights: [400, 700], licence: 'OFL-1.1' },
  { name: 'Roboto Slab', pkg: 'roboto-slab', category: 'Slab', weights: [400, 700], licence: 'Apache-2.0' },
  { name: 'Pacifico', pkg: 'pacifico', category: 'Script', weights: [400], licence: 'OFL-1.1' },
  { name: 'Nunito', pkg: 'nunito', category: 'Rounded', weights: [400, 700], licence: 'OFL-1.1' },
  { name: 'IBM Plex Mono', pkg: 'ibm-plex-mono', category: 'Mono', weights: [400, 600], licence: 'OFL-1.1' },
];

export const FONT_NAMES = FONT_FAMILIES.map((f) => f.name) as [string, ...string[]];
export const DEFAULT_FONT = 'Jost';

export const findFamily = (name: string) => FONT_FAMILIES.find((f) => f.name === name);

/** True when this family and weight have font files. */
export const isAllowedFont = (family: string, weight: number) => Boolean(findFamily(family)?.weights.includes(weight));

/** The closest weight the family has, so a template that asks for 700 of a font with 600 still renders. */
export function nearestWeight(family: string, weight: number): number {
  const f = findFamily(family) ?? FONT_FAMILIES[0];
  return f.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), f.weights[0]);
}

export const fontPath = (family: string, weight: number, subset: FontSubset) => {
  const f = findFamily(family) ?? FONT_FAMILIES[0];
  return `/fonts/${f.pkg}-${subset}-${nearestWeight(family, weight)}.woff`;
};
