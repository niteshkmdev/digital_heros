import 'server-only';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { provisionalJobNumber } from '@/lib/checkout';
import { buildSnapshot, priceQuote, selectionFromSnapshot, SelectionSchema, type OrderSnapshot, type Selection } from '@/lib/pricing';
import { ApiError, badRequest, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { loadForPricing, toPricing } from './catalogue';

const { order, orderItem, design, file, payment } = tables;
type Actor = { id: string; email: string };
type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];
type OrderRow = typeof order.$inferSelect;
type ItemRow = typeof orderItem.$inferSelect;

export const MAX_CART_ITEMS = 20;

export const AddItemSchema = z.object({ designId: z.uuid(), qty: z.number().int().min(1).max(10_000_000).optional() });
export const QtySchema = z.object({ qty: z.number().int().min(1).max(10_000_000) });

/* ---------- the open quote order ---------- */

export async function findCart(userId: string): Promise<OrderRow | null> {
  const [row] = await db()
    .select()
    .from(order)
    .where(and(eq(order.customerId, userId), eq(order.status, 'quote')));
  return row ?? null;
}

async function ensureCart(actor: Actor): Promise<OrderRow> {
  const existing = await findCart(actor.id);
  if (existing) return existing;
  try {
    const [row] = await db()
      .insert(order)
      .values({ customerId: actor.id, email: actor.email, subtotalPaise: 0, taxPaise: 0, totalPaise: 0, delivery: {} })
      .returning();
    return row;
  } catch {
    // two adds at once: the unique index let one win, so read the winner's cart
    const again = await findCart(actor.id);
    if (!again) throw new Error('Could not open a cart.');
    return again;
  }
}

/** Sums the items into the order, and cancels any payment already started: the amount changed. */
async function recalc(tx: Tx, orderId: string) {
  const [sum] = await tx
    .select({
      subtotal: sql<number>`coalesce(sum(${orderItem.subtotalPaise}), 0)::bigint`,
      tax: sql<number>`coalesce(sum(${orderItem.taxPaise}), 0)::bigint`,
      total: sql<number>`coalesce(sum(${orderItem.totalPaise}), 0)::bigint`,
    })
    .from(orderItem)
    .where(eq(orderItem.orderId, orderId));
  await tx
    .update(order)
    .set({ subtotalPaise: Number(sum.subtotal), taxPaise: Number(sum.tax), totalPaise: Number(sum.total) })
    .where(eq(order.id, orderId));
}

/** A payment started for an older cart can no longer be completed (D63). */
async function voidOpenPayments(tx: Tx, orderId: string) {
  await tx
    .update(payment)
    .set({ status: 'failed' })
    .where(and(eq(payment.orderId, orderId), eq(payment.status, 'created')));
}

/* ---------- pricing an item ---------- */

type Priced = { snapshot: OrderSnapshot; unitPaise: number; subtotalPaise: number; taxPaise: number; totalPaise: number; qty: number };

/** Prices a selection from fresh data; null with a reason when it can no longer be sold. */
async function priceFresh(productId: string, selection: Selection): Promise<{ priced: Priced } | { problem: string }> {
  let loaded;
  try {
    loaded = await loadForPricing({ id: productId });
  } catch {
    return { problem: 'This product is no longer available.' };
  }
  const pricing = toPricing(loaded);
  const quote = priceQuote(pricing, selection);
  if (!quote.ok) return { problem: Object.values(quote.errors).flat()[0] ?? 'These choices can no longer be priced.' };
  return {
    priced: {
      snapshot: buildSnapshot(pricing, quote),
      unitPaise: quote.unitPaise,
      subtotalPaise: quote.subtotalPaise,
      taxPaise: quote.taxPaise,
      totalPaise: quote.totalPaise,
      qty: quote.qty,
    },
  };
}

/* ---------- add, change, remove ---------- */

export async function addItem(actor: Actor, input: z.infer<typeof AddItemSchema>) {
  // another customer's design looks the same as one that does not exist
  const [d] = await db()
    .select()
    .from(design)
    .where(and(eq(design.id, input.designId), eq(design.userId, actor.id)));
  if (!d) throw notFound('That design was not found.');
  const loaded = await loadForPricing({ id: d.productId });
  const print = loaded.doc.print;
  if (d.artworkFileId ? !print.routeUpload : !print.routeDesigner) throw badRequest('This product cannot be ordered that way.');

  const stored = SelectionSchema.parse(d.selection);
  const selection: Selection = { ...stored, qty: input.qty ?? stored.qty };
  const fresh = await priceFresh(d.productId, selection);
  if ('problem' in fresh) throw invalid({ design: [fresh.problem] }, 'This design can no longer be ordered as saved. Open it and check the size and options.');

  // the list of rows lives in the product's file option (section 08)
  const fileOption = loaded.doc.options.find((o) => o.type === 'file');
  const chosen = fileOption ? (stored.options?.[fileOption.key] ?? null) : null;
  let csvFileId: string | null = null;
  if (typeof chosen === 'string' && z.uuid().safeParse(chosen).success) {
    const [f] = await db().select().from(file).where(eq(file.id, chosen));
    if (f && f.ownerId === actor.id && f.status === 'ready' && f.purpose === 'csv' && print.routeCsv) csvFileId = f.id;
  }

  const cart = await ensureCart(actor);
  await db().transaction(async (tx) => {
    const items = await tx.select({ position: orderItem.position }).from(orderItem).where(eq(orderItem.orderId, cart.id));
    if (items.length >= MAX_CART_ITEMS) throw badRequest(`A cart holds up to ${MAX_CART_ITEMS} items. Check out first, then order the rest.`, 'cart_full');
    const position = Math.max(0, ...items.map((i) => i.position)) + 1;
    const p = fresh.priced;
    await tx.insert(orderItem).values({
      orderId: cart.id,
      position,
      jobNumber: provisionalJobNumber(cart.number, position),
      productId: d.productId,
      productVersion: loaded.version,
      config: p.snapshot,
      designId: d.id,
      artworkFileId: d.artworkFileId,
      csvFileId,
      qty: p.qty,
      unitPaise: p.unitPaise,
      subtotalPaise: p.subtotalPaise,
      taxPaise: p.taxPaise,
      totalPaise: p.totalPaise,
    });
    await recalc(tx, cart.id);
    await voidOpenPayments(tx, cart.id);
  });
  // read after the transaction has committed
  return getCart(actor);
}

async function ownItem(actor: Actor, itemId: string): Promise<{ cart: OrderRow; item: ItemRow }> {
  const cart = await findCart(actor.id);
  if (!cart) throw notFound('That item was not found.');
  const [item] = await db()
    .select()
    .from(orderItem)
    .where(and(eq(orderItem.id, itemId), eq(orderItem.orderId, cart.id)));
  if (!item) throw notFound('That item was not found.');
  return { cart, item };
}

export async function setQuantity(actor: Actor, itemId: string, qty: number) {
  const { cart, item } = await ownItem(actor, itemId);
  const selection = { ...selectionFromSnapshot(item.config as OrderSnapshot), qty };
  const fresh = await priceFresh(item.productId, selection);
  if ('problem' in fresh) throw new ApiError(422, 'validation_failed', fresh.problem, { qty: [fresh.problem] });
  const p = fresh.priced;
  await db().transaction(async (tx) => {
    await tx
      .update(orderItem)
      .set({ config: p.snapshot, qty: p.qty, unitPaise: p.unitPaise, subtotalPaise: p.subtotalPaise, taxPaise: p.taxPaise, totalPaise: p.totalPaise })
      .where(eq(orderItem.id, item.id));
    await recalc(tx, cart.id);
    await voidOpenPayments(tx, cart.id);
  });
  return getCart(actor);
}

export async function removeItem(actor: Actor, itemId: string) {
  const { cart, item } = await ownItem(actor, itemId);
  await db().transaction(async (tx) => {
    await tx.delete(orderItem).where(eq(orderItem.id, item.id));
    await recalc(tx, cart.id);
    await voidOpenPayments(tx, cart.id);
  });
  return getCart(actor);
}

/* ---------- reading the cart (always re-priced, D60) ---------- */

export type CartItem = {
  id: string;
  position: number;
  designId: string | null;
  designName: string | null;
  product: { slug: string; name: string };
  size: string;
  qty: number;
  options: { label: string; answer: string }[];
  unitPaise: number;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  taxLabel: string;
  suppliedArtwork: boolean;
  hasList: boolean;
  /** the price this customer last saw, when it moved since */
  priceChangedFromPaise: number | null;
  /** why this item cannot be bought now; checkout is blocked until it is removed or fixed */
  problem: string | null;
};
export type CartView = {
  id: string | null;
  number: string | null;
  items: CartItem[];
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  canCheckout: boolean;
};

const EMPTY: CartView = { id: null, number: null, items: [], subtotalPaise: 0, taxPaise: 0, totalPaise: 0, canCheckout: false };

export async function getCart(actor: Actor): Promise<CartView> {
  const cart = await findCart(actor.id);
  if (!cart) return EMPTY;
  const rows = await db()
    .select({ item: orderItem, designName: design.name })
    .from(orderItem)
    .leftJoin(design, eq(orderItem.designId, design.id))
    .where(eq(orderItem.orderId, cart.id))
    .orderBy(asc(orderItem.position));

  const items: CartItem[] = [];
  let changed = false;
  for (const { item, designName } of rows) {
    const old = item.config as OrderSnapshot;
    const fresh = await priceFresh(item.productId, selectionFromSnapshot(old));
    let snapshot = old;
    let money = { unitPaise: item.unitPaise, subtotalPaise: item.subtotalPaise, taxPaise: item.taxPaise, totalPaise: item.totalPaise };
    let priceChangedFromPaise: number | null = null;
    let problem: string | null = null;
    if ('problem' in fresh) problem = fresh.problem;
    else {
      const p = fresh.priced;
      if (p.totalPaise !== item.totalPaise) {
        priceChangedFromPaise = item.totalPaise;
        changed = true;
        await db()
          .update(orderItem)
          .set({ config: p.snapshot, unitPaise: p.unitPaise, subtotalPaise: p.subtotalPaise, taxPaise: p.taxPaise, totalPaise: p.totalPaise })
          .where(eq(orderItem.id, item.id));
      }
      snapshot = p.snapshot;
      money = { unitPaise: p.unitPaise, subtotalPaise: p.subtotalPaise, taxPaise: p.taxPaise, totalPaise: p.totalPaise };
    }
    items.push({
      id: item.id,
      position: item.position,
      designId: item.designId,
      designName,
      product: { slug: snapshot.product.slug, name: snapshot.product.name },
      size: `${snapshot.size.widthMm} × ${snapshot.size.heightMm} mm`,
      qty: item.qty,
      options: snapshot.options.map((o) => ({ label: o.label, answer: o.answer })),
      ...money,
      taxLabel: snapshot.taxLabel,
      suppliedArtwork: Boolean(item.artworkFileId),
      hasList: Boolean(item.csvFileId),
      priceChangedFromPaise,
      problem,
    });
  }
  if (changed) {
    await db().transaction(async (tx) => {
      await recalc(tx, cart.id);
      await voidOpenPayments(tx, cart.id);
    });
  }
  const subtotalPaise = items.reduce((s, i) => s + i.subtotalPaise, 0);
  const taxPaise = items.reduce((s, i) => s + i.taxPaise, 0);
  return {
    id: cart.id,
    number: cart.number,
    items,
    subtotalPaise,
    taxPaise,
    totalPaise: subtotalPaise + taxPaise,
    canCheckout: items.length > 0 && items.every((i) => !i.problem),
  };
}
