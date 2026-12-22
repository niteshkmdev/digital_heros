import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { daysBetween, MAX_RANGE_DAYS, monthsBetween, presetRange, xeroCsv, type Range } from '@/lib/reports';
import type { OrderSnapshot } from '@/lib/pricing';
import { invalid } from '@/server/api/errors';
import { db, tables } from '@/server/db';

const { order, orderItem, user, product, invoice, jobEvent } = tables;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31.');
export const ReportQuery = z.object({ from: day.optional(), to: day.optional() });

/** Defaults to the last six months; refuses a backwards or enormous range with a sentence. */
export function resolveRange(q: z.infer<typeof ReportQuery>): Range {
  const range = q.from && q.to ? { from: q.from, to: q.to } : presetRange('six-months');
  if (Number.isNaN(Date.parse(range.from)) || Number.isNaN(Date.parse(range.to))) throw invalid({ from: ['Use a real date.'] });
  if (range.to < range.from) throw invalid({ to: ['The end date is before the start date.'] });
  if (daysBetween(range) > MAX_RANGE_DAYS) throw invalid({ to: ['Pick a range of about two years or less.'] });
  return range;
}

/**
 * Revenue counts the jobs of paid orders that were not cancelled, by the day the order was paid in India (D87).
 * Amounts include tax, as on the invoice; `taxPaise` is shown beside them.
 */
const counted = (r: Range) =>
  and(
    eq(order.status, 'paid'),
    sql`${orderItem.flag} <> 'cancelled'`,
    sql`${order.paidAt} >= (${r.from}::date)::timestamp at time zone 'Asia/Kolkata'`,
    sql`${order.paidAt} < ((${r.to}::date + 1)::timestamp at time zone 'Asia/Kolkata')`,
  );

export async function getReport(r: Range) {
  const [totals] = await db()
    .select({
      jobs: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${orderItem.totalPaise}), 0)::bigint`,
      tax: sql<number>`coalesce(sum(${orderItem.taxPaise}), 0)::bigint`,
    })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(counted(r));

  const monthly = await db()
    .select({
      month: sql<string>`to_char(${order.paidAt} at time zone 'Asia/Kolkata', 'YYYY-MM')`,
      jobs: sql<number>`count(*)::int`,
      revenue: sql<number>`sum(${orderItem.totalPaise})::bigint`,
    })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(counted(r))
    .groupBy(sql`1`);
  const byMonth = new Map(monthly.map((m) => [m.month, m]));

  const products = await db()
    .select({ name: product.name, jobs: sql<number>`count(*)::int`, revenue: sql<number>`sum(${orderItem.totalPaise})::bigint` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .innerJoin(product, eq(orderItem.productId, product.id))
    .where(counted(r))
    .groupBy(product.name)
    .orderBy(sql`sum(${orderItem.totalPaise}) desc`);

  // days from payment to completion, for jobs paid in the range that have been completed
  const [speed] = await db()
    .select({ days: sql<number | null>`avg(extract(epoch from (done.at - ${order.paidAt})) / 86400)::float` })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .innerJoin(
      sql`(select item_id, min(created_at) as at from ${jobEvent} where to_stage = 'completed' group by item_id) as done`,
      sql`done.item_id = ${orderItem.id}`,
    )
    .where(counted(r));

  const revenue = Number(totals.revenue);
  return {
    range: r,
    jobs: totals.jobs,
    revenuePaise: revenue,
    taxPaise: Number(totals.tax),
    averagePaise: totals.jobs ? Math.round(revenue / totals.jobs) : 0,
    averageDaysToComplete: speed?.days == null ? null : Math.round(speed.days * 10) / 10,
    byMonth: monthsBetween(r).map((m) => ({ month: m, jobs: byMonth.get(m)?.jobs ?? 0, revenuePaise: Number(byMonth.get(m)?.revenue ?? 0) })),
    byProduct: products.map((p) => ({ name: p.name, jobs: p.jobs, revenuePaise: Number(p.revenue) })),
  };
}

/** Invoices issued in the range as a Xero import file, one row per job (D87). */
export async function getXeroCsv(r: Range) {
  const rows = await db()
    .select({
      item: orderItem,
      number: invoice.number,
      name: user.name,
      email: user.email,
      issuedAt: sql<string>`to_char(${invoice.issuedAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`,
    })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .innerJoin(invoice, eq(invoice.orderId, order.id))
    .innerJoin(user, eq(order.customerId, user.id))
    .where(
      and(
        sql`${invoice.issuedAt} >= (${r.from}::date)::timestamp at time zone 'Asia/Kolkata'`,
        sql`${invoice.issuedAt} < ((${r.to}::date + 1)::timestamp at time zone 'Asia/Kolkata')`,
        sql`${orderItem.flag} <> 'cancelled'`,
      ),
    )
    .orderBy(invoice.issuedAt, orderItem.position);
  return xeroCsv(
    rows.map((x) => {
      const s = x.item.config as OrderSnapshot;
      return {
        contact: x.name,
        email: x.email,
        invoiceNumber: x.number,
        date: x.issuedAt,
        description: `${x.item.jobNumber} ${s.product.name}, ${x.item.qty} units`,
        subtotalPaise: x.item.subtotalPaise,
        taxLabel: s.taxLabel,
        taxRateBp: s.taxRateBp,
      };
    }),
  );
}
