import { describe, expect, it } from 'vitest';
import { editorReducer, initialEditor, HISTORY_LIMIT, type EditorAction } from './editor';
import type { Scene } from './scene';
import { addImage, addText, duplicateElement, findElement, isEditable, moveBy, newId, removeElement, reorder, updateElement } from './scene-ops';

const empty = (over: Partial<Scene> = {}): Scene => ({ v: 1, widthMm: 100, heightMm: 70, shape: 'rect', cornerMm: 0, bleedMm: 3, safeMm: 5, background: { colour: '#FFFFFF' }, elements: [], ...over });
const run = (actions: EditorAction[], scene = empty()) => actions.reduce(editorReducer, initialEditor(scene));
const uuid = '0b8f6c8e-5a1d-4a54-9a1e-0d9d2f6a7c11';

describe('scene operations', () => {
  it('adds text in the middle, inside the safe area, with unique ids', () => {
    const a = addText(empty());
    const b = addText(a.scene);
    expect(a.id).not.toBe(b.id);
    const t = findElement(b.scene, a.id)!;
    expect([t.xMm + t.widthMm / 2, t.yMm + t.heightMm / 2]).toEqual([50, 35]);
    expect(b.scene.elements).toHaveLength(2);
  });
  it('keeps text inside the safe area on a tiny template', () => {
    const { scene, id } = addText(empty({ widthMm: 40, heightMm: 20 }));
    const t = findElement(scene, id)!;
    expect(t.xMm).toBeGreaterThanOrEqual(5);
    expect(t.xMm + t.widthMm).toBeLessThanOrEqual(35);
  });
  it('places an image with its proportions and a sensible size', () => {
    const { scene, id } = addImage(empty(), { fileId: uuid, srcWidthPx: 800, srcHeightPx: 200 });
    const img = findElement(scene, id)!;
    expect(img.widthMm / img.heightMm).toBeCloseTo(4);
    expect(img.widthMm).toBeLessThanOrEqual(50);
  });
  it('moves, but never out of the safe area', () => {
    const { scene, id } = addText(empty());
    const moved = moveBy(scene, id, 500, -500);
    const t = findElement(moved, id)!;
    expect(t.xMm + t.widthMm).toBeLessThanOrEqual(95.01);
    expect(t.yMm).toBeGreaterThanOrEqual(4.99);
  });
  it('does not move locked elements or fixed art', () => {
    const { scene, id } = addText(empty());
    const locked = updateElement(scene, id, { locked: true });
    expect(isEditable(findElement(locked, id)!)).toBe(false);
    expect(moveBy(locked, id, 5, 5)).toBe(locked);
  });
  it('duplicates with an offset and a fresh id, removes and reorders', () => {
    const { scene, id } = addText(empty());
    const dup = duplicateElement(scene, id);
    expect(dup.id).not.toBe(id);
    expect(findElement(dup.scene, dup.id)!.xMm).toBeCloseTo(findElement(scene, id)!.xMm + 4);
    expect(removeElement(dup.scene, id).elements.map((e) => e.id)).toEqual([dup.id]);
    expect(reorder(dup.scene, id, 1).elements.map((e) => e.id)).toEqual([dup.id, id]);
    expect(reorder(dup.scene, id, -1)).toBe(dup.scene);
  });
  it('makes ids that are not in use', () => {
    const { scene } = addText(empty());
    expect(newId(scene, 'text')).not.toBe(scene.elements[0].id);
  });
});

describe('editor history', () => {
  it('undoes and redoes a change', () => {
    const { scene } = addText(empty());
    const s = run([{ type: 'apply', scene }, { type: 'undo' }]);
    expect(s.scene.elements).toHaveLength(0);
    expect(editorReducer(s, { type: 'redo' }).scene.elements).toHaveLength(1);
  });
  it('a new change clears what could be redone', () => {
    const a = addText(empty());
    const b = addText(a.scene);
    const s = run([{ type: 'apply', scene: a.scene }, { type: 'apply', scene: b.scene }, { type: 'undo' }, { type: 'apply', scene: moveBy(a.scene, a.id, 2, 0) }]);
    expect(s.future).toEqual([]);
  });
  it('makes a whole drag one undo step', () => {
    const { scene, id } = addText(empty());
    const s = run([
      { type: 'apply', scene },
      { type: 'begin' },
      { type: 'live', scene: moveBy(scene, id, 1, 0) },
      { type: 'live', scene: moveBy(scene, id, 2, 0) },
      { type: 'live', scene: moveBy(scene, id, 3, 0) },
      { type: 'end' },
    ]);
    expect(s.past).toHaveLength(2);
    expect(editorReducer(s, { type: 'undo' }).scene).toEqual(scene);
  });
  it('a gesture that changes nothing leaves no history', () => {
    const { scene } = addText(empty());
    const s = run([{ type: 'apply', scene }, { type: 'begin' }, { type: 'live', scene: { ...scene } }, { type: 'end' }]);
    expect(s.past).toHaveLength(1);
  });
  it('deleting is undoable and brings the element back selected-safe', () => {
    const { scene, id } = addText(empty());
    const s = run([{ type: 'apply', scene, select: id }, { type: 'apply', scene: removeElement(scene, id), select: null }, { type: 'undo' }]);
    expect(s.scene.elements).toHaveLength(1);
    const gone = run([{ type: 'apply', scene, select: id }, { type: 'undo' }]);
    expect(gone.selectedId).toBeNull();
  });
  it('undo during a gesture drops back to where it began', () => {
    const { scene, id } = addText(empty());
    const s = run([{ type: 'apply', scene }, { type: 'begin' }, { type: 'live', scene: moveBy(scene, id, 9, 0) }, { type: 'undo' }]);
    expect(s.scene).toEqual(scene);
    expect(s.past).toHaveLength(1);
  });
  it('keeps a bounded history', () => {
    let s = initialEditor(empty());
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) s = editorReducer(s, { type: 'apply', scene: empty({ widthMm: 100 + i + 1 }) });
    expect(s.past).toHaveLength(HISTORY_LIMIT);
  });
  it('reset starts clean', () => {
    const { scene } = addText(empty());
    expect(editorReducer(run([{ type: 'apply', scene }]), { type: 'reset', scene: empty() })).toEqual(initialEditor(empty()));
  });
});
