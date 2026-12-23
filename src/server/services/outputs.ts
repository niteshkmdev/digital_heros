import { safeCell } from '@/lib/csv-safe';
import 'server-only';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { Zip, ZipPassThrough } from 'fflate';
import { z } from 'zod';
import { parseCsv, type CsvData } from '@/lib/design/csv';
import { loadFontsFor } from '@/lib/design/font-loader';
import { SceneSchema, type Scene } from '@/lib/design/scene';
import { buildSvg } from '@/lib/design/svg';
import { extensionOf } from '@/lib/files';
import { outputFileName, runBaseName } from '@/lib/print/naming';
import { ApiError, badRequest, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { pictureHref, renderPdf, renderPng, registerServerFonts } from '@/server/print/render';
import { loadForPricing } from './catalogue';
import { createServerFile } from './files';
import * as storage from './storage';
import { DOWNLOAD_URL_SECONDS } from '@/lib/files';

const { outputRun, outputItem, order, orderItem, file } = tables;

/** Rows made per `process` call (D54). Small enough that one call stays well inside a function time limit. */
export const CHUNK_SIZE = 25;
/** An item claimed longer ago than this is taken back (the call that claimed it must have died). */
const CLAIM_TIMEOUT_MINUTES = 3;
const MAX_ITEMS_LISTED = 200;

export const FORMATS = ['pdf', 'png'] as const;
export const StartRunSchema = z.object({
  /** the paid job (order item) to make production files for */
  itemId: z.uuid(),
  formats: z.array(z.enum(FORMATS)).min(1).max(2).optional(),
});
export type StartRun = z.infer<typeof StartRunSchema>;

type Actor = { id: string };

/* ---------- reading what a run needs ---------- */

export async function readCsv(fileId: string): Promise<CsvData> {
  const [row] = await db().select().from(file).where(eq(file.id, fileId));
  if (!row || row.status !== 'ready' || row.purpose !== 'csv') throw invalid({ csvFileId: ['That list was not found or is not finished uploading.'] });
  const text = new TextDecoder().decode(await storage.readObject(row.objectKey));
  return parseCsv(text);
}

/** Pictures the scene uses, as data links at the output size (D53). */
export async function loadPictures(scene: Scene, dpi: number): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const e of scene.elements) if (e.kind === 'image' && e.fileId) ids.add(e.fileId);
  if ('fileId' in scene.background) ids.add(scene.background.fileId);
  const out = new Map<string, string>();
  if (ids.size === 0) return out;
  const rows = await db()
    .select()
    .from(file)
    .where(and(inArray(file.id, [...ids]), eq(file.status, 'ready')));
  for (const id of ids) {
    const row = rows.find((r) => r.id === id);
    if (!row) throw badRequest('A picture in this design is missing.');
    const ext = extensionOf(row.slugName) ?? 'png';
    // the widest place the picture is used decides the size of a vector one
    const widest = Math.max(scene.widthMm + 2 * scene.bleedMm, ...scene.elements.flatMap((e) => (e.kind === 'image' && e.fileId === id ? [e.widthMm] : [])));
    const width = 'fileId' in scene.background && scene.background.fileId === id ? scene.widthMm + 2 * scene.bleedMm : widest;
    out.set(id, await pictureHref(await storage.readObject(row.objectKey), ext, width, dpi));
  }
  return out;
}

/* ---------- start a run ---------- */

export async function startRun(actor: Actor, input: StartRun) {
  const [row] = await db()
    .select({ item: orderItem, status: order.status })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(eq(orderItem.id, input.itemId));
  if (!row || row.status === 'quote') throw notFound('That job was not found.');
  const item = row.item;
  if (item.artworkFileId || !item.artworkScene)
    throw badRequest(
      'This job is finished artwork uploaded by the customer. It is printed as supplied, so there is nothing to render. Download the file from the job.',
      'artwork_supplied',
    );
  // the approval gate (PRD section 8, D72): production files unlock only after an approved proof
  if (!item.approvedProofId)
    throw new ApiError(403, 'proof_not_approved', 'Production files unlock when the customer approves the proof (or staff record a forced approval).');
  if (item.flag === 'cancelled') throw badRequest('This job was cancelled.', 'job_cancelled');
  const scene = SceneSchema.parse(item.artworkScene);
  const prod = await loadForPricing({ id: item.productId }, { allowDraft: true });

  // a list is optional; without one the run makes one file set
  const csvFileId = item.csvFileId;
  let csv: CsvData | null = null;
  if (csvFileId) {
    csv = await readCsv(csvFileId);
    if (csv.rows.length === 0) throw invalid({ csvFileId: ['The list has no rows.'] });
    // every linked text must have its column, or every row would print the typed text
    const missing = [...new Set(scene.elements.flatMap((e) => (e.kind === 'text' && e.csvColumn && !csv!.columns.includes(e.csvColumn) ? [e.csvColumn] : [])))];
    if (missing.length) throw invalid({ csvFileId: [`The list has no column named ${missing.map((m) => `“${m}”`).join(', ')}.`] });
  }

  const formats = [...new Set(input.formats ?? (csv ? ['pdf'] : ['pdf', 'png']))];
  const [run] = await db()
    .insert(outputRun)
    .values({
      designId: item.designId,
      itemId: item.id,
      createdBy: actor.id,
      // files are named from the job number: PH-2041_Numbers_20260307_Output (D56)
      ref: item.jobNumber,
      productSlug: prod.doc.slug,
      formats,
      dpi: prod.doc.print.dpi,
      scene,
      csvFileId,
    })
    .returning();
  const rows = csv ? csv.rows.map((_, i) => i) : [null];
  for (let i = 0; i < rows.length; i += 500)
    await db()
      .insert(outputItem)
      .values(rows.slice(i, i + 500).map((rowIndex) => ({ runId: run.id, rowIndex })));

  // a single design is ready when this call returns; a batch is worked off by `process`
  if (!csv) await processRun(run.id);
  return getRun(run.id);
}

/* ---------- work through a chunk ---------- */

type Claimed = { id: string; rowIndex: number | null };

async function claimItems(runId: string, limit: number): Promise<Claimed[]> {
  // skip locked rows so two calls at once never render the same item
  const rows = await db().execute<{ id: string; row_index: number | null }>(sql`
    update output_item set status = 'processing', claimed_at = now()
    where id in (
      select id from output_item
      where run_id = ${runId}
        and (status = 'pending' or (status = 'processing' and claimed_at < now() - make_interval(mins => ${CLAIM_TIMEOUT_MINUTES})))
      order by row_index nulls first
      limit ${limit}
      for update skip locked
    )
    returning id, row_index`);
  return rows.map((r) => ({ id: r.id, rowIndex: r.row_index }));
}

export async function processRun(runId: string) {
  const [run] = await db().select().from(outputRun).where(eq(outputRun.id, runId));
  if (!run) throw notFound('That run was not found.');
  const claimed = await claimItems(runId, CHUNK_SIZE);
  if (claimed.length === 0) return getRun(runId);

  registerServerFonts();
  const scene = SceneSchema.parse(run.scene);
  const base = runBaseName({ ref: run.ref, productSlug: run.productSlug, at: run.createdAt });
  const csv = run.csvFileId && claimed.some((c) => c.rowIndex !== null) ? await readCsv(run.csvFileId) : null;
  const page = { widthMm: scene.widthMm, heightMm: scene.heightMm, bleedMm: scene.bleedMm };

  let fonts, pictures: Map<string, string>;
  try {
    fonts = await loadFontsFor(scene.elements.flatMap((e) => (e.kind === 'text' ? [{ font: e.font, weight: e.weight }] : [])));
    pictures = await loadPictures(scene, run.dpi);
  } catch (error) {
    // nothing can be drawn: put the claimed items back as failed with the reason
    const message = error instanceof Error ? error.message : 'The artwork could not be loaded.';
    await db()
      .update(outputItem)
      .set({ status: 'failed', issue: message.slice(0, 300), claimedAt: null })
      .where(
        inArray(
          outputItem.id,
          claimed.map((c) => c.id),
        ),
      );
    return getRun(runId);
  }

  for (const item of claimed) {
    try {
      const csvRow = item.rowIndex !== null && csv ? csv.rows[item.rowIndex] : undefined;
      if (item.rowIndex !== null && !csvRow) throw new Error('The list no longer has this row.');
      const { node, report } = buildSvg(scene, { mode: 'print', fonts, imageHref: (id) => pictures.get(id) ?? null, csvRow });
      const label = (id: string) => scene.elements.find((e) => e.id === id)?.label ?? id;
      // text that does not fit or lacks letters is still made, but staff are told (D55)
      const problems = Object.values(report).flatMap((r) => [
        ...(r.overflow ? [`“${label(r.id)}” does not fit its box`] : []),
        ...(r.missing?.length ? [`“${label(r.id)}” has letters the font cannot draw (${r.missing.join(' ')})`] : []),
        ...(r.skipped ? [`“${label(r.id)}” was skipped: ${r.skipped}`] : []),
      ]);

      const made: { pdfFileId?: string; pngFileId?: string } = {};
      if (run.formats.includes('pdf')) {
        const name = outputFileName(base, 'pdf', item.rowIndex);
        const f = await createServerFile({ purpose: 'output', ownerId: null, fileName: name, body: await renderPdf(node, page, name) });
        made.pdfFileId = f.id;
      }
      if (run.formats.includes('png')) {
        const f = await createServerFile({
          purpose: 'output',
          ownerId: null,
          fileName: outputFileName(base, 'png', item.rowIndex),
          body: await renderPng(node, page, run.dpi),
        });
        made.pngFileId = f.id;
      }
      await db()
        .update(outputItem)
        .set({ ...made, status: problems.length ? 'attention' : 'ok', issue: problems.join('; ') || null, claimedAt: null })
        .where(eq(outputItem.id, item.id));
    } catch (error) {
      console.error('print output failed', { runId, item: item.id, error });
      const message = error instanceof Error ? error.message : 'This file could not be made.';
      await db()
        .update(outputItem)
        .set({ status: 'failed', issue: message.slice(0, 300), claimedAt: null })
        .where(eq(outputItem.id, item.id));
    }
  }
  return getRun(runId);
}

/* ---------- read, retry ---------- */

export async function getRun(runId: string, offset = 0) {
  const [run] = await db().select().from(outputRun).where(eq(outputRun.id, runId));
  if (!run) throw notFound('That run was not found.');
  const counts = await db().select({ status: outputItem.status, n: count() }).from(outputItem).where(eq(outputItem.runId, runId)).groupBy(outputItem.status);
  const by = Object.fromEntries(counts.map((c) => [c.status, c.n])) as Partial<Record<(typeof counts)[number]['status'], number>>;
  const total = counts.reduce((sum, c) => sum + c.n, 0);
  const waiting = (by.pending ?? 0) + (by.processing ?? 0);
  const items = await db()
    .select()
    .from(outputItem)
    .where(eq(outputItem.runId, runId))
    .orderBy(asc(outputItem.rowIndex))
    .limit(MAX_ITEMS_LISTED)
    .offset(offset);
  return {
    id: run.id,
    designId: run.designId,
    ref: run.ref,
    name: runBaseName({ ref: run.ref, productSlug: run.productSlug, at: run.createdAt }),
    formats: run.formats,
    dpi: run.dpi,
    hasList: Boolean(run.csvFileId),
    createdAt: run.createdAt.toISOString(),
    status: waiting > 0 ? ('running' as const) : (by.failed ?? 0) > 0 ? ('finished_with_failures' as const) : ('done' as const),
    counts: { total, pending: waiting, ok: by.ok ?? 0, attention: by.attention ?? 0, failed: by.failed ?? 0 },
    zipParts: Math.ceil(((by.ok ?? 0) + (by.attention ?? 0)) / ZIP_PART_ROWS),
    items: items.map((i) => ({ id: i.id, row: i.rowIndex, status: i.status, issue: i.issue, hasPdf: Boolean(i.pdfFileId), hasPng: Boolean(i.pngFileId) })),
  };
}

export async function retryFailed(runId: string) {
  await getRun(runId); // 404 for an unknown run
  await db()
    .update(outputItem)
    .set({ status: 'pending', issue: null })
    .where(and(eq(outputItem.runId, runId), eq(outputItem.status, 'failed')));
  return getRun(runId);
}

/* ---------- downloads (staff only, D57) ---------- */

export async function singleFileUrl(runId: string, itemId: string, kind: 'pdf' | 'png') {
  const [item] = await db()
    .select()
    .from(outputItem)
    .where(and(eq(outputItem.id, itemId), eq(outputItem.runId, runId)));
  const fileId = kind === 'pdf' ? item?.pdfFileId : item?.pngFileId;
  if (!item || !fileId) throw notFound('That file was not found.');
  const [f] = await db().select().from(file).where(eq(file.id, fileId));
  if (!f) throw notFound('That file was not found.');
  return {
    url: await storage.presignDownload(f.objectKey, {
      fileName: f.originalName,
      disposition: 'attachment',
      contentType: f.mimeType,
      expiresInSeconds: DOWNLOAD_URL_SECONDS,
    }),
    name: f.originalName,
  };
}

const csvCell = (v: string) => `"${safeCell(v).replace(/"/g, '""')}"`;

/** Rows in one ZIP. A bigger run comes in parts, so one download cannot use up a serverless function. */
export const ZIP_PART_ROWS = 500;

/** Every finished file in one ZIP, streamed one file at a time. A manifest lists each row and what needs a look. */
export async function zipRun(runId: string, part = 1): Promise<{ name: string; stream: ReadableStream<Uint8Array> }> {
  const run = await getRun(runId);
  const all = await db()
    .select({ item: outputItem, pdf: { key: file.objectKey, name: file.originalName } })
    .from(outputItem)
    .leftJoin(file, eq(outputItem.pdfFileId, file.id))
    .where(and(eq(outputItem.runId, runId), inArray(outputItem.status, ['ok', 'attention'])))
    .orderBy(asc(outputItem.rowIndex))
    .limit(ZIP_PART_ROWS)
    .offset((part - 1) * ZIP_PART_ROWS);
  if (all.length === 0) throw notFound('There are no finished files yet.');
  const pngIds = all.flatMap((a) => (a.item.pngFileId ? [a.item.pngFileId] : []));
  const pngs = pngIds.length ? await db().select().from(file).where(inArray(file.id, pngIds)) : [];
  const pngById = new Map(pngs.map((p) => [p.id, p]));

  // one entry per file to add, in order; the manifest goes last, once every row is known
  const entries: { path: string; key: string }[] = [];
  const manifest = ['row,status,issue,pdf,png'];
  for (const a of all) {
    const png = a.item.pngFileId ? pngById.get(a.item.pngFileId) : undefined;
    if (a.pdf?.key) entries.push({ path: `${run.name}/${a.pdf.name}`, key: a.pdf.key });
    if (png) entries.push({ path: `${run.name}/${png.originalName}`, key: png.objectKey });
    manifest.push(
      [
        a.item.rowIndex === null ? '' : String(a.item.rowIndex + 1),
        a.item.status,
        csvCell(a.item.issue ?? ''),
        a.pdf?.name ?? '',
        png?.originalName ?? '',
      ].join(','),
    );
  }

  let index = 0;
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  // stored, not compressed: PDF and PNG are already compressed
  const zip = new Zip((err, chunk, final) => {
    if (err) return controller.error(err);
    controller.enqueue(chunk);
    if (final) controller.close();
  });
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    // read one file per pull, so a slow client never makes us hold a whole batch
    async pull() {
      if (index < entries.length) {
        const e = entries[index++];
        const part = new ZipPassThrough(e.path);
        zip.add(part);
        part.push(await storage.readObject(e.key), true);
      } else if (index === entries.length) {
        index++;
        const part = new ZipPassThrough(`${run.name}/manifest.csv`);
        zip.add(part);
        part.push(new TextEncoder().encode(manifest.join('\r\n') + '\r\n'), true);
        zip.end();
      }
    },
  });
  return { name: run.zipParts > 1 ? `${run.name}-part-${part}.zip` : `${run.name}.zip`, stream };
}

/** Removes a run and every file it made. */
export async function deleteRun(runId: string) {
  const [run] = await db().select().from(outputRun).where(eq(outputRun.id, runId));
  if (!run) throw notFound('That run was not found.');
  const items = await db().select({ pdf: outputItem.pdfFileId, png: outputItem.pngFileId }).from(outputItem).where(eq(outputItem.runId, runId));
  const ids = items.flatMap((i) => [i.pdf, i.png]).filter((x): x is string => Boolean(x));
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await db()
      .select()
      .from(file)
      .where(inArray(file.id, ids.slice(i, i + 200)));
    for (const row of rows) await storage.deleteObject(row.objectKey);
    await db()
      .delete(file)
      .where(
        inArray(
          file.id,
          rows.map((r) => r.id),
        ),
      );
  }
  await db().delete(outputRun).where(eq(outputRun.id, runId));
}
