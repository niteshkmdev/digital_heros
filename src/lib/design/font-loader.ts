import { FONT_SUBSETS, fontPath, nearestWeight } from './fonts';
import { parseFont, type Font } from './opentype';

/**
 * Loads and caches fonts (D43). A "font" here is one family at one weight: the Latin file and
 * the Latin-extended file, searched in that order for every letter.
 *
 * Where the bytes come from depends on who is asking: the browser fetches `/fonts/...`; the
 * server (print engine, tests) registers a reader for `public/fonts/`.
 */
export type FontBytes = (path: string) => Promise<ArrayBuffer>;

let readBytes: FontBytes = async (path) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load font ${path} (${res.status}).`);
  return res.arrayBuffer();
};

/** Server and test code point the loader at the files on disk. */
export function setFontSource(reader: FontBytes) {
  readBytes = reader;
  cache.clear();
}

export type LoadedFont = { family: string; weight: number; faces: Font[] };

const cache = new Map<string, Promise<LoadedFont>>();

export function loadFont(family: string, weight: number): Promise<LoadedFont> {
  const w = nearestWeight(family, weight);
  const key = `${family}|${w}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = Promise.all(FONT_SUBSETS.map(async (subset) => parseFont(await readBytes(fontPath(family, w, subset))))).then((faces) => ({ family, weight: w, faces }));
    // a failed load must not stick: the next try asks again
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
  }
  return hit;
}

/** Loads every font a list of text elements uses, ready for the (synchronous) renderer. */
export async function loadFontsFor(items: { font: string; weight: number }[]): Promise<FontSet> {
  const unique = [...new Map(items.map((i) => [`${i.font}|${nearestWeight(i.font, i.weight)}`, i])).values()];
  const loaded = await Promise.all(unique.map((i) => loadFont(i.font, i.weight)));
  return new Map(loaded.map((f) => [`${f.family}|${f.weight}`, f]));
}

/** Fonts already loaded, by "family|weight". */
export type FontSet = Map<string, LoadedFont>;
export const fontKey = (family: string, weight: number) => `${family}|${nearestWeight(family, weight)}`;
