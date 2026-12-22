import { z } from 'zod';
import { SceneSchema } from './scene';
import type { Selection } from '@/lib/pricing';

/**
 * The browser draft (D46). Visitors design before they have an account, so the work lives in
 * localStorage until they sign in and save. It is only a convenience: the server checks a saved
 * design again, so a draft that was edited by hand can do no harm.
 */
const DraftSchema = z.object({
  v: z.literal(1),
  scene: SceneSchema,
  templateId: z.uuid().nullable(),
  name: z.string().max(120),
  selection: z.object({
    size: z.union([z.object({ widthMm: z.number(), heightMm: z.number() }), z.object({ preset: z.string() })]).optional(),
    swap: z.boolean().optional(),
    qty: z.number(),
    options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  }),
  /** product version it was made against; an older draft may no longer fit */
  productVersion: z.number(),
});
export type Draft = Omit<z.infer<typeof DraftSchema>, 'selection'> & { selection: Selection };

export const draftKey = (slug: string) => `presshouse:draft:${slug}`;

export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const parsed = DraftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as Draft) : null;
  } catch {
    return null;
  }
}

export function loadDraft(slug: string): Draft | null {
  try {
    return parseDraft(localStorage.getItem(draftKey(slug)));
  } catch {
    return null; // storage can be blocked
  }
}

export function saveDraft(slug: string, draft: Draft) {
  try {
    localStorage.setItem(draftKey(slug), JSON.stringify(draft));
  } catch {
    /* full or blocked: the draft is a convenience, so ignore it */
  }
}

export function clearDraft(slug: string) {
  try {
    localStorage.removeItem(draftKey(slug));
  } catch {
    /* nothing to clear */
  }
}
