import 'server-only';
import { and, asc, desc, eq } from 'drizzle-orm';
import { formatMoney } from '@/lib/format';
import type { OrderSnapshot } from '@/lib/pricing';
import { conflict, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { env } from '@/server/env';
import { sendMail } from './email';
import { noticeEmail, type CustomerKind, type NoticeKind, type StaffKind } from './email-templates';
import { getBusiness } from './settings';

const { emailLog, order, orderItem, user, proof, proofDecision, jobEvent, payment } = tables;

/**
 * Notification emails (section 13). Each call runs after the change is committed and never
 * throws: a mail problem is written to `email_log` and the console, not shown as a failed
 * payment or a failed approval (D93).
 */

/** Which emails customers get (D91). Take a kind out to stop sending it. */
export const CUSTOMER_KINDS: CustomerKind[] = ['order_paid', 'proof_ready', 'job_production', 'job_completed', 'job_on_hold', 'job_cancelled'];
const STAFF_KINDS: StaffKind[] = ['staff_new_order', 'staff_approved', 'staff_changes', 'staff_mismatch'];

type Refs = { orderId: string; itemId?: string };
type Built = { to: string | null; mail: { subject: string; html: string; text: string } };

const isStaff = (k: NoticeKind): k is StaffKind => (STAFF_KINDS as string[]).includes(k);

/** Builds one email from what the database says now, so a resend is always current. */
async function build(kind: NoticeKind, refs: Refs): Promise<Built> {
  const { NEXT_PUBLIC_APP_URL: base } = env(['NEXT_PUBLIC_APP_URL']);
  const [row] = await db().select({ o: order, name: user.name }).from(order).innerJoin(user, eq(order.customerId, user.id)).where(eq(order.id, refs.orderId));
  if (!row) throw notFound('That order was not found.');
  const items = await db().select().from(orderItem).where(eq(orderItem.orderId, refs.orderId)).orderBy(asc(orderItem.position));
  const jobs = items.map((i) => ({ jobNumber: i.jobNumber, product: (i.config as OrderSnapshot).product.name, qty: i.qty }));
  const item = refs.itemId ? items.find((i) => i.id === refs.itemId) : undefined;
  const one = item ? jobs[items.indexOf(item)] : undefined;

  // the newest proof and the customer's last decision on it, for the proof emails
  let version: number | undefined;
  let message: string | null = null;
  if (item) {
    const [p] = await db().select().from(proof).where(eq(proof.itemId, item.id)).orderBy(desc(proof.version)).limit(1);
    version = p?.version;
    if (p) {
      const [d] = await db().select().from(proofDecision).where(eq(proofDecision.proofId, p.id)).orderBy(desc(proofDecision.createdAt)).limit(1);
      message = d?.message ?? null;
    }
  }
  // the staff reason for a hold or cancel is the latest history entry with that flag
  let reason: string | null = null;
  if (item && (kind === 'job_on_hold' || kind === 'job_cancelled')) {
    const [e] = await db()
      .select({ reason: jobEvent.reason })
      .from(jobEvent)
      .where(and(eq(jobEvent.itemId, item.id), eq(jobEvent.flag, kind === 'job_on_hold' ? 'on_hold' : 'cancelled')))
      .orderBy(desc(jobEvent.createdAt))
      .limit(1);
    reason = e?.reason ?? null;
  }

  // what the gateway said it took, for the mismatch alert
  let received: string | undefined;
  if (kind === 'staff_mismatch') {
    const rows = await db().select({ raw: payment.raw }).from(payment).where(eq(payment.orderId, refs.orderId)).orderBy(desc(payment.createdAt));
    const amount = rows.map((r) => r.raw as { mismatch?: boolean; amountPaise?: number } | null).find((r) => r?.mismatch)?.amountPaise;
    received = amount === undefined ? 'another amount' : formatMoney(amount);
  }

  const staff = isStaff(kind);
  const url = staff
    ? kind === 'staff_new_order'
      ? `${base}/admin/jobs`
      : kind === 'staff_mismatch'
        ? `${base}/admin`
        : `${base}/admin/jobs/${item?.id ?? ''}`
    : kind === 'proof_ready'
      ? `${base}/proofs/${item?.jobNumber ?? ''}`
      : `${base}/orders/${row.o.number}`;
  const mail = noticeEmail(kind, {
    name: row.name,
    orderNumber: row.o.number,
    jobNumber: one?.jobNumber,
    product: one?.product,
    qty: one?.qty,
    total: formatMoney(row.o.totalPaise),
    jobs,
    version,
    reason,
    message,
    received,
    customer: row.name,
    url,
  });
  const to = staff ? (await getBusiness()).supportEmail || null : row.o.email;
  return { to, mail };
}

/** Sends one email and records the result. Returns the log row id. */
async function deliver(kind: NoticeKind, refs: Refs): Promise<string> {
  const built = await build(kind, refs);
  const base = { kind, orderId: refs.orderId, itemId: refs.itemId ?? null, subject: built.mail.subject };
  if (!built.to) {
    // staff mail needs a support email in Settings
    const [r] = await db()
      .insert(emailLog)
      .values({ ...base, toEmail: '', status: 'skipped', error: 'No support email is set in Settings.' })
      .returning({ id: emailLog.id });
    return r.id;
  }
  try {
    await sendMail({ to: built.to, ...built.mail });
    const [r] = await db()
      .insert(emailLog)
      .values({ ...base, toEmail: built.to, status: 'sent' })
      .returning({ id: emailLog.id });
    return r.id;
  } catch (error) {
    console.error('email failed', { kind, orderId: refs.orderId, error });
    const [r] = await db()
      .insert(emailLog)
      .values({ ...base, toEmail: built.to, status: 'failed', error: (error instanceof Error ? error.message : String(error)).slice(0, 500) })
      .returning({ id: emailLog.id });
    return r.id;
  }
}

/** The safe entry point: skips kinds that are switched off and swallows every error. */
async function notify(kind: NoticeKind, refs: Refs) {
  if (!isStaff(kind) && !CUSTOMER_KINDS.includes(kind)) return;
  try {
    await deliver(kind, refs);
  } catch (error) {
    console.error('could not send notification', { kind, refs, error });
  }
}

/* ---------- the events ---------- */

export async function notifyPaid(orderId: string) {
  await notify('order_paid', { orderId });
  await notify('staff_new_order', { orderId });
}

export const notifyProofReady = (orderId: string, itemId: string) => notify('proof_ready', { orderId, itemId });

export async function notifyStage(orderId: string, itemId: string, to: string) {
  if (to === 'production') await notify('job_production', { orderId, itemId });
  if (to === 'completed') await notify('job_completed', { orderId, itemId });
}

export async function notifyFlag(orderId: string, itemId: string, flag: string) {
  if (flag === 'on_hold') await notify('job_on_hold', { orderId, itemId });
  if (flag === 'cancelled') await notify('job_cancelled', { orderId, itemId });
}

export const notifyDecision = (orderId: string, itemId: string, decision: 'approved' | 'changes_requested') =>
  notify(decision === 'approved' ? 'staff_approved' : 'staff_changes', { orderId, itemId });

export const notifyMismatch = (orderId: string) => notify('staff_mismatch', { orderId });

/* ---------- the log (D94) ---------- */

/** Emails sent about one job, or about its order. */
export async function emailsForJob(itemId: string) {
  const [item] = await db().select({ orderId: orderItem.orderId }).from(orderItem).where(eq(orderItem.id, itemId));
  if (!item) throw notFound('That job was not found.');
  const rows = await db().select().from(emailLog).where(eq(emailLog.orderId, item.orderId)).orderBy(desc(emailLog.createdAt));
  // order-level mail (confirmation, new order) belongs to every job of the order; job mail only to its job
  return rows
    .filter((r) => r.itemId === null || r.itemId === itemId)
    .map((r) => ({ id: r.id, kind: r.kind, to: r.toEmail, subject: r.subject, status: r.status, error: r.error, at: r.createdAt.toISOString() }));
}

/** Tries a failed or skipped email again, building it from today's data. The old row stays as history. */
export async function resendEmail(logId: string) {
  const [row] = await db().select().from(emailLog).where(eq(emailLog.id, logId));
  if (!row || !row.orderId) throw notFound('That email was not found.');
  if (row.status === 'sent') throw conflict('That email was already sent.', 'already_sent');
  const id = await deliver(row.kind as NoticeKind, { orderId: row.orderId, itemId: row.itemId ?? undefined });
  const [made] = await db().select().from(emailLog).where(eq(emailLog.id, id));
  return { id, status: made.status };
}
