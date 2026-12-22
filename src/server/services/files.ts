import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { and, count, eq, inArray, lt } from 'drizzle-orm';
import { can, isAdmin } from '@/lib/access';
import {
  checkUpload,
  DOWNLOAD_URL_SECONDS,
  EXTENSIONS,
  extensionOf,
  FILE_POLICY,
  MAX_PENDING_PER_USER,
  PENDING_MAX_AGE_HOURS,
  slugifyName,
  SVG_MAX_BYTES,
  UPLOAD_URL_SECONDS,
  type FileExtension,
  type FilePurpose,
} from '@/lib/files';
import { ApiError, badRequest, conflict, forbidden, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { checkSvg, HEAD_BYTES, sniffHead, type SniffResult } from '@/server/files/sniff';
import * as storage from './storage';

const { file } = tables;
type FileRow = typeof file.$inferSelect;
type Actor = { id: string; role?: string | null };

/** What the API shows about a file. The object key stays on the server. */
export const publicFile = (row: FileRow) => ({
  id: row.id,
  purpose: row.purpose,
  status: row.status,
  name: row.slugName,
  originalName: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes,
  createdAt: row.createdAt,
  readyAt: row.readyAt,
});

/** {purpose}/{userId}/{yyyy}/{mm}/{fileId}/{slug}.{ext}: grouped by owner and month, never guessable from a name. */
export function objectKeyFor(input: { purpose: FilePurpose; ownerId: string | null; id: string; slugName: string; at?: Date }) {
  const at = input.at ?? new Date();
  const yyyy = at.getUTCFullYear();
  const mm = String(at.getUTCMonth() + 1).padStart(2, '0');
  return `${input.purpose}/${input.ownerId ?? 'system'}/${yyyy}/${mm}/${input.id}/${input.slugName}`;
}

/* ---------- who may do what (D35) ---------- */

export function assertCanUpload(purpose: FilePurpose, actor: Actor) {
  const rule = FILE_POLICY[purpose].upload;
  if (rule === 'server') throw forbidden('That kind of file is made by the system, not uploaded.');
  // template backgrounds belong to the template editor, proofs to people who work on jobs
  if (rule === 'admin' && !can(actor.role, purpose === 'proof' ? { job: ['update'] } : { template: ['update'] })) throw forbidden();
}

/**
 * Download rule per purpose. A person who may not see a file gets "not found", not
 * "forbidden", so file ids cannot be probed. Production files need the download permission.
 */
export function canDownload(row: Pick<FileRow, 'purpose' | 'ownerId'>, actor: Actor): boolean {
  const rule = FILE_POLICY[row.purpose].download;
  const staff = can(actor.role, { file: ['download'] });
  if (rule === 'signedIn') return true;
  if (rule === 'admin') return staff;
  return staff || row.ownerId === actor.id;
}

/* ---------- upload ---------- */

export async function createUpload(actor: Actor, input: { purpose: FilePurpose; fileName: string; mimeType: string; sizeBytes: number }) {
  assertCanUpload(input.purpose, actor);
  const checked = checkUpload(input.purpose, input.fileName, input.mimeType, input.sizeBytes);
  if (!checked.ok) throw invalid({ fileName: [checked.message] }, checked.message);

  const [{ open }] = await db()
    .select({ open: count() })
    .from(file)
    .where(and(eq(file.ownerId, actor.id), eq(file.status, 'pending')));
  if (open >= MAX_PENDING_PER_USER) {
    throw new ApiError(429, 'too_many_uploads', 'Too many uploads are waiting to finish. Finish or cancel them, then try again.');
  }

  const id = randomUUID();
  const slugName = `${slugifyName(input.fileName)}.${checked.ext}`;
  const objectKey = objectKeyFor({ purpose: input.purpose, ownerId: actor.id, id, slugName });
  const [row] = await db()
    .insert(file)
    .values({
      id,
      ownerId: actor.id,
      purpose: input.purpose,
      objectKey,
      originalName: input.fileName.slice(0, 255),
      slugName,
      mimeType: checked.mime,
      sizeBytes: input.sizeBytes,
    })
    .returning();

  const signed = await storage.presignUpload(objectKey, checked.mime, input.sizeBytes, UPLOAD_URL_SECONDS);
  return {
    file: publicFile(row),
    upload: { url: signed.url, method: 'PUT' as const, headers: signed.headers, expiresAt: new Date(Date.now() + UPLOAD_URL_SECONDS * 1000).toISOString() },
  };
}

/**
 * Called after the browser's PUT. Trusts nothing the browser said: the object must exist, be
 * exactly the size that was signed, and look like the type its name claims. Otherwise it is
 * deleted and the row marked rejected (D34).
 */
export async function confirmUpload(actor: Actor, fileId: string) {
  const row = await loadOwned(fileId, actor);
  if (row.status === 'ready') return publicFile(row);
  if (row.status === 'rejected') throw conflict('That upload was rejected. Choose the file again.', 'file_rejected');

  const head = await storage.headObject(row.objectKey);
  if (!head) throw conflict('We have not received that file yet. Upload it again.', 'upload_missing');

  const ext = extensionOf(row.slugName) as FileExtension;
  let problem: string | null = null;
  if (head.sizeBytes !== row.sizeBytes) problem = 'The file that arrived is not the one that was announced.';
  else if (head.contentType && head.contentType.split(';')[0].trim().toLowerCase() !== row.mimeType) problem = 'The file type changed during upload.';
  else {
    const verdict = await inspectContent(row.objectKey, ext, head.sizeBytes);
    if (!verdict.ok) problem = verdict.reason;
  }

  if (problem) {
    await storage.deleteObject(row.objectKey);
    await db().update(file).set({ status: 'rejected' }).where(eq(file.id, row.id));
    throw new ApiError(422, 'file_rejected', problem);
  }

  // only a pending row can become ready, so two confirms at once cannot both win
  const [ready] = await db()
    .update(file)
    .set({ status: 'ready', readyAt: new Date(), checksum: head.etag ?? null })
    .where(and(eq(file.id, row.id), eq(file.status, 'pending')))
    .returning();
  return publicFile(ready ?? row);
}

async function inspectContent(key: string, ext: FileExtension, size: number): Promise<SniffResult> {
  if (ext === 'svg') {
    if (size > SVG_MAX_BYTES) return { ok: false, reason: 'That SVG is too large.' };
    return checkSvg(await storage.readObject(key));
  }
  return sniffHead(ext, await storage.readObject(key, { start: 0, end: Math.min(size, HEAD_BYTES) - 1 }));
}

/* ---------- download ---------- */

const INLINE_OK = new Set<FileExtension>(['png', 'jpg', 'webp', 'pdf']);

export async function getDownloadUrl(actor: Actor, fileId: string, disposition: 'inline' | 'attachment' = 'attachment') {
  const [row] = await db().select().from(file).where(eq(file.id, fileId)).limit(1);
  if (!row || !canDownload(row, actor)) throw notFound('That file was not found.');
  if (row.status !== 'ready') throw conflict('That file is not ready yet.', 'file_not_ready');

  const ext = extensionOf(row.slugName) as FileExtension;
  // only formats a browser shows safely may open in the page; the rest always download
  const shown = disposition === 'inline' && INLINE_OK.has(ext) ? 'inline' : 'attachment';
  const url = await storage.presignDownload(row.objectKey, {
    fileName: row.slugName,
    disposition: shown,
    contentType: EXTENSIONS[ext].mime,
    expiresInSeconds: DOWNLOAD_URL_SECONDS,
  });
  return { url, name: row.slugName, mimeType: row.mimeType, expiresAt: new Date(Date.now() + DOWNLOAD_URL_SECONDS * 1000).toISOString() };
}

/* ---------- delete ---------- */

export async function deleteFile(actor: Actor, fileId: string) {
  const row = await loadOwned(fileId, actor, { adminToo: true });
  try {
    await db().delete(file).where(eq(file.id, row.id));
  } catch (error) {
    // later tables (designs, orders) point at files; Postgres refuses while one still does
    if (pgCode(error) === '23503') throw conflict('That file is still used by a design or an order.', 'file_in_use');
    throw error;
  }
  await storage.deleteObject(row.objectKey);
}

/* ---------- files made by our own code ---------- */

/**
 * For proofs, invoices and print outputs: the server has the bytes, so it uploads and
 * records them in one go. `ownerId` is the customer the file belongs to (null for files
 * only staff ever see). Sections 08, 09 and 10 use this.
 */
export async function createServerFile(input: { purpose: FilePurpose; ownerId: string | null; fileName: string; body: Uint8Array; mimeType?: string }) {
  const policy = FILE_POLICY[input.purpose];
  const ext = extensionOf(input.fileName);
  if (!ext || !(policy.types as readonly string[]).includes(ext)) throw badRequest(`A ${policy.label.toLowerCase()} cannot be a .${ext ?? 'unknown'} file.`);
  if (input.body.byteLength === 0 || input.body.byteLength > policy.maxBytes)
    throw badRequest(`A ${policy.label.toLowerCase()} must be between 1 byte and ${policy.maxBytes} bytes.`);

  const id = randomUUID();
  const slugName = `${slugifyName(input.fileName)}.${ext}`;
  const objectKey = objectKeyFor({ purpose: input.purpose, ownerId: input.ownerId, id, slugName });
  const mime = input.mimeType ?? EXTENSIONS[ext].mime;
  await storage.putObject(objectKey, input.body, mime);
  try {
    const [row] = await db()
      .insert(file)
      .values({
        id,
        ownerId: input.ownerId,
        purpose: input.purpose,
        status: 'ready',
        objectKey,
        originalName: input.fileName.slice(0, 255),
        slugName,
        mimeType: mime,
        sizeBytes: input.body.byteLength,
        checksum: createHash('sha256').update(input.body).digest('hex'),
        readyAt: new Date(),
      })
      .returning();
    return publicFile(row);
  } catch (error) {
    // do not leave an object nobody knows about
    await storage.deleteObject(objectKey);
    throw error;
  }
}

/* ---------- housekeeping ---------- */

/**
 * Removes uploads that were announced but never confirmed, and rejected rows, once they are
 * a day old. Run on a schedule (wired at deploy, section 16). Returns how many were removed.
 */
export async function purgeStaleUploads(now = new Date(), limit = 500) {
  const cutoff = new Date(now.getTime() - PENDING_MAX_AGE_HOURS * 3600 * 1000);
  const stale = await db()
    .select({ id: file.id, objectKey: file.objectKey })
    .from(file)
    .where(and(inArray(file.status, ['pending', 'rejected']), lt(file.createdAt, cutoff)))
    .limit(limit);
  for (const row of stale) {
    await storage.deleteObject(row.objectKey);
    await db().delete(file).where(eq(file.id, row.id));
  }
  return stale.length;
}

/* ---------- helpers ---------- */

/** Loads a file the actor owns. Anyone else, including other customers, gets "not found". */
async function loadOwned(fileId: string, actor: Actor, opts: { adminToo?: boolean } = {}): Promise<FileRow> {
  const [row] = await db().select().from(file).where(eq(file.id, fileId)).limit(1);
  const mine = row?.ownerId === actor.id;
  if (!row || !(mine || (opts.adminToo && isAdmin(actor.role)))) throw notFound('That file was not found.');
  return row;
}

function pgCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}
