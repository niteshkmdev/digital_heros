/**
 * Catalogue and pricing integration test (section 06). Runs against the real stack:
 *   npm run db:up && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Public reads and quotes, the admin product API (create, save, publish, archive, delete),
 * cache invalidation, and parity between the server's quote and the engine run in the browser.
 * Everything it creates is removed at the end.
 */
import { existsSync } from 'node:fs';
import { eq, inArray, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultSelection, priceQuote, type PricingProduct, type Selection } from '@/lib/pricing';
import { PRODUCTS } from '@/server/db/seed/data';
import { BASE, Client, type Json } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const { db, tables } = await import('@/server/db');
const run = Date.now().toString(36);

const owner = new Client(); // seeded admin
const alice = new Client(); // seeded customer
const visitor = new Client(); // not signed in
const draftSlug = PRODUCTS.find((p) => p.status === 'draft')?.slug ?? '';
const liveSlugs = PRODUCTS.filter((p) => p.status === 'live').map((p) => p.slug);
const created: string[] = [];

let labelsDoc: Json;
let originalDefaultTax = '';

/** A new, valid product document based on the seeded labels product. */
const newDoc = (suffix: string, change: (d: Json) => void = () => undefined): Json => {
  const doc = structuredClone(labelsDoc);
  doc.slug = `test-${run}-${suffix}`;
  doc.name = `Test ${suffix}`;
  change(doc);
  return doc;
};

async function make(suffix: string, change?: (d: Json) => void) {
  const res = await owner.post('/api/v1/admin/products', newDoc(suffix, change));
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  created.push(res.json.data.id);
  return res.json.data;
}

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  const list = await owner.request('/api/v1/admin/products');
  const labels = list.json.data.products.find((p: Json) => p.slug === 'labels');
  labelsDoc = (await owner.request(`/api/v1/admin/products/${labels.id}`)).json.data.document;
  const taxes = (await owner.request('/api/v1/admin/tax-classes')).json.data.taxClasses;
  originalDefaultTax = taxes.find((t: Json) => t.isDefault).id;
});

afterAll(async () => {
  for (const id of created) await owner.request(`/api/v1/admin/products/${id}`, { method: 'DELETE' });
  // the tax and division tests leave rows behind; put the default back first
  await owner.request(`/api/v1/admin/tax-classes/${originalDefaultTax}`, {
    method: 'PUT',
    body: { name: 'GST 18%', label: 'GST', rateBp: 1800, isDefault: true },
  });
  await db()
    .delete(tables.taxClass)
    .where(like(tables.taxClass.name, `Test ${run}%`));
  await db()
    .delete(tables.division)
    .where(like(tables.division.slug, `test-${run}%`));
});

describe('public catalogue', () => {
  it('lists the divisions with live products only, with "from" prices', async () => {
    const res = await visitor.request('/api/v1/catalogue');
    expect(res.status).toBe(200);
    const divisions = res.json.data.divisions;
    expect(divisions).toHaveLength(6);
    const slugs = divisions.flatMap((d: Json) => d.products.map((p: Json) => p.slug));
    expect(slugs.sort()).toEqual([...liveSlugs].sort());
    expect(slugs).not.toContain(draftSlug);
    const labels = divisions.flatMap((d: Json) => d.products).find((p: Json) => p.slug === 'labels');
    expect(labels).toMatchObject({ fromUnitPaise: 720, sizeSummary: 'Any size, 20 to 500 mm', routes: { designer: true, upload: true } });
  });

  it('serves one product with the definition to price with, no switched-off answers, no draft', async () => {
    const res = await visitor.request('/api/v1/products/labels');
    expect(res.status).toBe(200);
    expect(res.json.data.pricing.options.find((o: Json) => o.key === 'material').values.map((v: Json) => v.code)).toContain('gloss');
    expect(res.json.data.print).toMatchObject({ bleedMm: 3, dpi: 300 });
    expect((await visitor.request(`/api/v1/products/${draftSlug}`)).status).toBe(404);
    expect((await visitor.request('/api/v1/products/nothing-here')).status).toBe(404);
  });
});

describe('public quote', () => {
  const quote = (selection: Json, product = 'labels') => visitor.post('/api/v1/quote', { product, selection });
  const sel = { size: { widthMm: 100, heightMm: 70 }, qty: 250, options: { material: 'matt', shape: 'rect', lam: false } };

  it('prices the agreed worked examples', async () => {
    const matt = await quote(sel);
    expect(matt.status).toBe(200);
    expect(matt.json.data.quote).toMatchObject({ unitPaise: 634, subtotalPaise: 158500, taxPaise: 28530, totalPaise: 187030 });
    expect(matt.json.data.quote.steps.at(-1)).toMatchObject({ key: 'total', amountPaise: 187030 });
    const gloss = await quote({ ...sel, options: { ...sel.options, material: 'gloss' } });
    expect(gloss.json.data.quote.totalPaise).toBe(224200);
  });

  it('is the same answer the browser gets from the same definition (D37)', async () => {
    const def: PricingProduct = (await visitor.request('/api/v1/products/labels')).json.data.pricing;
    const picks: Selection[] = [
      defaultSelection(def),
      { ...sel, qty: 10 },
      { ...sel, qty: 99 },
      { ...sel, qty: 500, options: { ...sel.options, material: 'clear', lam: true } },
      { ...sel, size: { widthMm: 33, heightMm: 217 }, qty: 1234, options: { ...sel.options, shape: 'die' } },
    ];
    for (const pick of picks) {
      const local = priceQuote(def, pick);
      const server = await quote(pick);
      expect(server.json.data.quote).toEqual(JSON.parse(JSON.stringify(local)));
    }
  });

  it('refuses bad choices with a message per field', async () => {
    const res = await quote({ ...sel, size: { widthMm: 10, heightMm: 70 }, qty: 0, options: { material: 'gold' } });
    expect(res.status).toBe(422);
    expect(Object.keys(res.json.error.fields)).toEqual(expect.arrayContaining(['size.widthMm', 'qty', 'options.material']));
  });

  it('refuses a body of the wrong shape and ignores any amount the client adds', async () => {
    expect((await visitor.post('/api/v1/quote', { product: 'labels' })).status).toBe(422);
    const cheeky = await visitor.post('/api/v1/quote', { product: 'labels', selection: sel, totalPaise: 1, unitPaise: 1 });
    expect(cheeky.json.data.quote.totalPaise).toBe(187030);
  });

  it('does not quote a draft or an unknown product', async () => {
    expect((await quote(sel, draftSlug)).status).toBe(404);
    expect((await quote(sel, 'nope')).status).toBe(404);
  });

  it('prices every live product at its defaults', async () => {
    for (const slug of liveSlugs) {
      const def: PricingProduct = (await visitor.request(`/api/v1/products/${slug}`)).json.data.pricing;
      const res = await quote(defaultSelection(def), slug);
      expect(res.status, slug).toBe(200);
      expect(res.json.data.quote.totalPaise).toBeGreaterThan(0);
    }
  });
});

describe('admin API is for admins', () => {
  it('needs a session, then the right role', async () => {
    for (const [method, path] of [
      ['GET', '/api/v1/admin/products'],
      ['POST', '/api/v1/admin/products'],
      ['GET', '/api/v1/admin/divisions'],
      ['GET', '/api/v1/admin/tax-classes'],
    ] as const) {
      expect((await visitor.request(path, { method })).status, path).toBe(401);
      expect((await alice.request(path, { method })).status, path).toBe(403);
    }
  });
});

describe('admin products', () => {
  let id = '';
  let slug = '';

  it('creates a draft that the public cannot see', async () => {
    const p = await make('main');
    id = p.id;
    slug = p.slug;
    expect(p).toMatchObject({ status: 'draft', version: 1, problems: [] });
    expect((await visitor.request(`/api/v1/products/${slug}`)).status).toBe(404);
  });

  it('refuses a duplicate address', async () => {
    const res = await owner.post('/api/v1/admin/products', newDoc('main'));
    expect(res.status).toBe(409);
    expect(res.json.error.code).toBe('slug_taken');
  });

  it('publishes, and the public sees it at once (the cache is cleared)', async () => {
    // asking first caches the "not found" answer, which publishing must clear
    expect((await visitor.request(`/api/v1/products/${slug}`)).status).toBe(404);
    const res = await owner.post(`/api/v1/admin/products/${id}/status`, { status: 'live' });
    expect(res.status).toBe(200);
    expect(res.json.data.status).toBe('live');
    expect((await visitor.request(`/api/v1/products/${slug}`)).status).toBe(200);
    const catalogue = (await visitor.request('/api/v1/catalogue')).json.data.divisions.flatMap((d: Json) => d.products.map((p: Json) => p.slug));
    expect(catalogue).toContain(slug);
  });

  it('saves a change: version up, public price follows, row ids stay put', async () => {
    const ids = async () => {
      const [p] = await db().select({ id: tables.product.id }).from(tables.product).where(eq(tables.product.slug, slug));
      const options = await db()
        .select({ id: tables.productOption.id, key: tables.productOption.key })
        .from(tables.productOption)
        .where(eq(tables.productOption.productId, p.id));
      const values = await db()
        .select({ id: tables.optionValue.id })
        .from(tables.optionValue)
        .where(
          inArray(
            tables.optionValue.optionId,
            options.map((o) => o.id),
          ),
        );
      return { options: options.map((o) => o.id).sort(), values: values.map((v) => v.id).sort() };
    };
    const before = await ids();
    const sel = { size: { widthMm: 100, heightMm: 70 }, qty: 250, options: { material: 'matt', shape: 'rect', lam: false } };
    expect((await visitor.post('/api/v1/quote', { product: slug, selection: sel })).json.data.quote.unitListPaise).toBe(720);

    const doc = (await owner.request(`/api/v1/admin/products/${id}`)).json.data.document;
    doc.price.basePaise = 400; // ₹3.00 → ₹4.00
    doc.options.find((o: Json) => o.key === 'material').values.find((v: Json) => v.code === 'kraft').label = 'Kraft paper (recycled)';
    const saved = await owner.request(`/api/v1/admin/products/${id}`, { method: 'PUT', body: doc });
    expect(saved.status, JSON.stringify(saved.json)).toBe(200);
    expect(saved.json.data.version).toBe(2);

    expect((await visitor.post('/api/v1/quote', { product: slug, selection: sel })).json.data.quote.unitListPaise).toBe(820);
    expect(await ids()).toEqual(before);
  });

  it('removes an answer that is left out, and keeps the rest', async () => {
    const doc = (await owner.request(`/api/v1/admin/products/${id}`)).json.data.document;
    doc.options.find((o: Json) => o.key === 'material').values = doc.options
      .find((o: Json) => o.key === 'material')
      .values.filter((v: Json) => v.code !== 'clear');
    expect((await owner.request(`/api/v1/admin/products/${id}`, { method: 'PUT', body: doc })).status).toBe(200);
    const def = (await visitor.request(`/api/v1/products/${slug}`)).json.data.pricing;
    expect(def.options.find((o: Json) => o.key === 'material').values.map((v: Json) => v.code)).toEqual(['matt', 'gloss', 'kraft']);
  });

  it('will not save a live product into an invalid state, and changes nothing', async () => {
    const before = (await owner.request(`/api/v1/admin/products/${id}`)).json.data;
    const doc = structuredClone(before.document);
    doc.tiers = [
      { minQty: 100, discountBp: 1500 },
      { minQty: 200, discountBp: 500 },
    ]; // discount shrinks as the order grows
    const res = await owner.request(`/api/v1/admin/products/${id}`, { method: 'PUT', body: doc });
    expect(res.status).toBe(422);
    expect(res.json.error.fields._.join(' ')).toMatch(/smaller than the one before/);
    const after = (await owner.request(`/api/v1/admin/products/${id}`)).json.data;
    expect(after.version).toBe(before.version);
    expect(after.document.tiers).toEqual(before.document.tiers);
    expect(after.status).toBe('live');
  });

  it('refuses the database-level mistakes with a sentence, not a 500', async () => {
    const doc = (await owner.request(`/api/v1/admin/products/${id}`)).json.data.document;
    doc.qty.default = 999999; // outside max
    const res = await owner.request(`/api/v1/admin/products/${id}`, { method: 'PUT', body: doc });
    expect(res.status).toBe(422);
  });

  it('refuses to publish a draft that cannot be priced, but lets a draft be saved in progress', async () => {
    const draft = await make(
      'bad',
      (d) =>
        (d.tiers = [
          { minQty: 10, discountBp: 2000 },
          { minQty: 20, discountBp: 100 },
        ]),
    );
    expect(draft.problems.join(' ')).toMatch(/smaller than the one before/);
    const res = await owner.post(`/api/v1/admin/products/${draft.id}/status`, { status: 'live' });
    expect(res.status).toBe(422);
    expect((await owner.request(`/api/v1/admin/products/${draft.id}`)).json.data.status).toBe('draft');
  });

  it('needs a way to supply artwork before going live', async () => {
    const p = await make('noroute', (d) => (d.print = { ...d.print, routeDesigner: false, routeUpload: false, routeCsv: false }));
    const res = await owner.post(`/api/v1/admin/products/${p.id}/status`, { status: 'live' });
    expect(res.status).toBe(422);
    expect(res.json.error.fields._.join(' ')).toMatch(/at least one way to supply artwork/);
  });

  it('prices an unsaved edit in the price tester, drafts included', async () => {
    const doc = newDoc('tester', (d) => (d.price.basePaise = 1000));
    const res = await owner.post('/api/v1/admin/products/quote', { document: doc });
    expect(res.status).toBe(200);
    expect(res.json.data.quote.unitListPaise).toBe(1420); // ₹10.00 + 420 paise of area
    expect(res.json.data.problems).toEqual([]);
    const bad = await owner.post('/api/v1/admin/products/quote', { document: doc, selection: { qty: 0 } });
    expect(bad.json.data.quote.ok).toBe(false);
  });

  it('archives (gone from the public site) and deletes a product nobody ordered', async () => {
    expect((await owner.post(`/api/v1/admin/products/${id}/status`, { status: 'archived' })).json.data.status).toBe('archived');
    expect((await visitor.request(`/api/v1/products/${slug}`)).status).toBe(404);
    expect((await owner.request(`/api/v1/admin/products/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await owner.request(`/api/v1/admin/products/${id}`)).status).toBe(404);
    expect((await owner.request('/api/v1/admin/products/not-an-id')).status).toBe(404);
  });
});

describe('divisions and tax classes', () => {
  it('adds and edits a division, which appears in the catalogue only when active', async () => {
    const body = { slug: `test-${run}-div`, name: `Test ${run} division`, summary: 'Temporary', icon: 'package', sort: 99, active: true };
    const made = await owner.post('/api/v1/admin/divisions', body);
    expect(made.status).toBe(201);
    expect((await visitor.request('/api/v1/catalogue')).json.data.divisions.map((d: Json) => d.slug)).toContain(body.slug);
    const off = await owner.request(`/api/v1/admin/divisions/${made.json.data.id}`, { method: 'PUT', body: { ...body, active: false } });
    expect(off.status).toBe(200);
    expect((await visitor.request('/api/v1/catalogue')).json.data.divisions.map((d: Json) => d.slug)).not.toContain(body.slug);
    expect((await owner.post('/api/v1/admin/divisions', body)).status).toBe(409);
  });

  it('keeps exactly one default tax class, and a changed rate reprices at once', async () => {
    const made = await owner.post('/api/v1/admin/tax-classes', { name: `Test ${run} tax`, label: 'GST', rateBp: 500, isDefault: false });
    expect(made.status).toBe(201);
    const makeDefault = await owner.request(`/api/v1/admin/tax-classes/${made.json.data.id}`, {
      method: 'PUT',
      body: { name: `Test ${run} tax`, label: 'GST', rateBp: 500, isDefault: true },
    });
    expect(makeDefault.status).toBe(200);
    const list = (await owner.request('/api/v1/admin/tax-classes')).json.data.taxClasses;
    expect(list.filter((t: Json) => t.isDefault)).toHaveLength(1);
    expect(list.find((t: Json) => t.isDefault).id).toBe(made.json.data.id);

    // the default can never be switched off without naming a new one
    const off = await owner.request(`/api/v1/admin/tax-classes/${made.json.data.id}`, {
      method: 'PUT',
      body: { name: `Test ${run} tax`, label: 'GST', rateBp: 500, isDefault: false },
    });
    expect(off.status).toBe(409);
    expect(off.json.error.code).toBe('default_tax_required');
  });
});
