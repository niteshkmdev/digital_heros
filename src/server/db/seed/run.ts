// npm run db:seed : loads catalogue, templates, settings and roles. Safe to run again:
// rows are matched on their natural keys (slug, code, key) and updated in place.
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { connect, type Db } from '../connect';
import * as t from '../schema';
import { DIVISIONS, PRODUCTS, ROLES, SETTINGS, SETTINGS_LISTS, TAX_CLASSES, type SeedProduct } from './data';
import { withImplied } from '../../access/permissions';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
const excluded = (column: string) => sql.raw(`excluded."${column}"`);

async function seedProduct(tx: Tx, p: SeedProduct, divisionId: string, taxClassId: string, sort: number) {
  const s = p.sizing;
  const sizing =
    s.mode === 'free'
      ? {
          minWidthMm: s.min[0],
          minHeightMm: s.min[1],
          maxWidthMm: s.max[0],
          maxHeightMm: s.max[1],
          defaultWidthMm: s.def[0],
          defaultHeightMm: s.def[1],
          allowSwap: s.allowSwap,
        }
      : s.mode === 'fixed'
        ? { fixedWidthMm: s.width, fixedHeightMm: s.height }
        : {};
  const row = {
    slug: p.slug,
    divisionId,
    name: p.name,
    summary: p.summary,
    status: p.status,
    artKey: p.artKey,
    sort,
    sizingMode: s.mode,
    ...sizing,
    bleedMm: p.print.bleedMm,
    safeMm: p.print.safeMm,
    dpi: p.print.dpi,
    routeDesigner: p.print.designer,
    routeUpload: p.print.upload,
    routeCsv: p.print.csv,
    ...p.price,
    taxClassId,
    qtyMin: p.qty.min,
    qtyMax: p.qty.max,
    qtyStep: p.qty.step,
    qtyDefault: p.qty.def,
  };
  const [{ id: productId }] = await tx
    .insert(t.product)
    .values(row)
    .onConflictDoUpdate({ target: t.product.slug, set: { ...row, slug: undefined } })
    .returning({ id: t.product.id });

  // child rows: upsert what the seed lists, remove what it no longer lists
  const presets = s.mode === 'preset' ? s.presets : [];
  for (const [i, x] of presets.entries()) {
    const preset = {
      productId,
      code: x.code,
      label: x.label,
      widthMm: x.widthMm,
      heightMm: x.heightMm,
      priceMode: x.priceMode ?? 'none',
      amount: x.amount ?? 0,
      isDefault: !!x.isDefault,
      sort: i,
    };
    await tx
      .insert(t.sizePreset)
      .values(preset)
      .onConflictDoUpdate({ target: [t.sizePreset.productId, t.sizePreset.code], set: preset });
  }
  await tx.delete(t.sizePreset).where(
    and(
      eq(t.sizePreset.productId, productId),
      presets.length
        ? notInArray(
            t.sizePreset.code,
            presets.map((x) => x.code),
          )
        : undefined,
    ),
  );

  for (const [i, o] of p.options.entries()) {
    const option = {
      productId,
      key: o.key,
      label: o.label,
      type: o.type,
      help: o.help ?? '',
      required: !!o.required,
      minValue: o.minValue ?? null,
      maxValue: o.maxValue ?? null,
      defaultValue: o.defaultValue ?? null,
      maxLength: o.maxLength ?? null,
      priceMode: o.priceMode ?? 'none',
      amount: o.amount ?? 0,
      sort: i,
    };
    const [{ id: optionId }] = await tx
      .insert(t.productOption)
      .values(option)
      .onConflictDoUpdate({ target: [t.productOption.productId, t.productOption.key], set: option })
      .returning({ id: t.productOption.id });
    const values = o.values ?? [];
    for (const [j, x] of values.entries()) {
      const value = { optionId, code: x.code, label: x.label, priceMode: x.priceMode ?? 'none', amount: x.amount ?? 0, isDefault: !!x.isDefault, sort: j };
      await tx
        .insert(t.optionValue)
        .values(value)
        .onConflictDoUpdate({ target: [t.optionValue.optionId, t.optionValue.code], set: value });
    }
    await tx.delete(t.optionValue).where(
      and(
        eq(t.optionValue.optionId, optionId),
        values.length
          ? notInArray(
              t.optionValue.code,
              values.map((x) => x.code),
            )
          : undefined,
      ),
    );
  }
  await tx.delete(t.productOption).where(
    and(
      eq(t.productOption.productId, productId),
      notInArray(
        t.productOption.key,
        p.options.map((o) => o.key),
      ),
    ),
  );

  for (const [minQty, discountBp] of p.tiers) {
    await tx
      .insert(t.quantityTier)
      .values({ productId, minQty, discountBp })
      .onConflictDoUpdate({ target: [t.quantityTier.productId, t.quantityTier.minQty], set: { discountBp } });
  }
  await tx.delete(t.quantityTier).where(
    and(
      eq(t.quantityTier.productId, productId),
      notInArray(
        t.quantityTier.minQty,
        p.tiers.map(([q]) => q),
      ),
    ),
  );

  for (const [i, tp] of p.templates.entries()) {
    const tpl = {
      productId,
      slug: tp.slug,
      name: tp.name,
      status: 'live' as const,
      widthMm: tp.widthMm,
      heightMm: tp.heightMm,
      shape: tp.shape,
      cornerMm: tp.cornerMm ?? 0,
      sort: i,
    };
    const [{ id: templateId }] = await tx
      .insert(t.template)
      .values(tpl)
      .onConflictDoUpdate({ target: [t.template.productId, t.template.slug], set: tpl })
      .returning({ id: t.template.id });
    for (const [j, x] of tp.placeholders.entries()) {
      const row = {
        templateId,
        key: x.key,
        label: x.label,
        defaultText: x.text,
        xMm: x.x,
        yMm: x.y,
        widthMm: x.w,
        heightMm: x.h,
        fontFamily: x.font,
        fontWeight: x.weight,
        sizePt: x.sizePt,
        minPt: x.minPt,
        maxPt: x.maxPt,
        colour: x.colour,
        csvColumn: x.csvColumn ?? null,
        sort: j,
      };
      await tx
        .insert(t.templatePlaceholder)
        .values(row)
        .onConflictDoUpdate({ target: [t.templatePlaceholder.templateId, t.templatePlaceholder.key], set: row });
    }
  }
}

export async function seed(db: Db) {
  return db.transaction(async (tx) => {
    for (const [i, d] of DIVISIONS.entries()) {
      await tx
        .insert(t.division)
        .values({ ...d, sort: i })
        .onConflictDoUpdate({ target: t.division.slug, set: { name: d.name, summary: d.summary, icon: d.icon, sort: i } });
    }
    for (const c of TAX_CLASSES) {
      await tx
        .insert(t.taxClass)
        .values(c)
        .onConflictDoUpdate({ target: t.taxClass.name, set: { label: excluded('label'), rateBp: excluded('rate_bp'), isDefault: excluded('is_default') } });
    }
    const divisions = Object.fromEntries((await tx.select().from(t.division)).map((d) => [d.slug, d.id]));
    const [defaultTax] = await tx.select().from(t.taxClass).where(eq(t.taxClass.isDefault, true));
    for (const [i, p] of PRODUCTS.entries()) await seedProduct(tx, p, divisions[p.division], defaultTax.id, i);

    for (const r of ROLES) {
      await tx
        .insert(t.role)
        .values({ key: r.key, name: r.name, description: r.description, isSystem: r.isSystem })
        .onConflictDoUpdate({ target: t.role.key, set: { name: r.name, description: r.description, isSystem: r.isSystem } });
      const perms = withImplied(r.permissions);
      await tx.delete(t.rolePermission).where(eq(t.rolePermission.roleKey, r.key));
      if (perms.length) await tx.insert(t.rolePermission).values(perms.map((permission) => ({ roleKey: r.key, permission })));
    }

    for (const [key, value] of Object.entries(SETTINGS)) {
      // existing settings were possibly changed by an admin, so they are left alone
      await tx.insert(t.setting).values({ key, value }).onConflictDoNothing();
    }
    for (const l of SETTINGS_LISTS) {
      const [{ id: listId }] = await tx
        .insert(t.settingsList)
        .values({ key: l.key, name: l.name })
        .onConflictDoUpdate({ target: t.settingsList.key, set: { name: l.name } })
        .returning({ id: t.settingsList.id });
      for (const [i, label] of l.items.entries()) {
        await tx.insert(t.settingsListItem).values({ listId, label, sort: i }).onConflictDoNothing();
      }
    }

    const count = async (table: Parameters<Tx['$count']>[0]) => tx.$count(table);
    return {
      divisions: await count(t.division),
      products: await count(t.product),
      presets: await count(t.sizePreset),
      options: await count(t.productOption),
      values: await count(t.optionValue),
      tiers: await count(t.quantityTier),
      templates: await count(t.template),
      placeholders: await count(t.templatePlaceholder),
      roles: await count(t.role),
      permissions: await count(t.rolePermission),
    };
  });
}

// run directly: node --env-file=.env --import tsx src/server/db/seed/run.ts
if (import.meta.url === `file:///${process.argv[1]?.replaceAll('\\', '/')}` || process.argv[1]?.endsWith('run.ts')) {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error('DIRECT_URL is missing. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  const { db, client } = connect(url, { max: 1 });
  seed(db)
    .then((counts) => console.log('Seeded:', counts))
    .catch((error) => {
      console.error('Seed failed:', error);
      process.exitCode = 1;
    })
    .finally(() => client.end());
}
