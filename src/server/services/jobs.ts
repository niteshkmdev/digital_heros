import 'server-only';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { can } from '@/lib/access';
import { loadFontsFor } from '@/lib/design/font-loader';
import { checkRow } from '@/lib/design/rows';
import { SceneSchema, type Scene } from '@/lib/design/scene';
import { moveKind, needsApproval, pickSampleRows, STAGES, type Flag, type Stage } from '@/lib/jobs';
import type { OrderSnapshot } from '@/lib/pricing';
import { ApiError, badRequest, conflict, forbidden, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { renderProofSheet, type ProofSample } from '@/server/print/proof';
import { registerServerFonts } from '@/server/print/render';
import { createServerFile } from './files';
import { notifyDecision, notifyFlag, notifyProofReady, notifyStage } from './notifications';
import { loadPictures, readCsv } from './outputs';
import * as storage from './storage';
import { DOWNLOAD_URL_SECONDS } from '@/lib/files';

const { order, orderItem, proof, proofDecision, jobEvent, file, user, product, outputRun } = tables;
type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];
type Item = typeof orderItem.$inferSelect;
type Actor = { id: string; role?: string | null };

/** How many rows of a list are checked for the proof sheet's "needs attention" picks. */
const SCAN_ROWS = 1000;

/* ---------- shared pieces ---------- */

/** Moves a job and writes its history in the same step. */
async function setStage(tx: Tx, item: Pick<Item, 'id' | 'stage'>, to: Stage, e: { actorId: string | null; reason?: string | null; forced?: boolean }) {
  await tx.update(orderItem).set({ stage: to }).where(eq(orderItem.id, item.id));
  await tx
    .insert(jobEvent)
    .values({ itemId: item.id, fromStage: item.stage, toStage: to, forced: e.forced ?? false, reason: e.reason ?? null, actorId: e.actorId });
}

const nextVersion = async (tx: Tx, itemId: string) => {
  const [row] = await tx
    .select({ v: sql<number>`coalesce(max(${proof.version}), 0)::int` })
    .from(proof)
    .where(eq(proof.itemId, itemId));
  return row.v + 1;
};

/** A new version replaces any proof still waiting or sent back for changes (D69). */
const supersedeOpen = (tx: Tx, itemId: string) =>
  tx
    .update(proof)
    .set({ status: 'superseded' })
    .where(and(eq(proof.itemId, itemId), inArray(proof.status, ['pending', 'changes_requested'])));

async function loadItem(id: string, byJobNumber = false) {
  const [row] = await db()
    .select({ item: orderItem, o: order })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(byJobNumber ? eq(orderItem.jobNumber, id) : eq(orderItem.id, id));
  if (!row || row.o.status === 'quote') throw notFound('That job was not found.');
  return row;
}

/* ---------- the automatic proof (D67, D68) ---------- */

/** Makes the next proof version from the job's own artwork. Only for online designs. */
export async function makeAutoProof(itemId: string, actorId: string | null) {
  const { item, o } = await loadItem(itemId);
  if (!item.artworkScene) throw badRequest('This job has finished artwork from the customer, so staff make its proof.', 'no_design');
  if (!['order', 'artwork', 'proof'].includes(item.stage) || item.flag === 'cancelled') throw conflict('This job cannot get a new proof now.', 'wrong_stage');
  if (item.approvedProofId && item.stage !== 'proof') throw conflict('This job is past its proof.', 'wrong_stage');

  registerServerFonts();
  const scene = SceneSchema.parse(item.artworkScene) as Scene;
  const snapshot = item.config as OrderSnapshot;
  const fonts = await loadFontsFor([
    { font: 'Jost', weight: 600 },
    ...scene.elements.flatMap((e) => (e.kind === 'text' ? [{ font: e.font, weight: e.weight }] : [])),
  ]);
  const pictures = await loadPictures(scene, 200);

  const samples: ProofSample[] = [];
  let sampleNote: string | null = null;
  if (item.csvFileId) {
    const csv = await readCsv(item.csvFileId);
    const flagged: number[] = [];
    for (let i = 0; i < Math.min(csv.rows.length, SCAN_ROWS) && flagged.length < 2; i++) if (checkRow(scene, fonts, csv.rows[i])) flagged.push(i);
    const picks = pickSampleRows(csv.rows.length, flagged);
    const linked = scene.elements.flatMap((e) => (e.kind === 'text' && e.csvColumn ? [e.csvColumn] : []));
    for (const i of picks) {
      const row = csv.rows[i];
      const first = linked.map((c) => row[c]).find(Boolean);
      samples.push({ row, label: `Row ${i + 1} of ${csv.rows.length}${first ? `: ${first.slice(0, 30)}` : ''}` });
    }
    sampleNote = `Sample of ${picks.length} of ${csv.rows.length} rows. Every row is made after you approve.`;
  } else samples.push({ label: 'Your artwork' });

  const png = await renderProofSheet({
    scene,
    fonts,
    pictures,
    productDpi: 300,
    samples,
    heading: `${item.jobNumber}   ${snapshot.product.name}   ${snapshot.size.widthMm} x ${snapshot.size.heightMm} mm`,
  });

  const made = await db().transaction(async (tx) => {
    // lock the job so two proofs made at once get different version numbers
    const [locked] = await tx.select().from(orderItem).where(eq(orderItem.id, item.id)).for('update');
    const version = await nextVersion(tx, item.id);
    const made = await createServerFile({ purpose: 'proof', ownerId: o.customerId, fileName: `${item.jobNumber}_proof_v${version}.png`, body: png });
    await supersedeOpen(tx, item.id);
    const [row] = await tx
      .insert(proof)
      .values({ itemId: item.id, version, fileId: made.id, source: 'automatic', note: sampleNote, sentById: actorId })
      .returning();
    if (locked.stage !== 'proof') await setStage(tx, locked, 'proof', { actorId, reason: version === 1 ? 'Proof ready' : `Proof v${version} ready` });
    return { id: row.id, version };
  });
  await notifyProofReady(o.id, item.id);
  return made;
}

/** After payment: online designs get their proof straight away, supplied artwork waits for staff. */
export async function startJobs(orderId: string) {
  const items = await db()
    .select()
    .from(orderItem)
    .where(and(eq(orderItem.orderId, orderId), eq(orderItem.stage, 'order')));
  for (const item of items) {
    try {
      if (item.artworkScene) await makeAutoProof(item.id, null);
      else await db().transaction((tx) => setStage(tx, item, 'artwork', { actorId: null, reason: 'Waiting for staff to check the supplied artwork' }));
    } catch (error) {
      // the job stays in Order and shows up for staff, who can try the proof again
      console.error('could not start job', { item: item.id, error });
    }
  }
}

/* ---------- staff proof upload (D73) ---------- */

export const StaffProofSchema = z.object({ fileId: z.uuid(), note: z.string().trim().max(1000).optional() });

export async function addStaffProof(actor: Actor, itemId: string, input: z.infer<typeof StaffProofSchema>) {
  const { item, o } = await loadItem(itemId);
  if (!['order', 'artwork', 'proof'].includes(item.stage) || item.flag === 'cancelled') throw conflict('This job cannot get a new proof now.', 'wrong_stage');
  const [f] = await db().select().from(file).where(eq(file.id, input.fileId));
  // the file must be the one this staff member just uploaded as a proof
  if (!f || f.ownerId !== actor.id || f.purpose !== 'proof' || f.status !== 'ready')
    throw invalid({ fileId: ['Upload the proof file first, then add it to the job.'] });
  const [used] = await db().select({ id: proof.id }).from(proof).where(eq(proof.fileId, f.id));
  if (used) throw invalid({ fileId: ['That file is already a proof.'] });

  const made = await db().transaction(async (tx) => {
    const [locked] = await tx.select().from(orderItem).where(eq(orderItem.id, item.id)).for('update');
    const version = await nextVersion(tx, item.id);
    await supersedeOpen(tx, item.id);
    // from now on the customer may download it (owner rule); the staff member keeps access through the permission
    await tx.update(file).set({ ownerId: o.customerId }).where(eq(file.id, f.id));
    const [row] = await tx
      .insert(proof)
      .values({ itemId: item.id, version, fileId: f.id, source: 'staff', note: input.note || null, sentById: actor.id })
      .returning();
    if (locked.stage !== 'proof') await setStage(tx, locked, 'proof', { actorId: actor.id, reason: version === 1 ? 'Proof ready' : `Proof v${version} ready` });
    return { id: row.id, version };
  });
  await notifyProofReady(o.id, item.id);
  return made;
}

/* ---------- customer decisions (D69) ---------- */

export const DecisionSchema = z.object({ decision: z.enum(['approved', 'changes_requested']), message: z.string().trim().max(2000).optional() });

export async function decide(customer: { id: string }, jobNumber: string, version: number, input: z.infer<typeof DecisionSchema>) {
  const { item, o } = await loadItem(jobNumber, true);
  // someone else's job looks like one that does not exist
  if (o.customerId !== customer.id) throw notFound('That job was not found.');
  if (input.decision === 'changes_requested' && (input.message?.length ?? 0) < 3) throw invalid({ message: ['Tell us what to change.'] });

  await db().transaction(async (tx) => {
    const [locked] = await tx.select().from(orderItem).where(eq(orderItem.id, item.id)).for('update');
    if (locked.flag !== 'none')
      throw conflict(locked.flag === 'on_hold' ? 'This job is on hold. We will be in touch.' : 'This job was cancelled.', 'job_not_open');
    const [p] = await tx
      .select()
      .from(proof)
      .where(and(eq(proof.itemId, item.id), eq(proof.version, version)))
      .for('update');
    if (!p) throw notFound('That proof was not found.');
    const [latest] = await tx
      .select({ v: sql<number>`max(${proof.version})::int` })
      .from(proof)
      .where(eq(proof.itemId, item.id));
    if (locked.stage !== 'proof' || p.status !== 'pending' || p.version !== latest.v)
      throw conflict('This proof can no longer be decided on. Open the job to see the latest version.', 'proof_not_current');

    await tx.insert(proofDecision).values({ proofId: p.id, decision: input.decision, message: input.message || null, actorId: customer.id });
    if (input.decision === 'approved') {
      await tx.update(proof).set({ status: 'approved' }).where(eq(proof.id, p.id));
      await tx.update(orderItem).set({ approvedProofId: p.id }).where(eq(orderItem.id, item.id));
      await setStage(tx, locked, 'production', { actorId: customer.id, reason: `Proof v${p.version} approved` });
    } else {
      await tx.update(proof).set({ status: 'changes_requested' }).where(eq(proof.id, p.id));
      await setStage(tx, locked, 'artwork', { actorId: customer.id, reason: `Changes requested on v${p.version}: ${input.message}` });
    }
  });
  // staff hear about the decision; an approval also tells the customer the job is now in production
  await notifyDecision(o.id, item.id, input.decision);
  if (input.decision === 'approved') await notifyStage(o.id, item.id, 'production');
  return getJobForCustomer(customer, jobNumber);
}

/* ---------- staff stage moves, forced moves and flags (D70, D71) ---------- */

export const StageSchema = z.object({ to: z.enum(STAGES), reason: z.string().trim().max(1000).optional() });

export async function moveStage(actor: Actor, itemId: string, input: z.infer<typeof StageSchema>) {
  const { item, o } = await loadItem(itemId);
  if (item.flag !== 'none') throw conflict(item.flag === 'on_hold' ? 'Take the job off hold first.' : 'This job was cancelled.', 'job_not_open');
  const to = input.to;
  const kind = moveKind(item.stage, to);
  if (kind === 'invalid') throw badRequest('That is not a move this job can make.', 'bad_move');
  const forced = kind === 'force';
  if (forced) {
    if (!can(actor.role, { job: ['force'] })) throw forbidden('Only people allowed to force a job can make this move.');
    if ((input.reason?.length ?? 0) < 3) throw invalid({ reason: ['Give a reason for forcing this move.'] });
  }

  await db().transaction(async (tx) => {
    const [locked] = await tx.select().from(orderItem).where(eq(orderItem.id, item.id)).for('update');
    if (locked.stage !== item.stage) throw conflict('The job changed while you were working. Reload and try again.', 'stale');
    // production and completed need an approved proof; a forced move records the approval it skipped (D30)
    if (needsApproval(to) && !locked.approvedProofId) {
      const [latest] = await tx.select().from(proof).where(eq(proof.itemId, item.id)).orderBy(desc(proof.version)).limit(1);
      if (!latest) throw new ApiError(422, 'no_proof', 'There is no proof to approve yet. Make a proof first.');
      await tx.insert(proofDecision).values({ proofId: latest.id, decision: 'forced_approval', message: input.reason!, actorId: actor.id });
      await tx.update(proof).set({ status: 'approved' }).where(eq(proof.id, latest.id));
      await tx.update(orderItem).set({ approvedProofId: latest.id }).where(eq(orderItem.id, item.id));
    }
    await setStage(tx, locked, to, { actorId: actor.id, reason: input.reason || null, forced });
  });
  await notifyStage(o.id, item.id, to);
  return getJobForStaff(itemId);
}

export const FlagSchema = z.object({ flag: z.enum(['none', 'on_hold', 'cancelled']), reason: z.string().trim().max(1000).optional() });

export async function setFlag(actor: Actor, itemId: string, input: z.infer<typeof FlagSchema>) {
  const { item, o } = await loadItem(itemId);
  if (item.flag === input.flag) throw badRequest('The job is already like that.', 'no_change');
  // putting on hold or cancelling always needs a reason; releasing a hold does not
  if (input.flag !== 'none' && (input.reason?.length ?? 0) < 3) throw invalid({ reason: ['Give a reason.'] });
  if (item.flag === 'cancelled' && (input.reason?.length ?? 0) < 3) throw invalid({ reason: ['Give a reason for reopening a cancelled job.'] });
  await db().transaction(async (tx) => {
    await tx
      .update(orderItem)
      .set({ flag: input.flag as Flag })
      .where(eq(orderItem.id, item.id));
    await tx.insert(jobEvent).values({ itemId: item.id, flag: input.flag, reason: input.reason || null, actorId: actor.id });
  });
  // the customer is told about a hold or a cancel, with the staff reason (D95); releasing sends nothing
  await notifyFlag(o.id, item.id, input.flag);
  return getJobForStaff(itemId);
}

/* ---------- reading ---------- */

const fileUrl = async (fileId: string) => {
  const [f] = await db().select().from(file).where(eq(file.id, fileId));
  return f
    ? {
        id: f.id,
        name: f.originalName,
        mimeType: f.mimeType,
        url: await storage.presignDownload(f.objectKey, {
          fileName: f.originalName,
          disposition: 'inline',
          contentType: f.mimeType,
          expiresInSeconds: DOWNLOAD_URL_SECONDS,
        }),
      }
    : null;
};

async function proofsOf(itemId: string, withUrls: boolean) {
  const rows = await db().select().from(proof).where(eq(proof.itemId, itemId)).orderBy(asc(proof.version));
  const ids = rows.map((r) => r.id);
  const decisions = ids.length
    ? await db()
        .select({ d: proofDecision, name: user.name })
        .from(proofDecision)
        .leftJoin(user, eq(proofDecision.actorId, user.id))
        .where(inArray(proofDecision.proofId, ids))
        .orderBy(asc(proofDecision.createdAt))
    : [];
  return Promise.all(
    rows.map(async (p) => ({
      version: p.version,
      status: p.status,
      source: p.source,
      note: p.note,
      sentAt: p.sentAt.toISOString(),
      file: withUrls ? await fileUrl(p.fileId) : null,
      decisions: decisions
        .filter((x) => x.d.proofId === p.id)
        .map((x) => ({ decision: x.d.decision, message: x.d.message, by: x.name, at: x.d.createdAt.toISOString() })),
    })),
  );
}

/** What a customer sees of one of their jobs: the job, every proof version and the approval log. */
export async function getJobForCustomer(customer: { id: string }, jobNumber: string) {
  const { item, o } = await loadItem(jobNumber, true);
  if (o.customerId !== customer.id) throw notFound('That job was not found.');
  const proofs = await proofsOf(item.id, true);
  const s = item.config as OrderSnapshot;
  const latest = proofs.at(-1);
  return {
    jobNumber: item.jobNumber,
    orderNumber: o.number,
    product: s.product.name,
    size: `${s.size.widthMm} × ${s.size.heightMm} mm`,
    qty: item.qty,
    stage: item.stage,
    flag: item.flag,
    proofs,
    // the customer can decide only on the newest proof, while it waits and the job is open
    canDecide: item.stage === 'proof' && item.flag === 'none' && latest?.status === 'pending',
  };
}

/** The staff view of one job: everything above plus history, customer and supplied artwork. */
export async function getJobForStaff(itemId: string) {
  const { item, o } = await loadItem(itemId);
  const [customer] = await db().select({ name: user.name, email: user.email }).from(user).where(eq(user.id, o.customerId));
  const events = await db()
    .select({ e: jobEvent, name: user.name })
    .from(jobEvent)
    .leftJoin(user, eq(jobEvent.actorId, user.id))
    .where(eq(jobEvent.itemId, item.id))
    .orderBy(asc(jobEvent.createdAt));
  const s = item.config as OrderSnapshot;
  // print runs made for this job, newest first (the screen loads each one through the outputs routes)
  const runs = await db().select({ id: outputRun.id }).from(outputRun).where(eq(outputRun.itemId, item.id)).orderBy(desc(outputRun.createdAt));
  // the first rows of a list job, so staff see the variable data without downloading it
  let list: { columns: string[]; rows: Record<string, string>[]; total: number } | null = null;
  if (item.csvFileId) {
    try {
      const csv = await readCsv(item.csvFileId);
      list = { columns: csv.columns, rows: csv.rows.slice(0, 8), total: csv.totalRows };
    } catch {
      list = null;
    }
  }
  return {
    id: item.id,
    jobNumber: item.jobNumber,
    orderNumber: o.number,
    placedAt: (o.paidAt ?? o.createdAt).toISOString(),
    customer,
    runIds: runs.map((r) => r.id),
    list,
    product: s.product.name,
    size: `${s.size.widthMm} × ${s.size.heightMm} mm`,
    qty: item.qty,
    options: s.options.map((x) => ({ label: x.label, answer: x.answer })),
    stage: item.stage,
    flag: item.flag,
    approved: Boolean(item.approvedProofId),
    onlineDesign: Boolean(item.artworkScene),
    suppliedArtwork: Boolean(item.artworkFileId),
    hasList: Boolean(item.csvFileId),
    delivery: o.delivery,
    proofs: await proofsOf(item.id, true),
    events: events.map((x) => ({
      from: x.e.fromStage,
      to: x.e.toStage,
      flag: x.e.flag,
      forced: x.e.forced,
      reason: x.e.reason,
      by: x.name,
      at: x.e.createdAt.toISOString(),
    })),
  };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31.');

export const JobsQuery = z.object({
  stage: z.enum(STAGES).optional(),
  flag: z.enum(['none', 'on_hold', 'cancelled']).optional(),
  /** text search on job number, order number, customer name and email */
  q: z.string().trim().max(80).optional(),
  /** only this customer (name or email contains) */
  customer: z.string().trim().max(80).optional(),
  /** a product's slug */
  product: z.string().trim().max(60).optional(),
  from: day.optional(),
  to: day.optional(),
  /** only jobs whose production files are unlocked (an approved proof) */
  unlocked: z.enum(['yes', 'no']).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

/** The production list (D82): filters, paging and whether each job's files are unlocked. Serves the table and the board. */
export async function listJobs(q: z.infer<typeof JobsQuery>) {
  const where = [
    sql`${order.status} <> 'quote'`,
    ...(q.stage ? [eq(orderItem.stage, q.stage)] : []),
    ...(q.flag ? [eq(orderItem.flag, q.flag)] : []),
    ...(q.q ? [or(ilike(orderItem.jobNumber, `%${q.q}%`), ilike(order.number, `%${q.q}%`), ilike(user.email, `%${q.q}%`), ilike(user.name, `%${q.q}%`))!] : []),
    ...(q.customer ? [or(ilike(user.email, `%${q.customer}%`), ilike(user.name, `%${q.customer}%`))!] : []),
    ...(q.product ? [eq(product.slug, q.product)] : []),
    // dates are read as Indian calendar days
    ...(q.from ? [sql`${orderItem.createdAt} >= (${q.from}::date)::timestamp at time zone 'Asia/Kolkata'`] : []),
    ...(q.to ? [sql`${orderItem.createdAt} < ((${q.to}::date + 1)::timestamp at time zone 'Asia/Kolkata')`] : []),
    ...(q.unlocked === 'yes' ? [sql`${orderItem.approvedProofId} is not null`] : q.unlocked === 'no' ? [sql`${orderItem.approvedProofId} is null`] : []),
  ];
  const from = () =>
    db()
      .select({ item: orderItem, orderNumber: order.number, name: user.name, email: user.email })
      .from(orderItem)
      .innerJoin(order, eq(orderItem.orderId, order.id))
      .innerJoin(user, eq(order.customerId, user.id))
      .innerJoin(product, eq(orderItem.productId, product.id));
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .innerJoin(user, eq(order.customerId, user.id))
    .innerJoin(product, eq(orderItem.productId, product.id))
    .where(and(...where));
  const rows = await from()
    .where(and(...where))
    .orderBy(desc(orderItem.createdAt), desc(orderItem.position))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return {
    total: n,
    page: q.page,
    pageSize: q.pageSize,
    jobs: rows.map((r) => ({
      id: r.item.id,
      jobNumber: r.item.jobNumber,
      orderNumber: r.orderNumber,
      customer: { name: r.name, email: r.email },
      product: (r.item.config as OrderSnapshot).product.name,
      qty: r.item.qty,
      stage: r.item.stage,
      flag: r.item.flag,
      /** production files are unlocked once a proof is approved (PRD 11.2) */
      approved: Boolean(r.item.approvedProofId),
      createdAt: r.item.createdAt.toISOString(),
    })),
  };
}

/** A link to the file the customer supplied (printed as supplied, D49). */
export async function suppliedArtworkLink(itemId: string) {
  const { item } = await loadItem(itemId);
  if (!item.artworkFileId) throw notFound('This job has no supplied artwork.');
  const [f] = await db().select().from(file).where(eq(file.id, item.artworkFileId));
  if (!f) throw notFound('The artwork file is gone.');
  return {
    name: f.originalName,
    url: await storage.presignDownload(f.objectKey, {
      fileName: f.originalName,
      disposition: 'attachment',
      contentType: f.mimeType,
      expiresInSeconds: DOWNLOAD_URL_SECONDS,
    }),
  };
}
