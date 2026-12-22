import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id } from './enums';
import { order, orderItem } from './orders';

/**
 * Every notification email we try to send (D94), so a failure is visible and can be resent.
 * Account emails (verify, reset, invite) are not here; they have their own link and expiry.
 */
export const emailLog = pgTable(
  'email_log',
  {
    id: id(),
    // order_paid, proof_ready, job_production, job_completed, job_on_hold, job_cancelled, staff_new_order, staff_approved, staff_changes
    kind: text().notNull(),
    toEmail: text().notNull(),
    subject: text().notNull(),
    // sent, failed or skipped (no recipient to send to)
    status: text().notNull(),
    error: text(),
    // a deleted order or job takes its log with it
    orderId: uuid().references(() => order.id, { onDelete: 'cascade' }),
    itemId: uuid().references(() => orderItem.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [index('email_log_item_idx').on(t.itemId), index('email_log_order_idx').on(t.orderId)],
).enableRLS();
