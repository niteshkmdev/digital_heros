import { z } from 'zod';

/**
 * A product as the admin edits it: one document with everything inside (D40). Shared by the
 * server (which validates and saves it) and the editor in section 12. Rows are matched on
 * option key, answer code, size code and tier quantity, so saving does not change their ids.
 * Money is paise, discounts and multipliers are basis points, lengths are millimetres.
 */
const code = z
  .string()
  .trim()
  .min(1, 'Enter a code.')
  .max(40)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Use lowercase letters, numbers, dashes and underscores.');
const label = (what: string) => z.string().trim().min(1, `Enter a ${what}.`).max(120);
const paise = z.number().int().min(0, 'Enter zero or more.').max(1_000_000_000);
const mm = z.number().int().min(1, 'Enter at least 1 mm.').max(10_000);
// per-unit savings may be negative; the price check refuses any other negative amount
const amount = z.number().int().min(-1_000_000_000).max(1_000_000_000);
const priceMode = z.enum(['none', 'unit', 'area', 'mult', 'order']);

export const PresetSchema = z.object({
  code,
  label: label('name'),
  widthMm: mm,
  heightMm: mm,
  priceMode: priceMode.default('none'),
  amount: amount.default(0),
  isDefault: z.boolean().default(false),
});

export const OptionValueSchema = z.object({
  code,
  label: label('name'),
  priceMode: priceMode.default('none'),
  amount: amount.default(0),
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const OptionSchema = z.object({
  key: code,
  label: label('name'),
  type: z.enum(['choice', 'toggle', 'text', 'number', 'file']),
  help: z.string().trim().max(300).default(''),
  required: z.boolean().default(false),
  minValue: z.number().int().nullable().default(null),
  maxValue: z.number().int().nullable().default(null),
  defaultValue: z.number().int().nullable().default(null),
  maxLength: z.number().int().min(1).max(500).nullable().default(null),
  priceMode: priceMode.default('none'),
  amount: amount.default(0),
  values: z.array(OptionValueSchema).max(60).default([]),
});

const Sizing = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('free'),
    minWidthMm: mm,
    minHeightMm: mm,
    maxWidthMm: mm,
    maxHeightMm: mm,
    defaultWidthMm: mm,
    defaultHeightMm: mm,
    allowSwap: z.boolean().default(false),
  }),
  z.object({ mode: z.literal('preset'), presets: z.array(PresetSchema).min(1, 'Add at least one size.').max(40) }),
  z.object({ mode: z.literal('fixed'), widthMm: mm, heightMm: mm }),
]);

export const ProductDocumentSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single dashes.'),
  name: label('name'),
  summary: z.string().trim().max(500).default(''),
  divisionId: z.uuid(),
  taxClassId: z.uuid(),
  artKey: z.string().trim().max(60).nullable().default(null),
  sort: z.number().int().min(0).max(10_000).default(0),
  sizing: Sizing,
  print: z.object({
    bleedMm: z.number().int().min(0).max(50).default(3),
    safeMm: z.number().int().min(0).max(50).default(5),
    dpi: z.number().int().min(72).max(2400).default(300),
    routeDesigner: z.boolean().default(true),
    routeUpload: z.boolean().default(true),
    routeCsv: z.boolean().default(false),
  }),
  price: z.object({ basePaise: paise, areaRatePaise: paise.default(0), setupPaise: paise.default(0), minOrderPaise: paise.default(0) }),
  qty: z.object({
    min: z.number().int().min(1),
    max: z.number().int().min(1).max(10_000_000),
    step: z.number().int().min(1),
    default: z.number().int().min(1),
  }),
  tiers: z
    .array(z.object({ minQty: z.number().int().min(1), discountBp: z.number().int().min(0).max(9999) }))
    .max(20)
    .default([]),
  options: z.array(OptionSchema).max(30).default([]),
});

export type ProductDocument = z.infer<typeof ProductDocumentSchema>;
