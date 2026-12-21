import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, id, proofDecisionKind, proofStatus } from './enums';
import { file } from './files';
import { orderItem } from './orders';

/** Proof versions v1, v2, ... per job (PRD section 8). A new version supersedes the one before. */
export const proof = pgTable(
  'proof',
  {
    id: id(),
    itemId: uuid()
      .notNull()
      .references(() => orderItem.id, { onDelete: 'cascade' }),
    version: integer().notNull(),
    fileId: uuid()
      .notNull()
      .references(() => file.id, { onDelete: 'restrict' }),
    // "automatic" for online designs (D22), "staff" for uploaded ones
    source: text().notNull().default('staff'),
    note: text(),
    status: proofStatus().notNull().default('pending'),
    sentById: text().references(() => user.id, { onDelete: 'set null' }),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('proof_version').on(t.itemId, t.version),
    check('proof_version_positive', sql`${t.version} >= 1`),
    check('proof_source', sql`${t.source} in ('automatic', 'staff')`),
  ],
).enableRLS();

/** The approval log: who approved or asked for changes on which version, and when. */
export const proofDecision = pgTable(
  'proof_decision',
  {
    id: id(),
    proofId: uuid()
      .notNull()
      .references(() => proof.id, { onDelete: 'cascade' }),
    decision: proofDecisionKind().notNull(),
    message: text(),
    actorId: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('proof_decision_proof_idx').on(t.proofId),
    // a forced approval is staff acting for the customer and needs a reason (D23)
    check('proof_decision_message', sql`${t.decision} = 'approved' or length(trim(coalesce(${t.message}, ''))) > 0`),
  ],
).enableRLS();
