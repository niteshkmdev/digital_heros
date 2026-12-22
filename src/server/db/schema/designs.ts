import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { product } from './catalogue';
import { createdAt, id, updatedAt } from './enums';
import { file } from './files';
import { template } from './templates';

/** A customer's saved design, reused for one-click reorder (PRD sections 6 and 9). */
export const design = pgTable(
  'design',
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'restrict' }),
    templateId: uuid().references(() => template.id, { onDelete: 'set null' }),
    name: text().notNull(),
    // the artwork in the shared scene format (sections 07 and 08)
    scene: jsonb().notNull(),
    // the size, options and quantity chosen with it: the "configuration" of PRD section 10 (D7)
    selection: jsonb().notNull(),
    previewFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    // finished artwork the customer uploaded instead of designing one (PDF, AI, SVG, PNG); never edited (D49)
    artworkFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('design_user_idx').on(t.userId)],
).enableRLS();
