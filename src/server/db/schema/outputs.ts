import { index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, id, updatedAt } from './enums';
import { design } from './designs';
import { orderItem } from './orders';
import { file } from './files';
import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * Print runs (section 08). A run is one request to make print files from a design; each item
 * is one file set: the single design, or one row of a CSV. A batch is worked off in small
 * chunks (D54), so progress lives here and a crash loses nothing.
 */
export const outputItemStatus = pgEnum('output_item_status', ['pending', 'processing', 'ok', 'attention', 'failed']);

export const outputRun = pgTable(
  'output_run',
  {
    id: id(),
    // the design can be deleted later; the run and its files stay
    designId: uuid().references(() => design.id, { onDelete: 'set null' }),
    // the job this run makes files for; runs are only allowed once its proof is approved (D72)
    itemId: uuid().references(() => orderItem.id, { onDelete: 'set null' }),
    createdBy: text().references(() => user.id, { onDelete: 'set null' }),
    // names the outputs: the first 8 characters of the design id now, the order and job number from section 10
    ref: text().notNull(),
    productSlug: text().notNull(),
    formats: text().array().notNull(),
    dpi: integer().notNull(),
    // the artwork as it was when the run started, so later edits never change a run
    scene: jsonb().notNull(),
    csvFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('output_run_design_idx').on(t.designId), index('output_run_item_idx').on(t.itemId)],
).enableRLS();

export const outputItem = pgTable(
  'output_item',
  {
    id: id(),
    runId: uuid()
      .notNull()
      .references(() => outputRun.id, { onDelete: 'cascade' }),
    // null for a single design; the row number (from 0) in a CSV
    rowIndex: integer(),
    status: outputItemStatus().notNull().default('pending'),
    // what staff should look at: text that does not fit, letters the font lacks, or why it failed
    issue: text(),
    pdfFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    pngFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    claimedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique('output_item_row').on(t.runId, t.rowIndex), index('output_item_run_idx').on(t.runId, t.status)],
).enableRLS();
