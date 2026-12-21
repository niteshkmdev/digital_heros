import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, real, text, unique, uuid } from 'drizzle-orm/pg-core';
import { sizePreset, product } from './catalogue';
import { createdAt, fitMode, id, placeholderKind, productStatus, templateShape, textAlign, updatedAt } from './enums';
import { file } from './files';

/** A starting layout for exactly one product (D25). The designer and print engine read its print area. */
export const template = pgTable(
  'template',
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    name: text().notNull(),
    status: productStatus().notNull().default('draft'),
    // either a named size of the product or its own trim size
    sizePresetId: uuid().references(() => sizePreset.id, { onDelete: 'set null' }),
    widthMm: integer().notNull(),
    heightMm: integer().notNull(),
    shape: templateShape().notNull().default('rect'),
    cornerMm: real().notNull().default(0),
    // null: use the product's bleed and safe margin
    bleedMm: integer(),
    safeMm: integer(),
    backgroundFileId: uuid().references(() => file.id, { onDelete: 'set null' }),
    // fixed artwork elements (shapes, colours) in the shared scene format of sections 07 and 08
    scene: jsonb().notNull().default({}),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('template_slug').on(t.productId, t.slug),
    index('template_product_idx').on(t.productId),
    check('template_size', sql`${t.widthMm} > 0 and ${t.heightMm} > 0`),
  ],
).enableRLS();

/**
 * An editable or CSV-filled area with its fitting rules (PRD sections 4 and 7):
 * shrink to fit between min and max size, with letter spacing (tracking).
 * Positions in mm from the top-left of the trim box.
 */
export const templatePlaceholder = pgTable(
  'template_placeholder',
  {
    id: id(),
    templateId: uuid()
      .notNull()
      .references(() => template.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    label: text().notNull(),
    kind: placeholderKind().notNull().default('text'),
    defaultText: text().notNull().default(''),
    xMm: real().notNull(),
    yMm: real().notNull(),
    widthMm: real().notNull(),
    heightMm: real().notNull(),
    rotationDeg: real().notNull().default(0),
    fontFamily: text().notNull().default('Jost'),
    fontWeight: integer().notNull().default(600),
    sizePt: real().notNull(),
    minPt: real().notNull(),
    maxPt: real().notNull(),
    trackingEm: real().notNull().default(0),
    align: textAlign().notNull().default('center'),
    colour: text().notNull().default('#171E2F'),
    fit: fitMode().notNull().default('shrink'),
    // filled from this CSV column, one artwork per row (race numbers)
    csvColumn: text(),
    locked: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
  },
  (t) => [
    unique('template_placeholder_key').on(t.templateId, t.key),
    check('template_placeholder_box', sql`${t.widthMm} > 0 and ${t.heightMm} > 0`),
    check('template_placeholder_sizes', sql`${t.minPt} > 0 and ${t.minPt} <= ${t.sizePt} and ${t.sizePt} <= ${t.maxPt}`),
  ],
).enableRLS();
