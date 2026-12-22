import { constrainToSafe, scaleScene } from './geometry';
import type { ImageElement, Scene, SceneElement, TextElement } from './scene';

/**
 * Small, pure changes to a scene. The editor calls these; each returns a new scene and keeps
 * customer-made elements inside the safe area (the server checks the same rule again, D45).
 */
export const findElement = (scene: Scene, id: string | null) => (id ? scene.elements.find((e) => e.id === id) : undefined);

/** An id no element in the scene uses. */
export function newId(scene: Scene, prefix: string): string {
  const used = new Set(scene.elements.map((e) => e.id));
  for (let n = scene.elements.length + 1; ; n++) if (!used.has(`${prefix}-${n}`)) return `${prefix}-${n}`;
}

/** Shapes are fixed template art; locked elements are fixed by the template. Neither is moved by the customer. */
export const isEditable = (e: SceneElement) => e.kind !== 'shape' && !e.locked;

function keepInside<T extends SceneElement>(scene: Scene, el: T): T {
  return el.kind === 'shape' ? el : constrainToSafe(scene, el);
}

export function updateElement(scene: Scene, id: string, patch: Partial<SceneElement>): Scene {
  return { ...scene, elements: scene.elements.map((e) => (e.id === id ? keepInside(scene, { ...e, ...patch } as SceneElement) : e)) };
}

export function addText(scene: Scene, text = 'Your text'): { scene: Scene; id: string } {
  const widthMm = Math.min(60, scene.widthMm - 2 * scene.safeMm);
  const heightMm = 12;
  const id = newId(scene, 'text');
  const el: TextElement = {
    id,
    kind: 'text',
    key: null,
    label: 'Text',
    xMm: (scene.widthMm - widthMm) / 2,
    yMm: (scene.heightMm - heightMm) / 2,
    widthMm,
    heightMm,
    rotationDeg: 0,
    locked: false,
    text,
    font: 'Jost',
    weight: 600,
    sizePt: 18,
    minPt: 6,
    maxPt: 72,
    trackingEm: 0,
    align: 'center',
    colour: '#171E2F',
    fit: 'shrink',
    csvColumn: null,
  };
  return { scene: { ...scene, elements: [...scene.elements, keepInside(scene, el)] }, id };
}

/** Places a finished image in the middle at a size that fits, keeping its proportions. */
export function addImage(scene: Scene, file: { fileId: string; srcWidthPx: number; srcHeightPx: number; ratio?: number }): { scene: Scene; id: string } {
  const maxW = Math.min(50, scene.widthMm - 2 * scene.safeMm);
  const maxH = Math.min(50, scene.heightMm - 2 * scene.safeMm);
  // vector files have no pixels, so the caller passes their shape as `ratio`
  const ratio = file.ratio ?? (file.srcWidthPx > 0 && file.srcHeightPx > 0 ? file.srcWidthPx / file.srcHeightPx : 1);
  const widthMm = Math.max(1, Math.min(maxW, maxH * ratio));
  const heightMm = widthMm / ratio;
  const id = newId(scene, 'image');
  const el: ImageElement = {
    id,
    kind: 'image',
    key: null,
    label: 'Logo',
    fileId: file.fileId,
    srcWidthPx: file.srcWidthPx,
    srcHeightPx: file.srcHeightPx,
    xMm: (scene.widthMm - widthMm) / 2,
    yMm: (scene.heightMm - heightMm) / 2,
    widthMm,
    heightMm,
    rotationDeg: 0,
    locked: false,
  };
  return { scene: { ...scene, elements: [...scene.elements, keepInside(scene, el)] }, id };
}

/** Puts a chosen file into an empty image slot of the template, keeping the slot's box. */
export function fillImageSlot(scene: Scene, id: string, file: { fileId: string; srcWidthPx: number; srcHeightPx: number }): Scene {
  return updateElement(scene, id, { fileId: file.fileId, srcWidthPx: file.srcWidthPx, srcHeightPx: file.srcHeightPx } as Partial<ImageElement>);
}

export function removeElement(scene: Scene, id: string): Scene {
  return { ...scene, elements: scene.elements.filter((e) => e.id !== id) };
}

export function duplicateElement(scene: Scene, id: string): { scene: Scene; id: string } {
  const src = findElement(scene, id);
  if (!src || !isEditable(src)) return { scene, id };
  const copyId = newId(scene, src.kind);
  // offset a little so the copy is visible, then keep it inside
  const copy = keepInside(scene, { ...src, id: copyId, key: null, locked: false, label: src.label ? `${src.label} copy` : undefined, xMm: src.xMm + 4, yMm: src.yMm + 4 } as SceneElement);
  return { scene: { ...scene, elements: [...scene.elements, copy] }, id: copyId };
}

export function moveBy(scene: Scene, id: string, dxMm: number, dyMm: number): Scene {
  const el = findElement(scene, id);
  if (!el || !isEditable(el)) return scene;
  return updateElement(scene, id, { xMm: el.xMm + dxMm, yMm: el.yMm + dyMm });
}

/** Moves an element one step toward the front (+1) or back (-1) of the stack. */
export function reorder(scene: Scene, id: string, by: 1 | -1): Scene {
  const i = scene.elements.findIndex((e) => e.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= scene.elements.length) return scene;
  const next = [...scene.elements];
  [next[i], next[j]] = [next[j], next[i]];
  return { ...scene, elements: next };
}

/** An empty design for products with no template, at the product's chosen size. */
export function blankScene(size: { widthMm: number; heightMm: number }, print: { bleedMm: number; safeMm: number }): Scene {
  return { v: 1, widthMm: size.widthMm, heightMm: size.heightMm, shape: 'rect', cornerMm: 0, bleedMm: print.bleedMm, safeMm: print.safeMm, background: { colour: '#FFFFFF' }, elements: [] };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Brings a scene to the size the customer chose; the layout follows (D48). */
export function fitSceneToSize(scene: Scene, widthMm: number, heightMm: number): Scene {
  return near(scene.widthMm, widthMm) && near(scene.heightMm, heightMm) ? scene : scaleScene(scene, widthMm, heightMm);
}
