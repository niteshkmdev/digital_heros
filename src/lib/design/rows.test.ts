import { beforeAll, describe, expect, it } from 'vitest';
import { loadFontsFor, type FontSet } from './font-loader';
import { checkRow } from './rows';
import { addText, blankScene, updateElement } from './scene-ops';
import { useDiskFonts } from '@/test/fonts';

beforeAll(() => useDiskFonts());

describe('checkRow', () => {
  let fonts: FontSet;
  beforeAll(async () => {
    fonts = await loadFontsFor([{ font: 'Jost', weight: 600 }]);
  });
  const make = () => {
    const { scene, id } = addText(blankScene({ widthMm: 100, heightMm: 50 }, { bleedMm: 3, safeMm: 4 }));
    return updateElement(scene, id, { csvColumn: 'name', label: 'Name', widthMm: 30, heightMm: 12, minPt: 10, sizePt: 24 });
  };
  it('passes a short value and flags one that cannot fit', () => {
    const scene = make();
    expect(checkRow(scene, fonts, { name: 'Ana' })).toBeNull();
    expect(checkRow(scene, fonts, { name: 'Alexandrina Maximilianovna Featherstonehaugh' })).toMatch(/does not fit/);
  });
  it('flags letters the font cannot draw', () => {
    expect(checkRow(make(), fonts, { name: '日本' })).toMatch(/cannot draw/);
  });
});
