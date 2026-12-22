import { z } from 'zod';
import { FONT_NAMES } from './fonts';

/**
 * The scene (D44): one format, in millimetres from the top-left of the trim box, shared by
 * templates, saved designs, the editor preview and the print files. Rotation is in degrees,
 * clockwise, about the centre of the element's box.
 */
const mm = z.number().finite().min(-5000).max(5000);
const size = z.number().finite().min(0.1).max(5000);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #171E2F.');

const base = {
  id: z.string().min(1).max(40),
  label: z.string().max(80).optional(),
  xMm: mm,
  yMm: mm,
  widthMm: size,
  heightMm: size,
  rotationDeg: z.number().finite().min(-360).max(360).default(0),
  // fixed by the template: shown, but not moved or edited by the customer
  locked: z.boolean().default(false),
};

export const TextElementSchema = z.object({
  ...base,
  kind: z.literal('text'),
  /** the template placeholder this came from, if any */
  key: z.string().max(40).nullable().default(null),
  text: z.string().max(500),
  font: z.enum(FONT_NAMES),
  weight: z.number().int().min(100).max(900),
  sizePt: z.number().finite().min(1).max(1000),
  minPt: z.number().finite().min(1).max(1000),
  maxPt: z.number().finite().min(1).max(1000),
  trackingEm: z.number().finite().min(-0.2).max(1).default(0),
  align: z.enum(['left', 'center', 'right']).default('center'),
  colour,
  fit: z.enum(['shrink', 'none']).default('shrink'),
  /** CSV column that fills this text, one artwork per row */
  csvColumn: z.string().max(60).nullable().default(null),
});

export const ImageElementSchema = z.object({
  ...base,
  kind: z.literal('image'),
  key: z.string().max(40).nullable().default(null),
  /** null is an empty slot ("add your logo") */
  fileId: z.uuid().nullable(),
  /** pixels of the file; 0 for vector files (SVG), which never run out of resolution */
  srcWidthPx: z.number().int().min(0).max(100_000),
  srcHeightPx: z.number().int().min(0).max(100_000),
});

export const ShapeElementSchema = z.object({
  ...base,
  kind: z.literal('shape'),
  form: z.enum(['rect', 'ellipse', 'line']),
  fill: colour.nullable().default(null),
  stroke: colour.nullable().default(null),
  strokeMm: z.number().finite().min(0).max(50).default(0),
});

export const ElementSchema = z.discriminatedUnion('kind', [TextElementSchema, ImageElementSchema, ShapeElementSchema]);

export const SceneSchema = z.object({
  v: z.literal(1),
  widthMm: size,
  heightMm: size,
  shape: z.enum(['rect', 'round', 'oval']).default('rect'),
  cornerMm: z.number().finite().min(0).max(500).default(0),
  bleedMm: z.number().finite().min(0).max(50),
  safeMm: z.number().finite().min(0).max(50),
  background: z.union([z.object({ colour }), z.object({ fileId: z.uuid() })]),
  elements: z.array(ElementSchema).max(100),
});

export type TextElement = z.infer<typeof TextElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type ShapeElement = z.infer<typeof ShapeElementSchema>;
export type SceneElement = z.infer<typeof ElementSchema>;
export type Scene = z.infer<typeof SceneSchema>;

export const LIMITS = { text: 60, image: 20, shape: 40, textLength: 500 } as const;
