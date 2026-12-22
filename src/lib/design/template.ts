import { z } from 'zod';
import { FONT_NAMES } from './fonts';
import { ShapeElementSchema, type Scene, type SceneElement } from './scene';

/**
 * A template as the admin edits it (one document, like a product, D40) and how it becomes the
 * starting scene of a design. Shared by the server and the editors.
 */
const code = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Use lowercase letters, numbers, dashes and underscores.');
const mm = z.number().finite().min(-5000).max(5000);
const size = z.number().finite().min(0.1).max(5000);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #171E2F.');

export const PlaceholderSchema = z.object({
  key: code,
  label: z.string().trim().min(1, 'Enter a name.').max(80),
  kind: z.enum(['text', 'image']).default('text'),
  defaultText: z.string().max(500).default(''),
  xMm: mm,
  yMm: mm,
  widthMm: size,
  heightMm: size,
  rotationDeg: z.number().finite().min(-360).max(360).default(0),
  fontFamily: z.enum(FONT_NAMES).default('Jost'),
  fontWeight: z.number().int().min(100).max(900).default(600),
  // image placeholders ignore the text settings, so they can be left out
  sizePt: z.number().finite().min(1).max(1000).default(12),
  minPt: z.number().finite().min(1).max(1000).default(6),
  maxPt: z.number().finite().min(1).max(1000).default(48),
  trackingEm: z.number().finite().min(-0.2).max(1).default(0),
  align: z.enum(['left', 'center', 'right']).default('center'),
  colour: colour.default('#171E2F'),
  fit: z.enum(['shrink', 'none']).default('shrink'),
  csvColumn: z.string().trim().max(60).nullable().default(null),
  locked: z.boolean().default(false),
});

export const TemplateDocumentSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single dashes.'),
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  /** a named size of the product this template is made for, or null for the template's own size */
  sizePresetCode: code.nullable().default(null),
  widthMm: z.number().int().min(1).max(5000),
  heightMm: z.number().int().min(1).max(5000),
  shape: z.enum(['rect', 'round', 'oval']).default('rect'),
  cornerMm: z.number().finite().min(0).max(500).default(0),
  /** null: use the product's bleed and safe margin */
  bleedMm: z.number().int().min(0).max(50).nullable().default(null),
  safeMm: z.number().int().min(0).max(50).nullable().default(null),
  backgroundFileId: z.uuid().nullable().default(null),
  backgroundColour: colour.default('#FFFFFF'),
  /** fixed artwork: shapes and rules the customer cannot change */
  shapes: z.array(ShapeElementSchema).max(40).default([]),
  placeholders: z.array(PlaceholderSchema).max(40).default([]),
  sort: z.number().int().min(0).max(10_000).default(0),
});

export type Placeholder = z.infer<typeof PlaceholderSchema>;
export type TemplateDocument = z.infer<typeof TemplateDocumentSchema>;

/** What a design starts as: the template's fixed art, then its placeholders as editable elements. */
export function templateToScene(doc: TemplateDocument, product: { bleedMm: number; safeMm: number }): Scene {
  const elements: SceneElement[] = doc.shapes.map((s) => ({ ...s }));
  for (const p of doc.placeholders) {
    const common = { id: `ph-${p.key}`, key: p.key, label: p.label, xMm: p.xMm, yMm: p.yMm, widthMm: p.widthMm, heightMm: p.heightMm, rotationDeg: p.rotationDeg, locked: p.locked };
    if (p.kind === 'image') elements.push({ ...common, kind: 'image', fileId: null, srcWidthPx: 0, srcHeightPx: 0 });
    else
      elements.push({
        ...common,
        kind: 'text',
        text: p.defaultText,
        font: p.fontFamily,
        weight: p.fontWeight,
        sizePt: p.sizePt,
        minPt: p.minPt,
        maxPt: p.maxPt,
        trackingEm: p.trackingEm,
        align: p.align,
        colour: p.colour,
        fit: p.fit,
        csvColumn: p.csvColumn,
      });
  }
  return {
    v: 1,
    widthMm: doc.widthMm,
    heightMm: doc.heightMm,
    shape: doc.shape,
    cornerMm: doc.cornerMm,
    bleedMm: doc.bleedMm ?? product.bleedMm,
    safeMm: doc.safeMm ?? product.safeMm,
    background: doc.backgroundFileId ? { fileId: doc.backgroundFileId } : { colour: doc.backgroundColour },
    elements,
  };
}
