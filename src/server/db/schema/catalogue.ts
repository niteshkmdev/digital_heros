import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, text, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, optionType, priceMode, productStatus, sizingMode, updatedAt } from './enums';

/*
 * Parameter-driven products (PRD section 4, Plans/01-Product-Model.md).
 * One product row covers every size and option; nothing here is one SKU per size.
 * Money: integer paise. Discounts and multipliers: basis points (10000 = 100% or ×1.0). Lengths: mm.
 */

export const division = pgTable('division', {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull().unique(),
  summary: text().notNull().default(''),
  // Lucide icon name shown in menus
  icon: text().notNull().default('package'),
  sort: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

export const taxClass = pgTable(
  'tax_class',
  {
    id: id(),
    name: text().notNull().unique(),
    // shown on prices and invoices, e.g. "GST" (D24)
    label: text().notNull(),
    rateBp: integer().notNull(),
    isDefault: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check('tax_class_rate', sql`${t.rateBp} between 0 and 10000`),
    uniqueIndex('tax_class_single_default')
      .on(t.isDefault)
      .where(sql`${t.isDefault}`),
  ],
).enableRLS();

export const product = pgTable(
  'product',
  {
    id: id(),
    slug: text().notNull().unique(),
    divisionId: uuid()
      .notNull()
      .references(() => division.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    summary: text().notNull().default(''),
    status: productStatus().notNull().default('draft'),
    // raised on every save; order items keep the version they were bought at
    version: integer().notNull().default(1),
    // illustration used until real photographs exist
    artKey: text(),
    sort: integer().notNull().default(0),

    sizingMode: sizingMode().notNull(),
    minWidthMm: integer(),
    minHeightMm: integer(),
    maxWidthMm: integer(),
    maxHeightMm: integer(),
    defaultWidthMm: integer(),
    defaultHeightMm: integer(),
    allowSwap: boolean().notNull().default(false),
    fixedWidthMm: integer(),
    fixedHeightMm: integer(),

    bleedMm: integer().notNull().default(3),
    safeMm: integer().notNull().default(5),
    dpi: integer().notNull().default(300),
    routeDesigner: boolean().notNull().default(true),
    routeUpload: boolean().notNull().default(true),
    routeCsv: boolean().notNull().default(false),

    basePaise: integer().notNull().default(0),
    areaRatePaise: integer().notNull().default(0), // per m² of print area, free sizing only
    setupPaise: integer().notNull().default(0), // once per order line
    minOrderPaise: integer().notNull().default(0),
    taxClassId: uuid()
      .notNull()
      .references(() => taxClass.id, { onDelete: 'restrict' }),

    qtyMin: integer().notNull().default(1),
    qtyMax: integer().notNull().default(10000),
    qtyStep: integer().notNull().default(1),
    qtyDefault: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('product_division_idx').on(t.divisionId),
    check('product_qty', sql`${t.qtyMin} >= 1 and ${t.qtyMax} >= ${t.qtyMin} and ${t.qtyStep} >= 1 and ${t.qtyDefault} between ${t.qtyMin} and ${t.qtyMax}`),
    check('product_money', sql`${t.basePaise} >= 0 and ${t.areaRatePaise} >= 0 and ${t.setupPaise} >= 0 and ${t.minOrderPaise} >= 0`),
    check('product_print', sql`${t.bleedMm} >= 0 and ${t.safeMm} >= 0 and ${t.dpi} between 72 and 2400`),
    // each sizing mode needs its own columns filled in
    check(
      'product_sizing',
      sql`(${t.sizingMode} <> 'free' or (${t.minWidthMm} > 0 and ${t.minHeightMm} > 0 and ${t.maxWidthMm} >= ${t.minWidthMm} and ${t.maxHeightMm} >= ${t.minHeightMm}
        and ${t.defaultWidthMm} between ${t.minWidthMm} and ${t.maxWidthMm} and ${t.defaultHeightMm} between ${t.minHeightMm} and ${t.maxHeightMm}))
      and (${t.sizingMode} <> 'fixed' or (${t.fixedWidthMm} > 0 and ${t.fixedHeightMm} > 0))`,
    ),
  ],
).enableRLS();

/** Named sizes for sizing mode "preset" (A5, UCI plate, 60×40 stamp). */
export const sizePreset = pgTable(
  'size_preset',
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    code: text().notNull(),
    label: text().notNull(),
    widthMm: integer().notNull(),
    heightMm: integer().notNull(),
    priceMode: priceMode().notNull().default('none'),
    amount: integer().notNull().default(0),
    isDefault: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
  },
  (t) => [unique('size_preset_code').on(t.productId, t.code), check('size_preset_size', sql`${t.widthMm} > 0 and ${t.heightMm} > 0`)],
).enableRLS();

/**
 * A choice the customer makes. For "choice" options the answers are in option_value;
 * toggle, text and file options carry their own price effect, used when filled in.
 */
export const productOption = pgTable(
  'product_option',
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    // stable key stored in order snapshots; not edited after launch
    key: text().notNull(),
    label: text().notNull(),
    type: optionType().notNull(),
    help: text().notNull().default(''),
    required: boolean().notNull().default(false),
    minValue: integer(),
    maxValue: integer(),
    defaultValue: integer(),
    maxLength: integer(),
    priceMode: priceMode().notNull().default('none'),
    amount: integer().notNull().default(0),
    sort: integer().notNull().default(0),
  },
  (t) => [unique('product_option_key').on(t.productId, t.key)],
).enableRLS();

export const optionValue = pgTable(
  'option_value',
  {
    id: id(),
    optionId: uuid()
      .notNull()
      .references(() => productOption.id, { onDelete: 'cascade' }),
    code: text().notNull(),
    label: text().notNull(),
    priceMode: priceMode().notNull().default('none'),
    amount: integer().notNull().default(0),
    isDefault: boolean().notNull().default(false),
    active: boolean().notNull().default(true),
    sort: integer().notNull().default(0),
  },
  (t) => [unique('option_value_code').on(t.optionId, t.code), check('option_value_multiplier', sql`${t.priceMode} <> 'mult' or ${t.amount} > 0`)],
).enableRLS();

/** Volume discounts: the highest tier the quantity reaches applies (PRD section 5). */
export const quantityTier = pgTable(
  'quantity_tier',
  {
    id: id(),
    productId: uuid()
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    minQty: integer().notNull(),
    discountBp: integer().notNull(),
  },
  (t) => [unique('quantity_tier_min').on(t.productId, t.minQty), check('quantity_tier_values', sql`${t.minQty} >= 1 and ${t.discountBp} between 0 and 9999`)],
).enableRLS();
