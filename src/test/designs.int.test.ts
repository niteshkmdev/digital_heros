/**
 * Templates and designs integration test (section 07). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Public template reads, the admin template API, and saving designs under the print-area rules.
 * Everything it creates is removed at the end.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const run = Date.now().toString(36);
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));

const owner = new Client(); // seeded admin
const alice = new Client(); // seeded customer
const other = new Client(); // a second customer
const visitor = new Client();
let otherId = '';
const fileIds: { client: Client; id: string }[] = [];
const designIds: string[] = [];
const templateIds: string[] = [];

let bib: Json; // the seeded race-number template as the designer receives it
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

const clone = <T>(v: T): T => structuredClone(v);
const design = (change: (d: Json) => void = () => undefined, name = 'My bib') => {
  const d = { product: 'numbers', templateId: bib.id, name, scene: clone(bib.scene), selection: clone(selection) };
  change(d);
  return d;
};

async function save(client: Client, body: Json) {
  const res = await client.post('/api/v1/designs', body);
  if (res.json?.data?.id) designIds.push(res.json.data.id);
  return res;
}

/** Uploads a PNG as a logo the way the browser does, and returns its file id. */
async function uploadLogo(client: Client, name = 'logo.png', bytes: Uint8Array = PNG, purpose = 'logo', mime = 'image/png') {
  const s = await client.post('/api/v1/files', { purpose, fileName: name, mimeType: mime, sizeBytes: bytes.byteLength });
  expect(s.status, JSON.stringify(s.json)).toBe(201);
  fileIds.push({ client, id: s.json.data.file.id });
  const put = await fetch(s.json.data.upload.url, { method: 'PUT', headers: s.json.data.upload.headers, body: bytes as BodyInit });
  expect(put.status).toBe(200);
  const c = await client.post(`/api/v1/files/${s.json.data.file.id}/confirm`);
  expect(c.status, JSON.stringify(c.json)).toBe(200);
  return s.json.data.file.id as string;
}

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  expect(
    (await other.post('/api/v1/auth/sign-up/email', { name: 'Other Member', email: `designs-${run}@presshouse.test`, password: 'first-password-1' })).status,
  ).toBe(200);
  otherId = (await other.session()).user.id;
  const res = await visitor.request('/api/v1/products/numbers/templates');
  bib = res.json.data.templates.find((t: Json) => t.slug === 'trail-bib');
});

afterAll(async () => {
  for (const id of designIds) await alice.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  for (const id of designIds) await other.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  for (const { client, id } of fileIds) await client.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  for (const id of templateIds) await owner.request(`/api/v1/admin/templates/${id}`, { method: 'DELETE' });
  if (otherId) await owner.post('/api/v1/auth/admin/remove-user', { userId: otherId });
});

describe('public templates', () => {
  it('gives visitors the starting scene of every live template of a product', async () => {
    const res = await visitor.request('/api/v1/products/numbers/templates');
    expect(res.status).toBe(200);
    expect(bib).toMatchObject({ slug: 'trail-bib', widthMm: 210, heightMm: 150, shape: 'rect' });
    expect(bib.scene).toMatchObject({ v: 1, widthMm: 210, heightMm: 150, bleedMm: 3, safeMm: 5 });
    const number = bib.scene.elements.find((e: Json) => e.key === 'number');
    expect(number).toMatchObject({ kind: 'text', font: 'Barlow Condensed', weight: 800, csvColumn: 'number', fit: 'shrink' });
    // the template's drawing comes with a link the guest can load
    expect(res.json.data.assets[bib.scene.background.fileId]).toMatch(/^https?:/);
  });
  it('404s for a product that is a draft or does not exist', async () => {
    expect((await visitor.request('/api/v1/products/nothing/templates')).status).toBe(404);
  });
});

describe('saving a design', () => {
  let id = '';

  it('needs a session', async () => {
    expect((await visitor.post('/api/v1/designs', design())).status).toBe(401);
    expect((await visitor.request('/api/v1/designs')).status).toBe(401);
  });

  it('saves a design that follows the rules, with the configuration filled in', async () => {
    const res = await save(alice, design());
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    id = res.json.data.id;
    expect(res.json.data).toMatchObject({ name: 'My bib', product: { slug: 'numbers' }, templateId: bib.id });
    expect(res.json.data.selection).toMatchObject({ qty: 100, size: { preset: 'a5' } });
    expect(res.json.data.scene.elements).toHaveLength(bib.scene.elements.length);
  });

  it('lists and reads my designs, newest first', async () => {
    const second = await save(
      alice,
      design((d) => (d.name = 'Second bib'), 'Second bib'),
    );
    const list = (await alice.request('/api/v1/designs')).json.data.designs;
    expect(list.map((d: Json) => d.name).slice(0, 2)).toEqual(['Second bib', 'My bib']);
    expect((await alice.request(`/api/v1/designs/${id}`)).json.data.id).toBe(id);
    expect(second.status).toBe(201);
  });

  it('replaces a design, and 404s for anyone else', async () => {
    const edited = design((d) => {
      d.scene.elements.find((e: Json) => e.key === 'name').text = 'Venkatanarasimharaju K.';
    }, 'My bib v2');
    const res = await alice.request(`/api/v1/designs/${id}`, { method: 'PUT', body: edited });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data.name).toBe('My bib v2');
    expect(res.json.data.scene.elements.find((e: Json) => e.key === 'name').text).toBe('Venkatanarasimharaju K.');
    expect((await other.request(`/api/v1/designs/${id}`)).status).toBe(404);
    expect((await other.request(`/api/v1/designs/${id}`, { method: 'PUT', body: design() })).status).toBe(404);
    expect((await other.request(`/api/v1/designs/${id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await other.request('/api/v1/designs')).json.data.designs).toEqual([]);
    expect((await alice.request('/api/v1/designs/not-an-id')).status).toBe(404);
  });

  it('refuses an element outside the safe area, naming it', async () => {
    const res = await save(
      alice,
      design((d) => (d.scene.elements.find((e: Json) => e.key === 'number').xMm = 0)),
    );
    expect(res.status).toBe(422);
    expect(res.json.error.fields['scene.ph-number'][0]).toMatch(/outside the safe area/);
  });

  it('refuses a rotated element that pokes out even though its box is inside', async () => {
    const res = await save(
      alice,
      design((d) => (d.scene.elements.find((e: Json) => e.key === 'number').rotationDeg = 90)),
    );
    expect(res.status).toBe(422);
  });

  it('refuses a design for the wrong size, and a bleed that is not the product’s', async () => {
    const wrongSize = await save(
      alice,
      design((d) => (d.scene.widthMm = 180)),
    );
    expect(wrongSize.status).toBe(422);
    expect(wrongSize.json.error.fields['scene._'].join(' ')).toMatch(/product is 210 × 150/);
    expect(
      (
        await save(
          alice,
          design((d) => (d.scene.bleedMm = 0)),
        )
      ).status,
    ).toBe(422);
  });

  it('refuses fonts that are not ours and colours that are not colours', async () => {
    expect(
      (
        await save(
          alice,
          design((d) => (d.scene.elements.find((e: Json) => e.key === 'name').font = 'Comic Sans')),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await save(
          alice,
          design((d) => (d.scene.elements.find((e: Json) => e.key === 'name').colour = 'red')),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await save(
          alice,
          design((d) => (d.scene.elements.find((e: Json) => e.key === 'name').weight = 700)),
        )
      ).status,
    ).toBe(422);
  });

  it('refuses choices that cannot be priced, naming the field', async () => {
    const res = await save(
      alice,
      design((d) => (d.selection.qty = 0)),
    );
    expect(res.status).toBe(422);
    expect(res.json.error.fields['selection.qty']).toBeDefined();
  });

  it('refuses a template that belongs to another product, and an unknown product', async () => {
    // labels is sized freely, so give it a selection it can price; the bib template is still not its template
    const labels = { size: { widthMm: 210, heightMm: 150 }, qty: 100, options: {} };
    expect(
      (
        await save(
          alice,
          design((d) => ((d.product = 'labels'), (d.selection = labels))),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await save(
          alice,
          design((d) => (d.product = 'no-such')),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await save(
          alice,
          design((d) => (d.templateId = crypto.randomUUID())),
        )
      ).status,
    ).toBe(404);
  });

  it('refuses a background the template does not provide', async () => {
    const res = await save(
      alice,
      design((d) => (d.scene.background = { fileId: crypto.randomUUID() })),
    );
    expect(res.status).toBe(422);
  });

  it('refuses oversized scenes', async () => {
    const res = await save(
      alice,
      design((d) => {
        const base = d.scene.elements.find((e: Json) => e.key === 'name');
        d.scene.elements = Array.from({ length: 101 }, (_, i) => ({ ...base, id: `t${i}` }));
      }),
    );
    expect(res.status).toBe(422);
  });

  it('keeps a design that has no template (a blank canvas), when it follows the same rules', async () => {
    const res = await save(
      alice,
      design((d) => {
        d.templateId = null;
        d.scene.background = { colour: '#FFFFFF' }; // a canvas without a template has no template art
      }),
    );
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect(res.json.data.templateId).toBeNull();
  });

  it('deletes a design for good', async () => {
    expect((await alice.request(`/api/v1/designs/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await alice.request(`/api/v1/designs/${id}`)).status).toBe(404);
  });
});

describe('images and files in a design', () => {
  const image = (fileId: string | null, over: Json = {}) => ({
    id: 'logo1',
    kind: 'image',
    key: null,
    fileId,
    srcWidthPx: 1,
    srcHeightPx: 1,
    xMm: 20,
    yMm: 10,
    widthMm: 30,
    heightMm: 20,
    rotationDeg: 0,
    locked: false,
    ...over,
  });

  it('places the customer’s own finished logo', async () => {
    const fileId = await uploadLogo(alice);
    const res = await save(
      alice,
      design((d) => d.scene.elements.push(image(fileId))),
    );
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect(res.json.data.scene.elements.find((e: Json) => e.id === 'logo1').fileId).toBe(fileId);
  });

  it('refuses someone else’s file as if it did not exist', async () => {
    const theirs = await uploadLogo(other, 'theirs.png');
    const res = await save(
      alice,
      design((d) => d.scene.elements.push(image(theirs))),
    );
    expect(res.status).toBe(422);
    expect(res.json.error.fields['scene.images']).toBeDefined();
    expect(
      (
        await save(
          alice,
          design((d) => d.scene.elements.push(image(crypto.randomUUID()))),
        )
      ).status,
    ).toBe(422);
  });

  it('refuses a file that is not finished uploading, and a PDF as an image', async () => {
    const pending = await alice.post('/api/v1/files', { purpose: 'logo', fileName: 'wait.png', mimeType: 'image/png', sizeBytes: 10 });
    fileIds.push({ client: alice, id: pending.json.data.file.id });
    expect(
      (
        await save(
          alice,
          design((d) => d.scene.elements.push(image(pending.json.data.file.id))),
        )
      ).status,
    ).toBe(422);
    const pdf = await uploadLogo(alice, 'art.pdf', new TextEncoder().encode('%PDF-1.4\n%%EOF'), 'artwork', 'application/pdf');
    expect(
      (
        await save(
          alice,
          design((d) => d.scene.elements.push(image(pdf))),
        )
      ).status,
    ).toBe(422);
  });

  it('checks an image is inside the safe area like any other element', async () => {
    const fileId = await uploadLogo(alice);
    expect(
      (
        await save(
          alice,
          design((d) => d.scene.elements.push(image(fileId, { xMm: 0 }))),
        )
      ).status,
    ).toBe(422);
  });

  it('checks a file chosen in an option (the rider list) is the customer’s own', async () => {
    const csv = await uploadLogo(alice, 'riders.csv', new TextEncoder().encode('number,name\n1,Asha\n'), 'csv', 'text/csv');
    const ok = await save(
      alice,
      design((d) => (d.selection.options.riders = csv)),
    );
    expect(ok.status, JSON.stringify(ok.json)).toBe(201);
    const theirs = await uploadLogo(other, 'theirs.csv', new TextEncoder().encode('a,b\n1,2\n'), 'csv', 'text/csv');
    expect(
      (
        await save(
          alice,
          design((d) => (d.selection.options.riders = theirs)),
        )
      ).status,
    ).toBe(422);
  });
});

describe('finished artwork instead of a design (D49)', () => {
  const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n');
  const upload = (d: Json, fileId: string | null) => {
    d.scene.elements = [];
    d.templateId = null;
    d.scene.background = { colour: '#FFFFFF' }; // a canvas without a template has no template art
    d.artworkFileId = fileId;
  };

  it('saves a design that is just an uploaded PDF, with an empty scene of the right size', async () => {
    const fileId = await uploadLogo(alice, 'poster.pdf', pdf, 'artwork', 'application/pdf');
    const res = await save(
      alice,
      design((d) => upload(d, fileId)),
    );
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect(res.json.data).toMatchObject({ artworkFileId: fileId, templateId: null });
    expect(res.json.data.scene.elements).toEqual([]);
  });

  it('refuses artwork together with design elements, someone else’s file, and the wrong kind of file', async () => {
    const mine = await uploadLogo(alice, 'mine.pdf', pdf, 'artwork', 'application/pdf');
    expect(
      (
        await save(
          alice,
          design((d) => (d.artworkFileId = mine)),
        )
      ).status,
    ).toBe(422);
    const theirs = await uploadLogo(other, 'theirs.pdf', pdf, 'artwork', 'application/pdf');
    expect(
      (
        await save(
          alice,
          design((d) => upload(d, theirs)),
        )
      ).status,
    ).toBe(422);
    const logo = await uploadLogo(alice, 'logo2.png');
    expect(
      (
        await save(
          alice,
          design((d) => upload(d, logo)),
        )
      ).status,
    ).toBe(422);
  });
});

describe('admin templates', () => {
  let adminBib: Json;
  let created: Json;

  it('is for admins', async () => {
    expect((await visitor.request('/api/v1/admin/templates')).status).toBe(401);
    expect((await alice.request('/api/v1/admin/templates')).status).toBe(403);
  });

  it('lists templates and reads a whole document with its problems', async () => {
    const list = (await owner.request('/api/v1/admin/templates')).json.data.templates;
    expect(list.length).toBeGreaterThanOrEqual(7);
    adminBib = (await owner.request(`/api/v1/admin/templates/${list.find((t: Json) => t.slug === 'trail-bib').id}`)).json.data;
    expect(adminBib).toMatchObject({ status: 'live', problems: [] });
    expect(adminBib.document.placeholders.map((p: Json) => p.key)).toEqual(['event', 'number', 'name']);
  });

  it('creates a draft that visitors cannot see, then publishes it and they can (the cache is cleared)', async () => {
    const doc = clone(adminBib.document);
    doc.slug = `test-${run}`;
    doc.name = `Test template ${run}`;
    const res = await owner.post('/api/v1/admin/templates', { productId: adminBib.productId, document: doc });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    created = res.json.data;
    templateIds.push(created.id);
    expect(created).toMatchObject({ status: 'draft', problems: [] });

    const names = async () => (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.map((t: Json) => t.slug);
    expect(await names()).not.toContain(doc.slug);
    expect((await owner.post(`/api/v1/admin/templates/${created.id}/status`, { status: 'live' })).status).toBe(200);
    expect(await names()).toContain(doc.slug);
  });

  it('will not save a live template into a state that breaks the rules, and changes nothing', async () => {
    const doc = clone(created.document);
    doc.placeholders[0].xMm = 0; // outside the safe area
    const res = await owner.request(`/api/v1/admin/templates/${created.id}`, { method: 'PUT', body: doc });
    expect(res.status).toBe(422);
    expect(res.json.error.fields._.join(' ')).toMatch(/outside the safe area/);
    const again = (await owner.request(`/api/v1/admin/templates/${created.id}`)).json.data;
    expect(again.document.placeholders[0].xMm).toBe(created.document.placeholders[0].xMm);
  });

  it('lets a draft be saved in progress, and says what is wrong', async () => {
    expect((await owner.post(`/api/v1/admin/templates/${created.id}/status`, { status: 'draft' })).status).toBe(200);
    const doc = clone(created.document);
    doc.placeholders[0].xMm = 0;
    doc.sizePresetCode = 'a5';
    doc.widthMm = 200; // not A5
    const res = await owner.request(`/api/v1/admin/templates/${created.id}`, { method: 'PUT', body: doc });
    expect(res.status).toBe(200);
    expect(res.json.data.problems.join(' ')).toMatch(/must match "A5"/);
    expect((await owner.post(`/api/v1/admin/templates/${created.id}/status`, { status: 'live' })).status).toBe(422);
  });

  it('a design made from a deleted template keeps working', async () => {
    const doc = clone(adminBib.document);
    doc.slug = `test-${run}-gone`;
    const made = await owner.post('/api/v1/admin/templates', { productId: adminBib.productId, document: doc });
    await owner.post(`/api/v1/admin/templates/${made.json.data.id}/status`, { status: 'live' });
    const scene = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === doc.slug);
    const saved = await save(alice, { product: 'numbers', templateId: scene.id, name: 'Orphan', scene: scene.scene, selection });
    expect(saved.status, JSON.stringify(saved.json)).toBe(201);
    expect((await owner.request(`/api/v1/admin/templates/${made.json.data.id}`, { method: 'DELETE' })).status).toBe(200);
    const read = await alice.request(`/api/v1/designs/${saved.json.data.id}`);
    expect(read.status).toBe(200);
    expect(read.json.data.templateId).toBeNull();
  });
});
