import 'server-only';
import { and, asc, eq, inArray, notInArray, type SQL } from 'drizzle-orm';
import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { checkScene } from '@/lib/design/validate';
import { ShapeElementSchema, type Scene } from '@/lib/design/scene';
import { templateToScene, type TemplateDocument } from '@/lib/design/template';
import { ApiError, conflict, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { CATALOGUE_TAG, loadProducts, type LoadedProduct } from './catalogue';
import * as storage from './storage';
import { DOWNLOAD_URL_SECONDS } from '@/lib/files';

const { template, templatePlaceholder, sizePreset, product, file } = tables;
type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];

export type LoadedTemplate = { id: string; productId: string; status: 'draft' | 'live' | 'archived'; updatedAt: string; doc: TemplateDocument };

const refresh = () => revalidateTag(CATALOGUE_TAG, { expire: 0 });
const pgCode = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;

/** Templates with their placeholders, fresh from the database. */
export async function loadTemplates(where?: SQL): Promise<LoadedTemplate[]> {
  const rows = await db()
    .select({ t: template, presetCode: sizePreset.code })
    .from(template)
    .leftJoin(sizePreset, eq(template.sizePresetId, sizePreset.id))
    .where(where)
    .orderBy(asc(template.sort), asc(template.name));
  if (rows.length === 0) return [];
  const placeholders = await db()
    .select()
    .from(templatePlaceholder)
    .where(
      inArray(
        templatePlaceholder.templateId,
        rows.map((r) => r.t.id),
      ),
    )
    .orderBy(asc(templatePlaceholder.sort));

  return rows.map(({ t, presetCode }) => {
    const stored = (t.scene ?? {}) as { backgroundColour?: string; shapes?: unknown };
    const shapes = z.array(ShapeElementSchema).safeParse(stored.shapes ?? []);
    return {
      id: t.id,
      productId: t.productId,
      status: t.status,
      updatedAt: t.updatedAt.toISOString(),
      doc: {
        slug: t.slug,
        name: t.name,
        sizePresetCode: presetCode,
        widthMm: t.widthMm,
        heightMm: t.heightMm,
        shape: t.shape,
        cornerMm: t.cornerMm,
        bleedMm: t.bleedMm,
        safeMm: t.safeMm,
        backgroundFileId: t.backgroundFileId,
        backgroundColour: stored.backgroundColour ?? '#FFFFFF',
        shapes: shapes.success ? shapes.data : [],
        placeholders: placeholders
          .filter((p) => p.templateId === t.id)
          .map((p) => ({
            key: p.key,
            label: p.label,
            kind: p.kind,
            defaultText: p.defaultText,
            xMm: p.xMm,
            yMm: p.yMm,
            widthMm: p.widthMm,
            heightMm: p.heightMm,
            rotationDeg: p.rotationDeg,
            fontFamily: p.fontFamily as TemplateDocument['placeholders'][number]['fontFamily'],
            fontWeight: p.fontWeight,
            sizePt: p.sizePt,
            minPt: p.minPt,
            maxPt: p.maxPt,
            trackingEm: p.trackingEm,
            align: p.align,
            colour: p.colour,
            fit: p.fit,
            csvColumn: p.csvColumn,
            locked: p.locked,
          })),
        sort: t.sort,
      },
    };
  });
}

/* ---------- public: what the designer loads ---------- */

export type PublicTemplate = {
  id: string;
  slug: string;
  name: string;
  sizePresetCode: string | null;
  widthMm: number;
  heightMm: number;
  shape: 'rect' | 'round' | 'oval';
  /** the starting scene: fixed art plus editable placeholders */
  scene: Scene;
};

/** Live templates of a live product, cached with the catalogue and cleared with it (D39). */
async function cachedTemplates(slug: string): Promise<{ productId: string; templates: PublicTemplate[] } | null> {
  'use cache';
  cacheTag(CATALOGUE_TAG);
  cacheLife('hours');
  const [prod] = await loadProducts(and(eq(product.slug, slug), eq(product.status, 'live')));
  if (!prod) return null;
  const rows = await loadTemplates(and(eq(template.productId, prod.id), eq(template.status, 'live')));
  return {
    productId: prod.id,
    templates: rows.map((t) => ({
      id: t.id,
      slug: t.doc.slug,
      name: t.doc.name,
      sizePresetCode: t.doc.sizePresetCode,
      widthMm: t.doc.widthMm,
      heightMm: t.doc.heightMm,
      shape: t.doc.shape,
      scene: templateToScene(t.doc, prod.doc.print),
    })),
  };
}

/**
 * Templates for the designer, with short-lived links for any background files (guests design
 * before signing in, so these cannot go through the signed-in download route).
 */
export async function getProductTemplates(slug: string) {
  const found = await cachedTemplates(slug);
  if (!found) throw notFound('That product was not found.');
  const ids = [...new Set(found.templates.flatMap((t) => ('fileId' in t.scene.background ? [t.scene.background.fileId] : [])))];
  const assets: Record<string, string> = {};
  if (ids.length) {
    const files = await db()
      .select({ id: file.id, key: file.objectKey, name: file.slugName, mime: file.mimeType })
      .from(file)
      .where(and(inArray(file.id, ids), eq(file.status, 'ready'), eq(file.purpose, 'template_background')));
    for (const f of files)
      assets[f.id] = await storage.presignDownload(f.key, {
        fileName: f.name,
        disposition: 'inline',
        contentType: f.mime,
        expiresInSeconds: DOWNLOAD_URL_SECONDS,
      });
  }
  return { templates: found.templates, assets };
}

/** A short-lived link to a background that a live template uses; any other file is "not found". */
export async function templateArtUrl(fileId: string): Promise<string> {
  const [row] = await db()
    .select({ key: file.objectKey, name: file.slugName, mime: file.mimeType })
    .from(file)
    .innerJoin(template, and(eq(template.backgroundFileId, file.id), eq(template.status, 'live')))
    .where(and(eq(file.id, fileId), eq(file.status, 'ready'), eq(file.purpose, 'template_background')))
    .limit(1);
  if (!row) throw notFound('That picture was not found.');
  return storage.presignDownload(row.key, { fileName: row.name, disposition: 'inline', contentType: row.mime, expiresInSeconds: DOWNLOAD_URL_SECONDS });
}

/** One live template, fresh: what a saved design is checked against. */
export async function loadLiveTemplate(id: string, productId: string): Promise<LoadedTemplate> {
  const [t] = await loadTemplates(and(eq(template.id, id), eq(template.productId, productId), eq(template.status, 'live')));
  if (!t) throw notFound('That template was not found.');
  return t;
}

/* ---------- admin ---------- */

/** Everything that must be true before a template can be live (D41's counterpart for templates). */
export function checkTemplate(doc: TemplateDocument, prod: LoadedProduct): string[] {
  const problems: string[] = [];
  const s = prod.doc.sizing;
  if (s.mode === 'preset') {
    // a template is made for one of the product's named sizes: by its code, or by matching measurements
    const named = doc.sizePresetCode
      ? s.presets.find((p) => p.code === doc.sizePresetCode)
      : s.presets.find((p) => p.widthMm === doc.widthMm && p.heightMm === doc.heightMm);
    if (!named)
      problems.push(`The size must match one of the product's sizes: ${s.presets.map((p) => `${p.label} (${p.widthMm} × ${p.heightMm} mm)`).join(', ')}.`);
    else if (named.widthMm !== doc.widthMm || named.heightMm !== doc.heightMm)
      problems.push(`The size must match "${named.label}" (${named.widthMm} × ${named.heightMm} mm).`);
  } else if (s.mode === 'fixed') {
    if (doc.widthMm !== s.widthMm || doc.heightMm !== s.heightMm) problems.push(`The size must be the product's ${s.widthMm} × ${s.heightMm} mm.`);
  } else {
    if (doc.widthMm < s.minWidthMm || doc.widthMm > s.maxWidthMm || doc.heightMm < s.minHeightMm || doc.heightMm > s.maxHeightMm)
      problems.push(`The size must be between ${s.minWidthMm} × ${s.minHeightMm} and ${s.maxWidthMm} × ${s.maxHeightMm} mm.`);
  }
  const keys = doc.placeholders.map((p) => p.key);
  const dup = keys.find((k, i) => keys.indexOf(k) !== i);
  if (dup) problems.push(`Two placeholders use the key "${dup}".`);
  for (const p of doc.placeholders) {
    if (p.kind === 'text' && !(p.minPt <= p.sizePt && p.sizePt <= p.maxPt))
      problems.push(`"${p.label}": the size must be between its smallest and largest size.`);
    if (p.csvColumn && !prod.doc.print.routeCsv) problems.push(`"${p.label}" reads a CSV column but this product does not take a CSV.`);
  }
  // the same rules a customer's design must follow, applied to the template itself
  const scene = templateToScene(doc, prod.doc.print);
  for (const i of checkScene(scene, { widthMm: doc.widthMm, heightMm: doc.heightMm, bleedMm: scene.bleedMm, safeMm: scene.safeMm })) problems.push(i.message);
  return problems;
}

const summary = (t: LoadedTemplate, prod: LoadedProduct) => ({
  id: t.id,
  productId: t.productId,
  status: t.status,
  updatedAt: t.updatedAt,
  document: t.doc,
  problems: checkTemplate(t.doc, prod),
});

async function mustLoad(id: string) {
  const [t] = await loadTemplates(eq(template.id, id));
  if (!t) throw notFound('That template was not found.');
  const [prod] = await loadProducts(eq(product.id, t.productId));
  return { t, prod };
}

export async function listTemplates(productId?: string) {
  const rows = await loadTemplates(productId ? eq(template.productId, productId) : undefined);
  const products = new Map((await loadProducts()).map((p) => [p.id, p]));
  return rows.map((t) => ({
    id: t.id,
    productId: t.productId,
    product: products.get(t.productId)?.doc.name ?? '',
    status: t.status,
    updatedAt: t.updatedAt,
    name: t.doc.name,
    slug: t.doc.slug,
    widthMm: t.doc.widthMm,
    heightMm: t.doc.heightMm,
  }));
}

export async function getTemplate(id: string) {
  const { t, prod } = await mustLoad(id);
  return summary(t, prod);
}

async function assertBackground(fileId: string | null) {
  if (!fileId) return;
  const [f] = await db().select({ purpose: file.purpose, status: file.status }).from(file).where(eq(file.id, fileId));
  if (!f || f.status !== 'ready' || f.purpose !== 'template_background')
    throw invalid({ backgroundFileId: ['Upload the background as a template background and wait for it to finish.'] });
}

function translate(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const code = pgCode(error);
  if (code === '23505') throw conflict('This product already has a template with that address (slug).', 'slug_taken');
  if (code === '23514') throw invalid({ _: ['Some template or placeholder values are out of range.'] });
  throw error;
}

async function write(tx: Tx, id: string | null, productId: string, doc: TemplateDocument, prod: LoadedProduct): Promise<string> {
  let presetId: string | null = null;
  if (doc.sizePresetCode) {
    const [preset] = await tx
      .select({ id: sizePreset.id })
      .from(sizePreset)
      .where(and(eq(sizePreset.productId, productId), eq(sizePreset.code, doc.sizePresetCode)));
    if (!preset) throw invalid({ sizePresetCode: [`"${prod.doc.name}" has no size with that code.`] });
    presetId = preset.id;
  }
  const columns = {
    productId,
    slug: doc.slug,
    name: doc.name,
    sizePresetId: presetId,
    widthMm: doc.widthMm,
    heightMm: doc.heightMm,
    shape: doc.shape,
    cornerMm: doc.cornerMm,
    bleedMm: doc.bleedMm,
    safeMm: doc.safeMm,
    backgroundFileId: doc.backgroundFileId,
    scene: { backgroundColour: doc.backgroundColour, shapes: doc.shapes },
    sort: doc.sort,
  };
  let tid = id;
  if (id) await tx.update(template).set(columns).where(eq(template.id, id));
  else
    [{ id: tid }] = await tx
      .insert(template)
      .values({ ...columns, status: 'draft' })
      .returning({ id: template.id });
  const templateId = tid as string;

  if (doc.placeholders.length)
    await tx.delete(templatePlaceholder).where(
      and(
        eq(templatePlaceholder.templateId, templateId),
        notInArray(
          templatePlaceholder.key,
          doc.placeholders.map((p) => p.key),
        ),
      ),
    );
  else await tx.delete(templatePlaceholder).where(eq(templatePlaceholder.templateId, templateId));
  for (const [i, p] of doc.placeholders.entries()) {
    const row = { templateId, ...p, sort: i };
    await tx
      .insert(templatePlaceholder)
      .values(row)
      .onConflictDoUpdate({ target: [templatePlaceholder.templateId, templatePlaceholder.key], set: row });
  }
  return templateId;
}

export async function createTemplate(productId: string, doc: TemplateDocument) {
  const [prod] = await loadProducts(eq(product.id, productId));
  if (!prod) throw notFound('That product was not found.');
  await assertBackground(doc.backgroundFileId);
  let id: string;
  try {
    id = await db().transaction((tx) => write(tx, null, productId, doc, prod));
  } catch (error) {
    translate(error);
  }
  refresh();
  return getTemplate(id);
}

export async function saveTemplate(id: string, doc: TemplateDocument) {
  const { t, prod } = await mustLoad(id);
  await assertBackground(doc.backgroundFileId);
  // a live template cannot be saved into a state that could not go live
  if (t.status === 'live') {
    const problems = checkTemplate(doc, prod);
    if (problems.length) throw invalid({ _: problems }, 'This template is on sale, so it must stay valid. Fix the problems, or take it off sale first.');
  }
  try {
    await db().transaction((tx) => write(tx, id, t.productId, doc, prod));
  } catch (error) {
    translate(error);
  }
  refresh();
  return getTemplate(id);
}

export async function setTemplateStatus(id: string, status: 'draft' | 'live' | 'archived') {
  const { t, prod } = await mustLoad(id);
  if (status === 'live') {
    const problems = checkTemplate(t.doc, prod);
    if (problems.length) throw invalid({ _: problems }, 'This template cannot go live yet.');
  }
  await db().update(template).set({ status }).where(eq(template.id, id));
  refresh();
  return getTemplate(id);
}

/** Saved designs keep working: their template link is simply cleared. */
export async function deleteTemplate(id: string) {
  await mustLoad(id);
  await db().delete(template).where(eq(template.id, id));
  refresh();
}
