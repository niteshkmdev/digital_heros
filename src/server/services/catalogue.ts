import 'server-only';
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { ApiError, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import type { ProductDocument } from '@/lib/catalogue/document';
import { documentToPricing } from '@/lib/catalogue/to-pricing';
import { defaultSelection, priceQuote, type PricingProduct, type Quote, type Selection } from '@/lib/pricing';

const { product, division, taxClass, sizePreset, productOption, optionValue, quantityTier } = tables;

/** Everything about one product, read from the database. */
export type LoadedProduct = {
  id: string;
  status: 'draft' | 'live' | 'archived';
  version: number;
  updatedAt: string;
  doc: ProductDocument;
  tax: { label: string; rateBp: number };
  division: { id: string; slug: string; name: string };
};

export const CATALOGUE_TAG = 'catalogue';

/**
 * Reads products with their sizes, options, answers and tiers. Always fresh from the database;
 * the cached public reads below and every money path call this (D39).
 */
export async function loadProducts(where?: SQL): Promise<LoadedProduct[]> {
  const rows = await db()
    .select({ p: product, t: taxClass, d: division })
    .from(product)
    .innerJoin(taxClass, eq(product.taxClassId, taxClass.id))
    .innerJoin(division, eq(product.divisionId, division.id))
    .where(where)
    .orderBy(asc(division.sort), asc(product.sort), asc(product.name));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.p.id);

  const [presets, options, tiers] = await Promise.all([
    db().select().from(sizePreset).where(inArray(sizePreset.productId, ids)).orderBy(asc(sizePreset.sort)),
    db().select().from(productOption).where(inArray(productOption.productId, ids)).orderBy(asc(productOption.sort)),
    db().select().from(quantityTier).where(inArray(quantityTier.productId, ids)).orderBy(asc(quantityTier.minQty)),
  ]);
  const values = options.length
    ? await db()
        .select()
        .from(optionValue)
        .where(
          inArray(
            optionValue.optionId,
            options.map((o) => o.id),
          ),
        )
        .orderBy(asc(optionValue.sort))
    : [];

  return rows.map(({ p, t, d }) => ({
    id: p.id,
    status: p.status,
    version: p.version,
    updatedAt: p.updatedAt.toISOString(),
    tax: { label: t.label, rateBp: t.rateBp },
    division: { id: d.id, slug: d.slug, name: d.name },
    doc: {
      slug: p.slug,
      name: p.name,
      summary: p.summary,
      divisionId: p.divisionId,
      taxClassId: p.taxClassId,
      artKey: p.artKey,
      sort: p.sort,
      sizing:
        p.sizingMode === 'free'
          ? {
              mode: 'free',
              minWidthMm: p.minWidthMm ?? 1,
              minHeightMm: p.minHeightMm ?? 1,
              maxWidthMm: p.maxWidthMm ?? 1,
              maxHeightMm: p.maxHeightMm ?? 1,
              defaultWidthMm: p.defaultWidthMm ?? 1,
              defaultHeightMm: p.defaultHeightMm ?? 1,
              allowSwap: p.allowSwap,
            }
          : p.sizingMode === 'fixed'
            ? { mode: 'fixed', widthMm: p.fixedWidthMm ?? 1, heightMm: p.fixedHeightMm ?? 1 }
            : {
                mode: 'preset',
                presets: presets
                  .filter((x) => x.productId === p.id)
                  .map((x) => ({
                    code: x.code,
                    label: x.label,
                    widthMm: x.widthMm,
                    heightMm: x.heightMm,
                    priceMode: x.priceMode,
                    amount: x.amount,
                    isDefault: x.isDefault,
                  })),
              },
      print: { bleedMm: p.bleedMm, safeMm: p.safeMm, dpi: p.dpi, routeDesigner: p.routeDesigner, routeUpload: p.routeUpload, routeCsv: p.routeCsv },
      price: { basePaise: p.basePaise, areaRatePaise: p.areaRatePaise, setupPaise: p.setupPaise, minOrderPaise: p.minOrderPaise },
      qty: { min: p.qtyMin, max: p.qtyMax, step: p.qtyStep, default: p.qtyDefault },
      tiers: tiers.filter((x) => x.productId === p.id).map((x) => ({ minQty: x.minQty, discountBp: x.discountBp })),
      options: options
        .filter((o) => o.productId === p.id)
        .map((o) => ({
          key: o.key,
          label: o.label,
          type: o.type,
          help: o.help,
          required: o.required,
          minValue: o.minValue,
          maxValue: o.maxValue,
          defaultValue: o.defaultValue,
          maxLength: o.maxLength,
          priceMode: o.priceMode,
          amount: o.amount,
          values: values
            .filter((v) => v.optionId === o.id)
            .map((v) => ({ code: v.code, label: v.label, priceMode: v.priceMode, amount: v.amount, isDefault: v.isDefault, active: v.active })),
        })),
    },
  }));
}

export const toPricing = (p: LoadedProduct): PricingProduct => documentToPricing(p.doc, { id: p.id, version: p.version, tax: p.tax });

/* ---------- money paths: always fresh ---------- */

export type ProductRef = { slug: string } | { id: string };

/**
 * The product to charge from. A visitor or customer sees live products only; staff can price
 * drafts with `allowDraft` (the price tester).
 */
export async function loadForPricing(ref: ProductRef, opts: { allowDraft?: boolean } = {}): Promise<LoadedProduct> {
  const [found] = await loadProducts('slug' in ref ? eq(product.slug, ref.slug) : eq(product.id, ref.id));
  if (!found || (!opts.allowDraft && found.status !== 'live')) throw notFound('That product was not found.');
  return found;
}

/** Prices a selection from fresh data. Bad input becomes a 422 with a message per field. */
export async function quoteProduct(
  ref: ProductRef,
  selection: Selection,
  opts: { allowDraft?: boolean } = {},
): Promise<{ product: { id: string; slug: string; name: string; version: number }; quote: Quote }> {
  const loaded = await loadForPricing(ref, opts);
  const pricing = toPricing(loaded);
  const quote = priceQuote(pricing, selection);
  if (!quote.ok) throw new ApiError(422, 'validation_failed', 'Some choices need attention.', quote.errors);
  return { product: { id: loaded.id, slug: pricing.slug, name: pricing.name, version: loaded.version }, quote };
}

/* ---------- public display reads: cached, tagged ---------- */

export type CatalogueItem = {
  slug: string;
  name: string;
  summary: string;
  artKey: string | null;
  /** price of one unit at the default setup, before any volume discount: "From ₹7.20 each" */
  fromUnitPaise: number | null;
  sizeSummary: string;
  optionLabels: string[];
  routes: { designer: boolean; upload: boolean; csv: boolean };
};
export type CatalogueDivision = { slug: string; name: string; summary: string; icon: string; products: CatalogueItem[] };
export type PublicProduct = CatalogueItem & {
  id: string;
  version: number;
  division: { slug: string; name: string };
  print: { bleedMm: number; safeMm: number; dpi: number };
  /** what the browser prices with; answers staff have switched off are left out */
  pricing: PricingProduct;
};

function sizeSummary(p: PricingProduct): string {
  const s = p.sizing;
  if (s.mode === 'free') return `Any size, ${s.minWidthMm} to ${Math.min(s.maxWidthMm, s.maxHeightMm)} mm`;
  if (s.mode === 'preset') return s.presets.length === 1 ? s.presets[0].label : `${s.presets.length} sizes`;
  return `${s.widthMm} × ${s.heightMm} mm`;
}

export function toCatalogueItem(p: LoadedProduct): CatalogueItem {
  const pricing = toPricing(p);
  const q = priceQuote(pricing, defaultSelection(pricing));
  return {
    slug: p.doc.slug,
    name: p.doc.name,
    summary: p.doc.summary,
    artKey: p.doc.artKey,
    fromUnitPaise: q.ok ? q.unitListPaise : null,
    sizeSummary: sizeSummary(pricing),
    optionLabels: p.doc.options.map((o) => o.label),
    routes: { designer: p.doc.print.routeDesigner, upload: p.doc.print.routeUpload, csv: p.doc.print.routeCsv },
  };
}

export function toPublicProduct(p: LoadedProduct): PublicProduct {
  const pricing = toPricing(p);
  return {
    ...toCatalogueItem(p),
    id: p.id,
    version: p.version,
    division: { slug: p.division.slug, name: p.division.name },
    print: { bleedMm: p.doc.print.bleedMm, safeMm: p.doc.print.safeMm, dpi: p.doc.print.dpi },
    pricing: { ...pricing, options: pricing.options.map((o) => ({ ...o, values: o.values.filter((v) => v.active) })) },
  };
}

/** Divisions with their live products, for the product hub and menus. */
export async function getCatalogue(): Promise<CatalogueDivision[]> {
  'use cache';
  cacheTag(CATALOGUE_TAG);
  cacheLife('hours');
  const divisions = await db().select().from(division).where(eq(division.active, true)).orderBy(asc(division.sort));
  const live = await loadProducts(eq(product.status, 'live'));
  return divisions.map((d) => ({
    slug: d.slug,
    name: d.name,
    summary: d.summary,
    icon: d.icon,
    products: live.filter((p) => p.division.id === d.id).map(toCatalogueItem),
  }));
}

/** One live product as the browser needs it, or null. */
export async function getPublicProduct(slug: string): Promise<PublicProduct | null> {
  'use cache';
  cacheTag(CATALOGUE_TAG);
  cacheLife('hours');
  const [found] = await loadProducts(and(eq(product.slug, slug), eq(product.status, 'live')));
  return found ? toPublicProduct(found) : null;
}

/**
 * The public calculator's quote: priced from the cached definition, so it is cheap to ask for
 * on every keystroke. Never use it to charge; carts and checkout call quoteProduct() (D39).
 */
export async function quotePublic(slug: string, selection: Selection) {
  const found = await getPublicProduct(slug);
  if (!found) throw notFound('That product was not found.');
  const quote = priceQuote(found.pricing, selection);
  if (!quote.ok) throw new ApiError(422, 'validation_failed', 'Some choices need attention.', quote.errors);
  return { product: { id: found.id, slug: found.slug, name: found.name, version: found.version }, quote };
}
