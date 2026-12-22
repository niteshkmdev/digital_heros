import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { product } from './catalogue';
import { design } from './designs';
import { createdAt, id, jobFlag, jobStage, orderStatus, paymentStatus, updatedAt } from './enums';
import { file } from './files';
import { proof } from './proofs';

// Readable numbers from sequences, so two checkouts can never get the same one.
export const orderNumberSeq = pgSequence('order_number_seq', { startWith: 2001 });
export const invoiceNumberSeq = pgSequence('invoice_number_seq', { startWith: 301 });

/** One checkout. Unpaid orders are quotes (D4); paying turns every item into a job in "order". */
export const order = pgTable(
  'order',
  {
    id: id(),
    number: text()
      .notNull()
      .unique()
      .default(sql`'PH-' || nextval('order_number_seq')`),
    customerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    status: orderStatus().notNull().default('quote'),
    currency: text().notNull().default('INR'),
    subtotalPaise: bigint({ mode: 'number' }).notNull(),
    taxPaise: bigint({ mode: 'number' }).notNull(),
    totalPaise: bigint({ mode: 'number' }).notNull(),
    email: text().notNull(),
    // name, phone, address, city, PIN code as entered at checkout
    delivery: jsonb().notNull(),
    gstin: text(),
    paidAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('order_customer_idx').on(t.customerId, t.createdAt),
    index('order_status_idx').on(t.status),
    // one open cart (a quote order) per customer (D59)
    uniqueIndex('order_one_cart')
      .on(t.customerId)
      .where(sql`${t.status} = 'quote'`),
    check('order_money', sql`${t.subtotalPaise} >= 0 and ${t.taxPaise} >= 0 and ${t.totalPaise} = ${t.subtotalPaise} + ${t.taxPaise}`),
  ],
).enableRLS();

/**
 * One line of an order, and one job in production (D21). `config` is a snapshot of the
 * product version, every choice with its label and price effect, and each price step,
 * so later price changes never alter an old order or invoice.
 */
export const orderItem = pgTable(
  'order_item',
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => order.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    // PH-2041 for a single item, PH-2040-1, PH-2040-2 for several
    jobNumber: text().notNull().unique(),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'restrict' }),
    productVersion: integer().notNull(),
    config: jsonb().notNull(),
    designId: uuid().references(() => design.id, { onDelete: 'set null' }),
    // the artwork exactly as it was when paid (copied from the design), so later edits or deletion never change what is proofed and printed
    artworkScene: jsonb(),
    artworkFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    csvFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    qty: integer().notNull(),
    unitPaise: integer().notNull(),
    subtotalPaise: bigint({ mode: 'number' }).notNull(),
    taxPaise: bigint({ mode: 'number' }).notNull(),
    totalPaise: bigint({ mode: 'number' }).notNull(),
    stage: jobStage().notNull().default('quote'),
    flag: jobFlag().notNull().default('none'),
    // the approval gate (PRD section 8): production files unlock only with an approved proof
    approvedProofId: uuid().references((): AnyPgColumn => proof.id, { onDelete: 'set null' }),
    deliveryNote: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('order_item_position').on(t.orderId, t.position),
    index('order_item_stage_idx').on(t.stage, t.flag),
    index('order_item_product_idx').on(t.productId),
    check('order_item_qty', sql`${t.qty} >= 1`),
    check(
      'order_item_money',
      sql`${t.unitPaise} >= 0 and ${t.subtotalPaise} >= 0 and ${t.taxPaise} >= 0 and ${t.totalPaise} = ${t.subtotalPaise} + ${t.taxPaise}`,
    ),
    // production and completion need an approved proof
    check('order_item_gate', sql`${t.stage} not in ('production', 'completed') or ${t.approvedProofId} is not null`),
  ],
).enableRLS();

/** History of a job: stage moves, holds, cancellations. Forced moves carry who and why (D23). */
export const jobEvent = pgTable(
  'job_event',
  {
    id: id(),
    itemId: uuid()
      .notNull()
      .references(() => orderItem.id, { onDelete: 'cascade' }),
    fromStage: jobStage(),
    toStage: jobStage(),
    flag: jobFlag(),
    forced: boolean().notNull().default(false),
    reason: text(),
    actorId: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('job_event_item_idx').on(t.itemId, t.createdAt),
    check('job_event_reason', sql`not ${t.forced} or length(trim(coalesce(${t.reason}, ''))) > 0`),
  ],
).enableRLS();

/** Razorpay orders and payments. Unique provider ids make webhook handling idempotent (section 09). */
export const payment = pgTable(
  'payment',
  {
    id: id(),
    orderId: uuid()
      .notNull()
      .references(() => order.id, { onDelete: 'restrict' }),
    provider: text().notNull().default('razorpay'),
    providerOrderId: text().notNull().unique(),
    providerPaymentId: text().unique(),
    status: paymentStatus().notNull().default('created'),
    amountPaise: bigint({ mode: 'number' }).notNull(),
    currency: text().notNull().default('INR'),
    signatureVerified: boolean().notNull().default(false),
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('payment_order_idx').on(t.orderId)],
).enableRLS();

/** Each webhook delivery, stored once by its event id so retries are ignored. */
export const paymentEvent = pgTable('payment_event', {
  eventId: text().primaryKey(),
  provider: text().notNull().default('razorpay'),
  type: text().notNull(),
  payload: jsonb().notNull(),
  receivedAt: createdAt(),
}).enableRLS();

/** One invoice per paid order; figures copied so the PDF and accounting export never drift (Xero-ready). */
export const invoice = pgTable('invoice', {
  id: id(),
  orderId: uuid()
    .notNull()
    .unique()
    .references(() => order.id, { onDelete: 'restrict' }),
  number: text()
    .notNull()
    .unique()
    .default(sql`'INV-' || lpad(nextval('invoice_number_seq')::text, 4, '0')`),
  subtotalPaise: bigint({ mode: 'number' }).notNull(),
  taxPaise: bigint({ mode: 'number' }).notNull(),
  totalPaise: bigint({ mode: 'number' }).notNull(),
  fileId: uuid().references(() => file.id, { onDelete: 'set null' }),
  issuedAt: createdAt(),
}).enableRLS();
