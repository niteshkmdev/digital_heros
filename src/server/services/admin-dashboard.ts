import 'server-only';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { OrderSnapshot } from '@/lib/pricing';
import { db, tables } from '@/server/db';

const { order, orderItem, user, outputRun, payment } = tables;

/** "What needs a person today" (D81): counts per stage, jobs waiting on staff, approved jobs without files yet, the latest jobs. */
export async function getDashboard() {
  const paid = ne(order.status, 'quote');
  const counts = await db()
    .select({ stage: orderItem.stage, flag: orderItem.flag, n: sql<number>`count(*)::int` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(paid)
    .groupBy(orderItem.stage, orderItem.flag);
  const byStage: Record<string, number> = {};
  let onHold = 0;
  for (const c of counts) {
    if (c.flag === 'none') byStage[c.stage] = (byStage[c.stage] ?? 0) + c.n;
    if (c.flag === 'on_hold') onHold += c.n;
  }

  const line = (r: { item: typeof orderItem.$inferSelect; orderNumber: string; name: string }) => ({
    id: r.item.id,
    jobNumber: r.item.jobNumber,
    orderNumber: r.orderNumber,
    customer: r.name,
    product: (r.item.config as OrderSnapshot).product.name,
    qty: r.item.qty,
    stage: r.item.stage,
    flag: r.item.flag,
    createdAt: r.item.createdAt.toISOString(),
  });
  const base = () =>
    db()
      .select({ item: orderItem, orderNumber: order.number, name: user.name })
      .from(orderItem)
      .innerJoin(order, eq(orderItem.orderId, order.id))
      .innerJoin(user, eq(order.customerId, user.id));

  // work only staff can do: a paid job still in Order, or in Artwork (supplied artwork or changes asked for)
  const waiting = await base()
    .where(and(paid, eq(orderItem.flag, 'none'), sql`${orderItem.stage} in ('order', 'artwork')`))
    .orderBy(orderItem.createdAt)
    .limit(10);

  // approved and in production, but no print run has been started for it yet
  const ready = await base()
    .where(
      and(
        paid,
        eq(orderItem.flag, 'none'),
        eq(orderItem.stage, 'production'),
        sql`not exists (select 1 from ${outputRun} where ${outputRun.itemId} = ${orderItem.id})`,
      ),
    )
    .orderBy(orderItem.createdAt)
    .limit(10);

  // money arrived that does not match its order (section 15): a person has to sort it out
  const mismatches = await db()
    .select({ pay: payment, orderNumber: order.number, name: user.name })
    .from(payment)
    .innerJoin(order, eq(payment.orderId, order.id))
    .innerJoin(user, eq(order.customerId, user.id))
    .where(and(sql`${payment.raw}->>'mismatch' = 'true'`, ne(payment.status, 'captured')))
    .orderBy(desc(payment.createdAt))
    .limit(10);

  const latest = await base().where(paid).orderBy(desc(orderItem.createdAt)).limit(8);
  return {
    byStage,
    onHold,
    waiting: waiting.map(line),
    ready: ready.map(line),
    latest: latest.map(line),
    mismatches: mismatches.map((m) => ({
      id: m.pay.id,
      orderNumber: m.orderNumber,
      customer: m.name,
      reference: m.pay.providerOrderId,
      expectedPaise: m.pay.amountPaise,
      receivedPaise: (m.pay.raw as { amountPaise?: number }).amountPaise ?? null,
    })),
  };
}
