import { z } from 'zod';

/** A selection as it arrives over the API. The engine does the real checking; this only stops oversized or wrongly shaped input. */
export const SelectionSchema = z.object({
  size: z.union([z.object({ widthMm: z.number().int(), heightMm: z.number().int() }), z.object({ preset: z.string().max(60) })]).optional(),
  swap: z.boolean().optional(),
  qty: z.number().int(),
  options: z
    .record(z.string().max(60), z.union([z.string().max(500), z.number(), z.boolean(), z.null()]))
    .refine((o) => Object.keys(o).length <= 50, 'Too many options.')
    .optional(),
});
