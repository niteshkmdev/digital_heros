import type { FontSet } from './font-loader';
import type { Scene } from './scene';
import { buildSvg } from './svg';

/**
 * Checks one row of a merge list against the template: does every linked text fit and have
 * every letter it needs? The print engine reports the same things per file (section 08); this
 * lets a customer find problem rows before ordering.
 */
export function checkRow(scene: Scene, fonts: FontSet, row: Record<string, string>): string | null {
  const { report } = buildSvg(scene, { mode: 'print', fonts, imageHref: () => null, csvRow: row });
  const labelOf = (id: string) => scene.elements.find((e) => e.id === id)?.label ?? id;
  for (const r of Object.values(report)) {
    if (r.overflow) return `“${labelOf(r.id)}” does not fit`;
    if (r.missing?.length) return `“${labelOf(r.id)}” has letters the font cannot draw (${r.missing.join(' ')})`;
  }
  return null;
}
