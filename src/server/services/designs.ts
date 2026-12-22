import 'server-only';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { extensionOf } from '@/lib/files';
import { checkScene } from '@/lib/design/validate';
import { SceneSchema, type Scene } from '@/lib/design/scene';
import { priceQuote, SelectionSchema, type Selection } from '@/lib/pricing';
import { ApiError, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { loadForPricing, toPricing } from './catalogue';
import { loadLiveTemplate } from './templates';

const { design, product, file } = tables;
type Actor = { id: string };

export const MAX_DESIGNS_PER_USER = 200;

/** What a customer sends to save a design (D45, D46: guests keep a draft in the browser and send it after signing in). */
export const DesignInputSchema = z.object({
  product: z.string().trim().min(1).max(60),
  templateId: z.uuid().nullable().default(null),
  name: z.string().trim().min(1, 'Name your design.').max(120),
  scene: SceneSchema,
  selection: SelectionSchema,
  /** finished artwork uploaded instead of a design (D49); then the scene is empty */
  artworkFileId: z.uuid().nullable().default(null),
});
export type DesignInput = z.infer<typeof DesignInputSchema>;

type Row = typeof design.$inferSelect;
const present = (row: Row, prod: { slug: string; name: string }) => ({
  id: row.id,
  name: row.name,
  product: prod,
  templateId: row.templateId,
  scene: row.scene as Scene,
  selection: row.selection as Selection,
  artworkFileId: row.artworkFileId,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const IMAGE_TYPES = new Set(['png', 'jpg', 'webp', 'svg']);

/** Files named in a design must be the customer's own, finished uploads of the right kind. */
async function assertOwnFiles(actor: Actor, ids: string[], purposes: string[], field: string, types?: Set<string>) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const rows = await db()
    .select({ id: file.id, ownerId: file.ownerId, status: file.status, purpose: file.purpose, name: file.slugName })
    .from(file)
    .where(inArray(file.id, unique));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const id of unique) {
    const f = byId.get(id);
    // a stranger's file gets the same answer as one that does not exist
    if (!f || f.ownerId !== actor.id || f.status !== 'ready' || !purposes.includes(f.purpose))
      throw invalid({ [field]: ['A file in this design is missing or not finished uploading. Upload it again.'] });
    const ext = extensionOf(f.name);
    if (types && (!ext || !types.has(ext))) throw invalid({ [field]: ['Only PNG, JPG, WebP or SVG files can be placed in a design.'] });
  }
}

/** Validates everything about a design against the product as it is now, then returns what to store. */
async function check(actor: Actor, input: DesignInput) {
  const loaded = await loadForPricing({ slug: input.product });
  const pricing = toPricing(loaded);

  // the choices must be a real, priceable configuration
  const quote = priceQuote(pricing, input.selection);
  if (!quote.ok)
    throw new ApiError(
      422,
      'validation_failed',
      'Some choices need attention.',
      Object.fromEntries(Object.entries(quote.errors).map(([k, v]) => [`selection.${k}`, v])),
    );

  const tpl = input.templateId ? await loadLiveTemplate(input.templateId, loaded.id) : null;
  const bleedMm = tpl?.doc.bleedMm ?? loaded.doc.print.bleedMm;
  const safeMm = tpl?.doc.safeMm ?? loaded.doc.print.safeMm;

  // the print-area rules (D45): nothing outside the safe area, right size, our fonts
  const issues = checkScene(input.scene, { widthMm: quote.widthMm, heightMm: quote.heightMm, bleedMm, safeMm, shape: tpl?.doc.shape ?? 'rect' });
  if (issues.length) {
    const fields: Record<string, string[]> = {};
    for (const i of issues) (fields[`scene.${i.elementId ?? '_'}`] ??= []).push(i.message);
    throw invalid(fields, 'This design cannot be printed as it is.');
  }

  // a design may only use the background its template provides
  const bg = input.scene.background;
  if ('fileId' in bg && bg.fileId !== tpl?.doc.backgroundFileId) throw invalid({ 'scene.background': ['That background is not part of the template.'] });

  const images = input.scene.elements.flatMap((e) => (e.kind === 'image' && e.fileId ? [e.fileId] : []));
  await assertOwnFiles(actor, images, ['logo', 'artwork'], 'scene.images', IMAGE_TYPES);
  // a design is either made here or uploaded as finished artwork, not both
  if (input.artworkFileId) {
    if (input.scene.elements.length > 0)
      throw invalid({ artworkFileId: ['Finished artwork replaces the designer. Remove the design elements, or remove the uploaded file.'] });
    await assertOwnFiles(actor, [input.artworkFileId], ['artwork'], 'artworkFileId');
  }
  // files chosen in options, such as the rider CSV, count too
  const optionFiles = pricing.options
    .filter((o) => o.type === 'file')
    .flatMap((o) => (typeof input.selection.options?.[o.key] === 'string' ? [input.selection.options[o.key] as string] : []));
  await assertOwnFiles(actor, optionFiles, ['csv', 'artwork'], 'selection.options');

  return { loaded, quote };
}

export async function createDesign(actor: Actor, input: DesignInput) {
  const [{ n }] = await db().select({ n: count() }).from(design).where(eq(design.userId, actor.id));
  if (n >= MAX_DESIGNS_PER_USER) throw new ApiError(409, 'too_many_designs', `You can keep up to ${MAX_DESIGNS_PER_USER} designs. Delete some to save more.`);
  const { loaded, quote } = await check(actor, input);
  const [row] = await db()
    .insert(design)
    .values({
      userId: actor.id,
      productId: loaded.id,
      templateId: input.templateId,
      name: input.name,
      scene: input.scene,
      selection: quote.selection,
      artworkFileId: input.artworkFileId,
    })
    .returning();
  return present(row, { slug: loaded.doc.slug, name: loaded.doc.name });
}

async function loadOwn(actor: Actor, id: string) {
  const [row] = await db()
    .select({ d: design, slug: product.slug, name: product.name })
    .from(design)
    .innerJoin(product, eq(design.productId, product.id))
    .where(and(eq(design.id, id), eq(design.userId, actor.id)));
  // someone else's design looks exactly like one that does not exist
  if (!row) throw notFound('That design was not found.');
  return row;
}

export async function replaceDesign(actor: Actor, id: string, input: DesignInput) {
  await loadOwn(actor, id);
  const { loaded, quote } = await check(actor, input);
  const [row] = await db()
    .update(design)
    .set({
      productId: loaded.id,
      templateId: input.templateId,
      name: input.name,
      scene: input.scene,
      selection: quote.selection,
      artworkFileId: input.artworkFileId,
    })
    .where(and(eq(design.id, id), eq(design.userId, actor.id)))
    .returning();
  return present(row, { slug: loaded.doc.slug, name: loaded.doc.name });
}

export async function getDesign(actor: Actor, id: string) {
  const r = await loadOwn(actor, id);
  return present(r.d, { slug: r.slug, name: r.name });
}

export async function listDesigns(actor: Actor) {
  const rows = await db()
    .select({ d: design, slug: product.slug, name: product.name })
    .from(design)
    .innerJoin(product, eq(design.productId, product.id))
    .where(eq(design.userId, actor.id))
    .orderBy(desc(design.updatedAt))
    .limit(MAX_DESIGNS_PER_USER);
  return rows.map((r) => present(r.d, { slug: r.slug, name: r.name }));
}

export async function deleteDesign(actor: Actor, id: string) {
  await loadOwn(actor, id);
  await db()
    .delete(design)
    .where(and(eq(design.id, id), eq(design.userId, actor.id)));
}
