// npm run db:seed : loads catalogue, templates and settings, then the owner and test customer accounts. Safe to run again:
// rows are matched on their natural keys (slug, code, key) and updated in place.
import { createHash, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { connect, type Db } from '../connect';
import * as t from '../schema';
import { artSvg } from './art';
import { DIVISIONS, PRODUCTS, SETTINGS, SETTINGS_LISTS, TAX_CLASSES, type SeedProduct } from './data';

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
      // the drawing is uploaded after the rows exist (seedArt); this is what shows until then
      scene: { backgroundColour: '#FFFFFF', shapes: [] },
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
    };
  });
}

export type SeedAccount = { name: string; email: string; password: string; role: 'admin' | 'member' };

/**
 * Creates the owner and the test customer (section 04). Passwords are hashed with
 * Better Auth's own function, so these accounts sign in like any other.
 * Safe to run again: name and role are refreshed, the password is never reset.
 */
export async function seedAccounts(db: Db, accounts: SeedAccount[]) {
  return db.transaction(async (tx) => {
    const [owner] = await tx.select({ id: t.user.id }).from(t.user).where(eq(t.user.isOwner, true));
    const out: string[] = [];
    for (const a of accounts) {
      const email = a.email.toLowerCase(); // Better Auth stores emails lower-cased
      const [row] = await tx
        .insert(t.user)
        .values({ id: randomUUID(), name: a.name, email, emailVerified: true, role: a.role })
        .onConflictDoUpdate({ target: t.user.email, set: { name: a.name, role: a.role } })
        .returning({ id: t.user.id, isOwner: t.user.isOwner });
      // the first seeded admin becomes the owner, unless ownership already exists (it may have been transferred)
      if (a.role === 'admin' && !owner && !out.some((x) => x.endsWith('(owner)'))) {
        await tx.update(t.user).set({ isOwner: true }).where(eq(t.user.id, row.id));
        row.isOwner = true;
      }
      const [credential] = await tx
        .select({ id: t.account.id })
        .from(t.account)
        .where(and(eq(t.account.userId, row.id), eq(t.account.providerId, 'credential')));
      if (!credential) {
        // Better Auth's email sign-in looks for providerId 'credential' with accountId = user id
        await tx
          .insert(t.account)
          .values({ id: randomUUID(), userId: row.id, accountId: row.id, providerId: 'credential', password: await hashPassword(a.password) });
      }
      out.push(`${email} ${a.role}${row.isOwner ? ' (owner)' : ''}`);
    }
    return out;
  });
}

/** Seed accounts from SEED_* variables; skipped with a note when they are not set. */
function accountsFromEnv(source: NodeJS.ProcessEnv): SeedAccount[] | string {
  const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_CUSTOMER_EMAIL, SEED_CUSTOMER_PASSWORD } = source;
  if (!SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD || !SEED_CUSTOMER_EMAIL || !SEED_CUSTOMER_PASSWORD)
    return 'SEED_* variables are not set, so no accounts were created.';
  if (SEED_ADMIN_PASSWORD.length < 8 || SEED_CUSTOMER_PASSWORD.length < 8) return 'SEED_*_PASSWORD must be at least 8 characters, so no accounts were created.';
  return [
    { name: 'Shop Owner', email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD, role: 'admin' },
    { name: 'Test Customer', email: SEED_CUSTOMER_EMAIL, password: SEED_CUSTOMER_PASSWORD, role: 'member' },
  ];
}

/**
 * Draws each seed template's background (art.ts), stores it like an uploaded one and links it.
 * An unchanged drawing keeps its file, so saved designs that point at it stay valid.
 */
export async function seedArt(db: Db) {
  // loaded here, not at the top: it needs the S3 settings, and tests of the seed rows must not
  const { createServerFile } = await import('@/server/services/files');
  let uploaded = 0;
  for (const p of PRODUCTS) {
    const [product] = await db.select({ id: t.product.id }).from(t.product).where(eq(t.product.slug, p.slug));
    for (const tp of p.templates) {
      const body = Buffer.from(artSvg(tp.slug, tp.widthMm, tp.heightMm, p.print.bleedMm), 'utf8');
      const checksum = createHash('sha256').update(body).digest('hex');
      const [same] = await db
        .select({ id: t.file.id })
        .from(t.file)
        .where(and(eq(t.file.purpose, 'template_background'), eq(t.file.checksum, checksum), eq(t.file.status, 'ready')))
        .limit(1);
      const fileId = same?.id ?? (await createServerFile({ purpose: 'template_background', ownerId: null, fileName: `${tp.slug}.svg`, body })).id;
      if (!same) uploaded++;
      await db
        .update(t.template)
        .set({ backgroundFileId: fileId })
        .where(and(eq(t.template.productId, product.id), eq(t.template.slug, tp.slug)));
    }
  }
  return uploaded;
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
    .then(async (counts) => {
      console.log('Seeded:', counts);
      console.log('Template drawings uploaded:', await seedArt(db));
      const accounts = accountsFromEnv(process.env);
      if (typeof accounts === 'string') console.warn(accounts);
      else console.log('Accounts:', await seedAccounts(db, accounts));
    })
    .catch((error) => {
      console.error('Seed failed:', error);
      process.exitCode = 1;
    })
    // the app's own pool (used to store the drawings) has no handle to close, so a finished script exits itself
    .finally(async () => {
      await client.end();
      process.exit();
    });
}
