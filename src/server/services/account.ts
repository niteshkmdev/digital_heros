import 'server-only';
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { DeliverySchema, GstinSchema, type Delivery } from '@/lib/checkout';
import { type OrdersView } from '@/lib/account';
import type { OrderSnapshot } from '@/lib/pricing';
import { SelectionSchema } from '@/lib/pricing';
import { db, tables } from '@/server/db';
import { priceFresh } from './cart';

const { user, customerProfile, order, orderItem, proof, invoice, design, product } = tables;
type Actor = { id: string };

/* ---------- profile (D76) ---------- */

const phoneField = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.union([z.literal(''), z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit mobile number.')]));

export const ProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'The name is too long.'),
  phone: phoneField.default(''),
  /** null clears the saved address */
  delivery: DeliverySchema.nullable().default(null),
  gstin: z
    .union([GstinSchema, z.literal('')])
    .optional()
    .transform((v) => v || null),
});
export type ProfileInput = z.infer<typeof ProfileSchema>;

export async function getProfile(actor: Actor) {
  const [u] = await db().select().from(user).where(eq(user.id, actor.id));
  const [p] = await db().select().from(customerProfile).where(eq(customerProfile.userId, actor.id));
  return {
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    phone: u.phone ?? '',
    memberSince: u.createdAt.toISOString(),
    delivery: (p?.delivery as Delivery | null) ?? null,
    gstin: p?.gstin ?? null,
  };
}

export async function saveProfile(actor: Actor, input: ProfileInput) {
  await db().transaction(async (tx) => {
    await tx
      .update(user)
      .set({ name: input.name, phone: input.phone || null })
      .where(eq(user.id, actor.id));
    await tx
      .insert(customerProfile)
      .values({ userId: actor.id, delivery: input.delivery, gstin: input.gstin })
      .onConflictDoUpdate({ target: customerProfile.userId, set: { delivery: input.delivery, gstin: input.gstin } });
  });
  return getProfile(actor);
}

/** Checkout can offer to remember what was typed; only when nothing is saved yet, so it never overwrites. */
export async function saveDefaultsIfEmpty(actor: Actor, delivery: Delivery, gstin: string | null) {
  const [p] = await db().select().from(customerProfile).where(eq(customerProfile.userId, actor.id));
  if (p?.delivery) return;
  await db()
    .insert(customerProfile)
    .values({ userId: actor.id, delivery, gstin })
    .onConflictDoUpdate({ target: customerProfile.userId, set: { delivery, gstin } });
}

/* ---------- jobs list (D78) ---------- */

export const OrdersQuery = z.object({
  view: z.enum(['all', 'open', 'completed']).default('all'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export const PAGE_SIZE = 20;

type Row = { item: typeof orderItem.$inferSelect; o: typeof order.$inferSelect };

const jobLine = ({ item, o }: Row) => {
  const s = item.config as OrderSnapshot;
  return {
    jobNumber: item.jobNumber,
    orderNumber: o.number,
    product: s.product.name,
    size: `${s.size.widthMm} × ${s.size.heightMm} mm`,
    qty: item.qty,
    totalPaise: item.totalPaise,
    stage: item.stage,
    flag: item.flag,
    placedAt: (o.paidAt ?? o.createdAt).toISOString(),
  };
};
export type JobLine = ReturnType<typeof jobLine>;

/** One row per job (the unit with a stage, D21). Carts are not orders yet and never show. */
export async function listJobs(actor: Actor, q: z.infer<typeof OrdersQuery>) {
  const mine = and(eq(order.customerId, actor.id), ne(order.status, 'quote'));
  const filter =
    q.view === 'open'
      ? and(mine, eq(orderItem.flag, 'none'), ne(orderItem.stage, 'completed'))
      : q.view === 'completed'
        ? and(mine, eq(orderItem.stage, 'completed'))
        : mine;
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(filter);
  const rows = await db()
    .select({ item: orderItem, o: order })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(filter)
    .orderBy(desc(order.paidAt), desc(order.createdAt), desc(orderItem.position))
    .limit(PAGE_SIZE)
    .offset((q.page - 1) * PAGE_SIZE);
  return { jobs: rows.map(jobLine), total: n, page: q.page, pageSize: PAGE_SIZE, view: q.view as OrdersView };
}

/* ---------- invoices ---------- */

export async function listInvoices(actor: Actor) {
  const rows = await db()
    .select({ inv: invoice, number: order.number })
    .from(invoice)
    .innerJoin(order, eq(invoice.orderId, order.id))
    .where(eq(order.customerId, actor.id))
    .orderBy(desc(invoice.issuedAt));
  return {
    invoices: rows.map((r) => ({
      number: r.inv.number,
      orderNumber: r.number,
      issuedAt: r.inv.issuedAt.toISOString(),
      subtotalPaise: r.inv.subtotalPaise,
      taxPaise: r.inv.taxPaise,
      totalPaise: r.inv.totalPaise,
    })),
  };
}

/* ---------- overview (D79) ---------- */

export async function getOverview(actor: Actor) {
  const profile = await getProfile(actor);
  const mine = and(eq(order.customerId, actor.id), ne(order.status, 'quote'));

  const recent = await db()
    .select({ item: orderItem, o: order })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(mine)
    .orderBy(desc(order.paidAt), desc(order.createdAt), desc(orderItem.position))
    .limit(3);

  // jobs waiting for the customer's decision, and the version they are looking at
  const waiting = await db()
    .select({ item: orderItem, o: order })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(and(mine, eq(orderItem.stage, 'proof'), eq(orderItem.flag, 'none')))
    .orderBy(desc(order.paidAt));
  const ids = waiting.map((w) => w.item.id);
  const proofs = ids.length ? await db().select().from(proof).where(inArray(proof.itemId, ids)).orderBy(desc(proof.version)) : [];
  const activeProofs = waiting.flatMap((w) => {
    const latest = proofs.find((p) => p.itemId === w.item.id);
    return latest && latest.status === 'pending'
      ? [{ ...jobLine(w), version: latest.version, versions: proofs.filter((p) => p.itemId === w.item.id).length, sentAt: latest.sentAt.toISOString() }]
      : [];
  });

  const [open] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(and(mine, eq(orderItem.flag, 'none'), ne(orderItem.stage, 'completed')));

  return {
    profile: {
      name: profile.name,
      emailVerified: profile.emailVerified,
      memberSince: profile.memberSince,
      hasAddress: Boolean(profile.delivery),
      hasGstin: Boolean(profile.gstin),
    },
    activeProofs,
    recent: recent.map(jobLine),
    openJobs: open.n,
  };
}

/* ---------- saved designs (D80; the "score" of PRD section 10 read as the configuration, D7) ---------- */

export const SAVED_DESIGNS_SHOWN = 50;

/** Each saved design with its choices in words and what the same choices cost today. */
export async function listSavedDesigns(actor: Actor) {
  const rows = await db()
    .select({ d: design, slug: product.slug, name: product.name })
    .from(design)
    .innerJoin(product, eq(design.productId, product.id))
    .where(eq(design.userId, actor.id))
    .orderBy(desc(design.updatedAt))
    .limit(SAVED_DESIGNS_SHOWN);
  const designs = await Promise.all(
    rows.map(async (r) => {
      const parsed = SelectionSchema.safeParse(r.d.selection);
      const fresh = parsed.success ? await priceFresh(r.d.productId, parsed.data) : { problem: 'These choices can no longer be priced.' };
      const base = {
        id: r.d.id,
        name: r.d.name,
        product: { slug: r.slug, name: r.name },
        suppliedArtwork: Boolean(r.d.artworkFileId),
        updatedAt: r.d.updatedAt.toISOString(),
      };
      if ('problem' in fresh) return { ...base, problem: fresh.problem, size: null, qty: null, options: [], totalPaise: null };
      const s = fresh.priced.snapshot;
      return {
        ...base,
        problem: null,
        size: `${s.size.widthMm} × ${s.size.heightMm} mm`,
        qty: fresh.priced.qty,
        options: s.options.map((o) => ({ label: o.label, answer: o.answer })),
        totalPaise: fresh.priced.totalPaise,
      };
    }),
  );
  return { designs };
}

/* ---------- a staff member's own profile (D90): name and contact number only ---------- */

export const StaffProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'The name is too long.'),
  phone: phoneField.default(''),
});

export async function getStaffProfile(actor: Actor) {
  const [u] = await db().select().from(user).where(eq(user.id, actor.id));
  return { name: u.name, email: u.email, role: u.role, phone: u.phone ?? '' };
}

export async function saveStaffProfile(actor: Actor, input: z.infer<typeof StaffProfileSchema>) {
  await db()
    .update(user)
    .set({ name: input.name, phone: input.phone || null })
    .where(eq(user.id, actor.id));
  return getStaffProfile(actor);
}
