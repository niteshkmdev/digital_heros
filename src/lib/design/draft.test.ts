import { describe, expect, it } from 'vitest';
import { parseDraft } from './draft';
import { blankScene, fitSceneToSize, addText } from './scene-ops';

const scene = blankScene({ widthMm: 100, heightMm: 50 }, { bleedMm: 3, safeMm: 4 });
const draft = { v: 1, scene, templateId: null, name: 'x', selection: { qty: 10, options: { a: 'b' } }, productVersion: 1 };

describe('draft', () => {
  it('reads a good draft', () => expect(parseDraft(JSON.stringify(draft))?.selection.qty).toBe(10));
  it('ignores junk, wrong versions and broken scenes', () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft('{nope')).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, v: 2 }))).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, scene: { ...scene, widthMm: -1 } }))).toBeNull();
  });
});

describe('fitSceneToSize', () => {
  it('leaves a scene alone at the same size and scales layout otherwise', () => {
    const { scene: s } = addText(scene);
    expect(fitSceneToSize(s, 100, 50)).toBe(s);
    const big = fitSceneToSize(s, 200, 100);
    expect(big.widthMm).toBe(200);
    expect(big.elements[0].widthMm).toBeCloseTo(s.elements[0].widthMm * 2);
  });
});
