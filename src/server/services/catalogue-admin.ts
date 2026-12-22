import 'server-only';
import { and, asc, eq, notInArray, sql } from 'drizzle-orm';
import { revalidateTag } from 'next/cache';
import type { ProductDocument } from '@/lib/catalogue/document';
import { checkDocument } from '@/lib/catalogue/check';
import { documentToPricing } from '@/lib/catalogue/to-pricing';
import { defaultSelection, priceQuote, type Selection } from '@/lib/pricing';
import { ApiError, conflict, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { CATALOGUE_TAG, loadProducts, toCatalogueItem, type LoadedProduct } from './catalogue';

const { product, division, taxClass, sizePreset, productOption, optionValue, quantityTier } = tables;
type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];

/** Admin reads and writes after the catalogue changes: drop the cached public copy (D39). */
const refresh = () => revalidateTag(CATALOGUE_TAG, { expire: 0 });

const pg = (error: unknown) => {
  const e = error as { code?: string; constraint_name?: string; cause?: { code?: string; constraint_name?: string; constraint?: string } };
  return { code: e?.code ?? e?.cause?.code, constraint: e?.constraint_name ?? e?.cause?.constraint_name ?? e?.cause?.constraint };
};

/** Database rules written as sentences, for the cases checkProduct cannot catch first. */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  product_qty: 'Quantity limits are not valid: the default must sit between the minimum and maximum.',
  product_money: 'Prices cannot be negative.',
  product_print: 'Bleed, safe area or resolution is out of range.',
  product_sizing: 'The size limits are not valid for this sizing mode.',
  size_preset_size: 'A size needs a width and height above zero.',
  option_value_multiplier: 'A multiplier must be above zero.',
  quantity_tier_values: 'A discount tier needs a quantity of 1 or more and a discount under 100%.',
};

function translate(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const { code, constraint } = pg(error);
  if (code === '23505') throw conflict('Another product already uses that address (slug).', 'slug_taken');
  if (code === '23503') throw invalid({ divisionId: ['Choose an existing division and tax class.'] });
  if (code === '23514') throw invalid({ _: [CONSTRAINT_MESSAGES[constraint ?? ''] ?? 'Some values are out of range.'] });
  throw error;
}

/* ---------- products ---------- */

const summary = (p: LoadedProduct) => ({
  id: p.id,
  slug: p.doc.slug,
  name: p.doc.name,
  status: p.status,
  version: p.version,
  division: { id: p.division.id, name: p.division.name },
  updatedAt: p.updatedAt,
  fromUnitPaise: toCatalogueItem(p).fromUnitPaise,
});

export async function listProducts() {
  return (await loadProducts()).map(summary);
}

const meta = (p: LoadedProduct) => ({ id: p.id, version: p.version, tax: p.tax });
const detail = (p: LoadedProduct) => ({ ...summary(p), document: p.doc, problems: checkDocument(p.doc, meta(p)) });

async function mustLoad(id: string) {
  const [found] = await loadProducts(eq(product.id, id));
  if (!found) throw notFound('That product was not found.');
  return found;
}

export async function getProduct(id: string) {
  return detail(await mustLoad(id));
}

/** Creates a draft. A product goes live only through setProductStatus, after the checks pass. */
export async function createProduct(doc: ProductDocument) {
  let id: string;
  try {
    id = await db().transaction((tx) => writeProduct(tx, null, doc));
  } catch (error) {
    translate(error);
  }
  refresh();
  return detail(await mustLoad(id));
}

/** Saves the whole product in one go; nested rows keep their ids and the version goes up (D40). */
export async function saveProduct(id: string, doc: ProductDocument) {
  try {
    await db().transaction(async (tx) => {
      const [existing] = await tx.select({ status: product.status, version: product.version }).from(product).where(eq(product.id, id)).for('update');
      if (!existing) throw notFound('That product was not found.');
      // a live product may not be saved into a state that could not go live, so nothing mispriced is ever on sale
      if (existing.status === 'live') {
        const [tax] = await tx.select().from(taxClass).where(eq(taxClass.id, doc.taxClassId));
        if (!tax) throw invalid({ taxClassId: ['Choose an existing tax class.'] });
        const problems = checkDocument(doc, { id, version: existing.version + 1, tax: { label: tax.label, rateBp: tax.rateBp } });
        if (problems.length) throw invalid({ _: problems }, 'This product is on sale, so it must stay valid. Fix the problems, or take it off sale first.');
      }
      await writeProduct(tx, id, doc);
    });
  } catch (error) {
    translate(error);
  }
  refresh();
  return detail(await mustLoad(id));
}

export async function setProductStatus(id: string, status: 'draft' | 'live' | 'archived') {
  const found = await mustLoad(id);
  if (status === 'live') {
    const problems = checkDocument(found.doc, meta(found));
    if (problems.length) throw invalid({ _: problems }, 'This product cannot go live yet.');
  }
  await db().update(product).set({ status }).where(eq(product.id, id));
  refresh();
  return detail(await mustLoad(id));
}

/** Deletes a product nobody ever ordered; anything with orders is archived instead (D41). */
export async function deleteProduct(id: string) {
  await mustLoad(id);
  try {
    await db().delete(product).where(eq(product.id, id));
  } catch (error) {
    if (pg(error).code === '23503') throw conflict('This product has orders. Archive it instead.', 'product_in_use');
    throw error;
  }
  refresh();
}

/** The price tester: prices an edited, unsaved document so staff see what a customer would pay. */
export async function quoteDocument(doc: ProductDocument, selection: Selection | undefined) {
  const [tax] = await db().select().from(taxClass).where(eq(taxClass.id, doc.taxClassId));
  if (!tax) throw invalid({ taxClassId: ['Choose an existing tax class.'] });
  const pricing = documentToPricing(doc, { id: 'preview', version: 0, tax: { label: tax.label, rateBp: tax.rateBp } });
  const quote = priceQuote(pricing, selection ?? defaultSelection(pricing));
  return { quote, problems: checkDocument(doc, { id: 'preview', version: 0, tax: pricing.tax }) };
}

/* ---------- writing one product ---------- */

async function writeProduct(tx: Tx, id: string | null, doc: ProductDocument): Promise<string> {
  const s = doc.sizing;
  const columns = {
    slug: doc.slug,
    divisionId: doc.divisionId,
    taxClassId: doc.taxClassId,
    name: doc.name,
    summary: doc.summary,
    artKey: doc.artKey,
    sort: doc.sort,
    sizingMode: s.mode,
    minWidthMm: s.mode === 'free' ? s.minWidthMm : null,
    minHeightMm: s.mode === 'free' ? s.minHeightMm : null,
    maxWidthMm: s.mode === 'free' ? s.maxWidthMm : null,
    maxHeightMm: s.mode === 'free' ? s.maxHeightMm : null,
    defaultWidthMm: s.mode === 'free' ? s.defaultWidthMm : null,
    defaultHeightMm: s.mode === 'free' ? s.defaultHeightMm : null,
    allowSwap: s.mode === 'free' ? s.allowSwap : false,
    fixedWidthMm: s.mode === 'fixed' ? s.widthMm : null,
    fixedHeightMm: s.mode === 'fixed' ? s.heightMm : null,
    bleedMm: doc.print.bleedMm,
    safeMm: doc.print.safeMm,
    dpi: doc.print.dpi,
    routeDesigner: doc.print.routeDesigner,
    routeUpload: doc.print.routeUpload,
    routeCsv: doc.print.routeCsv,
    basePaise: doc.price.basePaise,
    areaRatePaise: doc.price.areaRatePaise,
    setupPaise: doc.price.setupPaise,
    minOrderPaise: doc.price.minOrderPaise,
    qtyMin: doc.qty.min,
    qtyMax: doc.qty.max,
    qtyStep: doc.qty.step,
    qtyDefault: doc.qty.default,
  };

  let productId = id;
  if (id) {
    // the version goes up on every save; orders keep the version they were bought at
    await tx
      .update(product)
      .set({ ...columns, version: sql`${product.version} + 1` })
      .where(eq(product.id, id));
  } else {
    [{ id: productId }] = await tx
      .insert(product)
      .values({ ...columns, status: 'draft' })
      .returning({ id: product.id });
  }
  const pid = productId as string;

  /* sizes: kept by code */
  const presets = s.mode === 'preset' ? s.presets : [];
  if (presets.length)
    await tx.delete(sizePreset).where(
      and(
        eq(sizePreset.productId, pid),
        notInArray(
          sizePreset.code,
          presets.map((p) => p.code),
        ),
      ),
    );
  else await tx.delete(sizePreset).where(eq(sizePreset.productId, pid));
  for (const [i, p] of presets.entries()) {
    const row = {
      productId: pid,
      code: p.code,
      label: p.label,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      priceMode: p.priceMode,
      amount: p.amount,
      isDefault: p.isDefault,
      sort: i,
    };
    await tx
      .insert(sizePreset)
      .values(row)
      .onConflictDoUpdate({ target: [sizePreset.productId, sizePreset.code], set: row });
  }

  /* options and their answers: kept by key and code */
  if (doc.options.length)
    await tx.delete(productOption).where(
      and(
        eq(productOption.productId, pid),
        notInArray(
          productOption.key,
          doc.options.map((o) => o.key),
        ),
      ),
    );
  else await tx.delete(productOption).where(eq(productOption.productId, pid));
  for (const [i, o] of doc.options.entries()) {
    const row = {
      productId: pid,
      key: o.key,
      label: o.label,
      type: o.type,
      help: o.help,
      required: o.required,
      minValue: o.minValue,
      maxValue: o.maxValue,
      defaultValue: o.defaultValue,
      maxLength: o.maxLength,
      // answers carry the price for a choice; the option itself only for toggle, text, number and file
      priceMode: o.type === 'choice' ? ('none' as const) : o.priceMode,
      amount: o.type === 'choice' ? 0 : o.amount,
      sort: i,
    };
    const [{ id: optionId }] = await tx
      .insert(productOption)
      .values(row)
      .onConflictDoUpdate({ target: [productOption.productId, productOption.key], set: row })
      .returning({ id: productOption.id });
    const values = o.type === 'choice' ? o.values : [];
    if (values.length)
      await tx.delete(optionValue).where(
        and(
          eq(optionValue.optionId, optionId),
          notInArray(
            optionValue.code,
            values.map((v) => v.code),
          ),
        ),
      );
    else await tx.delete(optionValue).where(eq(optionValue.optionId, optionId));
    for (const [j, v] of values.entries()) {
      const vrow = { optionId, code: v.code, label: v.label, priceMode: v.priceMode, amount: v.amount, isDefault: v.isDefault, active: v.active, sort: j };
      await tx
        .insert(optionValue)
        .values(vrow)
        .onConflictDoUpdate({ target: [optionValue.optionId, optionValue.code], set: vrow });
    }
  }

  /* tiers: kept by quantity */
  if (doc.tiers.length)
    await tx.delete(quantityTier).where(
      and(
        eq(quantityTier.productId, pid),
        notInArray(
          quantityTier.minQty,
          doc.tiers.map((t) => t.minQty),
        ),
      ),
    );
  else await tx.delete(quantityTier).where(eq(quantityTier.productId, pid));
  for (const t of doc.tiers) {
    const row = { productId: pid, minQty: t.minQty, discountBp: t.discountBp };
    await tx
      .insert(quantityTier)
      .values(row)
      .onConflictDoUpdate({ target: [quantityTier.productId, quantityTier.minQty], set: row });
  }
  return pid;
}

/* ---------- divisions and tax (D20) ---------- */

export type DivisionInput = { slug: string; name: string; summary: string; icon: string; sort: number; active: boolean };
export type TaxClassInput = { name: string; label: string; rateBp: number; isDefault: boolean };

export const listDivisions = () => db().select().from(division).orderBy(asc(division.sort));
export const listTaxClasses = () => db().select().from(taxClass).orderBy(asc(taxClass.name));

export async function saveDivision(id: string | null, input: DivisionInput) {
  try {
    const rows = id ? await db().update(division).set(input).where(eq(division.id, id)).returning() : await db().insert(division).values(input).returning();
    if (!rows[0]) throw notFound('That division was not found.');
    refresh();
    return rows[0];
  } catch (error) {
    if (pg(error).code === '23505') throw conflict('A division with that name or address already exists.', 'division_taken');
    throw error;
  }
}

export async function saveTaxClass(id: string | null, input: TaxClassInput) {
  try {
    const saved = await db().transaction(async (tx) => {
      // one default at a time (the database enforces it too), so the old one is cleared first
      if (input.isDefault) await tx.update(taxClass).set({ isDefault: false }).where(eq(taxClass.isDefault, true));
      const rows = id ? await tx.update(taxClass).set(input).where(eq(taxClass.id, id)).returning() : await tx.insert(taxClass).values(input).returning();
      if (!rows[0]) throw notFound('That tax class was not found.');
      // the default tax class must always exist
      const [{ n }] = await tx.select({ n: sql<number>`count(*) filter (where ${taxClass.isDefault})::int` }).from(taxClass);
      if (n !== 1) throw conflict('There must always be one default tax class.', 'default_tax_required');
      return rows[0];
    });
    refresh();
    return saved;
  } catch (error) {
    if (pg(error).code === '23505') throw conflict('A tax class with that name already exists.', 'tax_taken');
    throw error;
  }
}
