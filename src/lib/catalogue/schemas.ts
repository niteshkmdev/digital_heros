import { z } from 'zod';

/** Input for the small catalogue tables edited from Settings (D20). Shared with the admin screens in section 12. */
export const DivisionSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single dashes.'),
  name: z.string().trim().min(1, 'Enter a name.').max(80),
  summary: z.string().trim().max(300).default(''),
  // a Lucide icon name, such as "sticker"
  icon: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9-]+$/)
    .default('package'),
  sort: z.number().int().min(0).max(10_000).default(0),
  active: z.boolean().default(true),
});

export const TaxClassSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(60),
  // shown on prices and invoices, e.g. "GST" (D24)
  label: z.string().trim().min(1, 'Enter a label.').max(20),
  rateBp: z.number().int().min(0).max(10_000),
  isDefault: z.boolean().default(false),
});
