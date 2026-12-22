import { isAllowedFont } from './fonts';
import { bounds, insideSafe } from './geometry';
import { LIMITS, type Scene, type SceneElement } from './scene';

/**
 * The print-area rules (D45), checked by the server before a design is saved and by the editor
 * before it offers Save. The screen stops a customer from making a bad scene; this is what
 * proves nobody sent one without the screen.
 */
export type SceneIssue = { elementId: string | null; message: string };

/** What the scene must match: the product's size for this order and its print settings. */
export type Expected = { widthMm: number; heightMm: number; bleedMm: number; safeMm: number; shape?: Scene['shape'] };

const name = (e: SceneElement) => e.label ?? (e.kind === 'text' ? 'Text' : e.kind === 'image' ? 'Image' : 'Shape');
const TOLERANCE = 0.01;

export function checkScene(scene: Scene, expected?: Expected): SceneIssue[] {
  const issues: SceneIssue[] = [];
  const add = (elementId: string | null, message: string) => issues.push({ elementId, message });

  if (expected) {
    if (Math.abs(scene.widthMm - expected.widthMm) > TOLERANCE || Math.abs(scene.heightMm - expected.heightMm) > TOLERANCE) {
      add(null, `The design is ${scene.widthMm} × ${scene.heightMm} mm but the product is ${expected.widthMm} × ${expected.heightMm} mm.`);
    }
    if (scene.bleedMm !== expected.bleedMm || scene.safeMm !== expected.safeMm) add(null, 'The bleed or safe margin does not match the product.');
    if (expected.shape && scene.shape !== expected.shape) add(null, 'The shape does not match the template.');
  }

  const count = (kind: SceneElement['kind']) => scene.elements.filter((e) => e.kind === kind).length;
  if (count('text') > LIMITS.text) add(null, `A design can have up to ${LIMITS.text} text elements.`);
  if (count('image') > LIMITS.image) add(null, `A design can have up to ${LIMITS.image} images.`);
  if (count('shape') > LIMITS.shape) add(null, `A design can have up to ${LIMITS.shape} shapes.`);

  const seen = new Set<string>();
  for (const e of scene.elements) {
    if (seen.has(e.id)) add(e.id, `${name(e)}: two elements share the id "${e.id}".`);
    seen.add(e.id);

    if (e.kind === 'shape') {
      // template artwork may run into the bleed, but not beyond it
      const b = bounds(e);
      const out = Math.max(-scene.bleedMm - b.x1, -scene.bleedMm - b.y1, b.x2 - (scene.widthMm + scene.bleedMm), b.y2 - (scene.heightMm + scene.bleedMm));
      if (out > TOLERANCE) add(e.id, `${name(e)} goes beyond the bleed area.`);
      continue;
    }

    if (e.widthMm < 1 || e.heightMm < 1) add(e.id, `${name(e)} is too small to print (under 1 mm).`);
    // the rule of PRD section 6: nothing unprintable can be made
    if (!insideSafe(scene, e)) add(e.id, `${name(e)} reaches outside the safe area. Move it inside the dashed line.`);

    if (e.kind === 'text') {
      if (e.text.length > LIMITS.textLength) add(e.id, `${name(e)} is longer than ${LIMITS.textLength} characters.`);
      if (!isAllowedFont(e.font, e.weight)) add(e.id, `${name(e)}: ${e.font} ${e.weight} is not one of our fonts.`);
      if (!(e.minPt <= e.sizePt && e.sizePt <= e.maxPt)) add(e.id, `${name(e)}: the size must be between its smallest and largest size.`);
    }
  }
  return issues;
}
