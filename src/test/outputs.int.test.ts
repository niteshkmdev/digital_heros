/**
 * Print engine integration test (section 08). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Single and CSV runs, chunks, ZIP, permissions and clean-up. Everything it creates is removed.
 */
import { existsSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));

const owner = new Client();
const alice = new Client();
const visitor = new Client();
const fileIds: { client: Client; id: string }[] = [];
const designIds: string[] = [];
const runIds: string[] = [];
let bib: Json;
let bibDesign = '';
let listId = '';
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

async function upload(client: Client, purpose: string, name: string, mime: string, bytes: Uint8Array) {
  const s = await client.post('/api/v1/files', { purpose, fileName: name, mimeType: mime, sizeBytes: bytes.byteLength });
  expect(s.status, JSON.stringify(s.json)).toBe(201);
  fileIds.push({ client, id: s.json.data.file.id });
  expect((await fetch(s.json.data.upload.url, { method: 'PUT', headers: s.json.data.upload.headers, body: bytes as BodyInit })).status).toBe(200);
  expect((await client.post(`/api/v1/files/${s.json.data.file.id}/confirm`)).status).toBe(200);
  return s.json.data.file.id as string;
}
async function start(body: Json) {
  const res = await owner.post('/api/v1/admin/outputs', body);
  if (res.json?.data?.id) runIds.push(res.json.data.id);
  return res;
}
const download = async (path: string) => {
  const res = await fetch(BASE + path, { headers: { origin: BASE, cookie: [...owner.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } });
  return { res, bytes: new Uint8Array(await res.arrayBuffer()) };
};

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
  const saved = await alice.post('/api/v1/designs', {
    product: 'numbers',
    templateId: bib.id,
    name: 'Print test bib',
    scene: structuredClone(bib.scene),
    selection,
  });
  expect(saved.status, JSON.stringify(saved.json)).toBe(201);
  bibDesign = saved.json.data.id;
  designIds.push(bibDesign);

  // 60 riders: one name too long to fit, one with letters the font lacks
  const lines = ['name,number,event'];
  for (let i = 1; i <= 60; i++) lines.push(`Rider ${i},${1000 + i},Trail 2026`);
  lines[10] =
    // row 10 (index 9)
    `${'Alexandrina '.repeat(60)}Smith,1010,Trail 2026`;
  lines[20] = '日本語,1020,Trail 2026'; // row 20 (index 19)
  listId = await upload(alice, 'csv', 'riders.csv', 'text/csv', new TextEncoder().encode(lines.join('\n')));
}, 60_000);

afterAll(async () => {
  for (const id of runIds) await owner.request(`/api/v1/admin/outputs/${id}`, { method: 'DELETE' });
  for (const id of designIds) await alice.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  for (const { client, id } of fileIds) await client.request(`/api/v1/files/${id}`, { method: 'DELETE' });
});

describe('permissions', () => {
  it('are for staff only', async () => {
    expect((await visitor.post('/api/v1/admin/outputs', { designId: bibDesign })).status).toBe(401);
    expect((await alice.post('/api/v1/admin/outputs', { designId: bibDesign })).status).toBe(403);
    expect((await alice.request('/api/v1/admin/outputs/' + bibDesign)).status).toBe(403);
  });
  it('refuse bad input and unknown designs', async () => {
    expect((await owner.post('/api/v1/admin/outputs', { designId: 'nope' })).status).toBe(422);
    expect((await owner.post('/api/v1/admin/outputs', { designId: crypto.randomUUID() })).status).toBe(404);
    expect((await owner.post('/api/v1/admin/outputs', { designId: bibDesign, formats: [] })).status).toBe(422);
  });
});

describe('a single design', () => {
  let run: Json;
  it('makes a PDF and a PNG at once, named by the convention', async () => {
    const res = await start({ designId: bibDesign });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    run = res.json.data;
    expect(run).toMatchObject({ status: 'done', formats: ['pdf', 'png'], counts: { total: 1, ok: 1, pending: 0, failed: 0 } });
    expect(run.name).toMatch(/^[0-9a-f]{8}_Numbers_\d{8}_Output$/);
    expect(run.items[0]).toMatchObject({ row: null, status: 'ok', hasPdf: true, hasPng: true });
  });
  it('gives staff working files: a PDF of the right size and a PNG at 300 dpi', async () => {
    const pdfLink = await owner.request(`/api/v1/admin/outputs/${run.id}/download?item=${run.items[0].id}&kind=pdf`);
    expect(pdfLink.json.data.name).toBe(`${run.name}.pdf`);
    // the link is to S3, not to us, so fetch it directly
    const direct = new Uint8Array(await (await fetch(pdfLink.json.data.url)).arrayBuffer());
    expect(Buffer.from(direct.slice(0, 5)).toString()).toBe('%PDF-');
    expect(Buffer.from(direct).toString('latin1')).toMatch(/\/TrimBox/);
    const pngLink = await owner.request(`/api/v1/admin/outputs/${run.id}/download?item=${run.items[0].id}&kind=png`);
    const png = Buffer.from(await (await fetch(pngLink.json.data.url)).arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    // A5 landscape 210 x 150 mm plus 3 mm bleed each side at 300 dpi
    expect(png.readUInt32BE(16)).toBe(Math.round((216 / 25.4) * 300));
    expect(png.readUInt32BE(20)).toBe(Math.round((156 / 25.4) * 300));
  });
  it('refuses a design that is finished artwork', async () => {
    const artwork = await upload(alice, 'artwork', 'ready.png', 'image/png', PNG);
    const sc = structuredClone(bib.scene);
    sc.elements = [];
    const d = await alice.post('/api/v1/designs', { product: 'numbers', templateId: null, name: 'Supplied', scene: sc, selection, artworkFileId: artwork });
    expect(d.status, JSON.stringify(d.json)).toBe(201);
    designIds.push(d.json.data.id);
    const res = await owner.post('/api/v1/admin/outputs', { designId: d.json.data.id });
    expect(res.status).toBe(400);
    expect(res.json.error.code).toBe('artwork_supplied');
  });
});

describe('a CSV batch', () => {
  let id = '';
  it('is refused when the list lacks a linked column', async () => {
    const wrong = await upload(alice, 'csv', 'wrong.csv', 'text/csv', new TextEncoder().encode('first,second\na,b\n'));
    const res = await owner.post('/api/v1/admin/outputs', { designId: bibDesign, csvFileId: wrong });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.json.error.fields)).toMatch(/column named/);
  });
  it('starts as pending items and is worked off in chunks', async () => {
    const res = await start({ designId: bibDesign, csvFileId: listId });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    id = res.json.data.id;
    expect(res.json.data).toMatchObject({ status: 'running', formats: ['pdf'], hasList: true, counts: { total: 60, pending: 60 } });
    const t0 = Date.now();
    const first = await owner.post(`/api/v1/admin/outputs/${id}/process`);
    expect(first.status).toBe(200);
    expect(first.json.data.counts.pending).toBe(35);
    const second = await owner.post(`/api/v1/admin/outputs/${id}/process`);
    expect(second.json.data.counts.pending).toBe(10);
    const third = await owner.post(`/api/v1/admin/outputs/${id}/process`);
    expect(third.json.data.counts.pending).toBe(0);
    console.log(`60 rows rendered in ${Date.now() - t0} ms in 3 calls`);
    expect(third.json.data.status).toBe('done');
  }, 120_000);
  it('marks the row that does not fit and the row with missing letters, and makes every file', async () => {
    const res = await owner.request(`/api/v1/admin/outputs/${id}`);
    const run = res.json.data;
    expect(run.counts).toMatchObject({ total: 60, failed: 0, attention: 2, ok: 58 });
    const flagged = run.items.filter((i: Json) => i.status === 'attention');
    expect(flagged.map((i: Json) => i.row)).toEqual([9, 19]);
    expect(flagged[0].issue).toMatch(/does not fit/);
    expect(flagged[1].issue).toMatch(/cannot draw/);
    expect(run.items.every((i: Json) => i.hasPdf && !i.hasPng)).toBe(true);
  });
  it('lists items from an offset', async () => {
    const res = await owner.request(`/api/v1/admin/outputs/${id}?offset=55`);
    expect(res.json.data.items.map((i: Json) => i.row)).toEqual([55, 56, 57, 58, 59]);
  });
  it('downloads one ZIP with every file and a manifest', async () => {
    const { res, bytes } = await download(`/api/v1/admin/outputs/${id}/download`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const files = unzipSync(bytes);
    const names = Object.keys(files);
    expect(names).toHaveLength(61);
    const folder = names[0].split('/')[0];
    expect(folder).toMatch(/_Numbers_\d{8}_Output$/);
    expect(names).toContain(`${folder}/${folder}_r0001.pdf`);
    expect(names).toContain(`${folder}/${folder}_r0060.pdf`);
    expect(Buffer.from(files[`${folder}/${folder}_r0001.pdf`].slice(0, 5)).toString()).toBe('%PDF-');
    const manifest = Buffer.from(files[`${folder}/manifest.csv`]).toString();
    expect(manifest.split('\r\n')[0]).toBe('row,status,issue,pdf,png');
    expect(manifest).toMatch(/^10,attention,"[^"]*does not fit/m);
  });
  it('retry changes nothing when nothing failed, and an unknown run is 404', async () => {
    expect((await owner.post(`/api/v1/admin/outputs/${id}/retry`)).json.data.counts).toMatchObject({ failed: 0, pending: 0 });
    expect((await owner.request(`/api/v1/admin/outputs/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await owner.request('/api/v1/admin/outputs/not-a-uuid')).status).toBe(404);
  });
  it('two calls at once never take the same rows', async () => {
    const res = await start({ designId: bibDesign, csvFileId: listId, formats: ['pdf'] });
    const rid = res.json.data.id;
    const [a, b] = await Promise.all([owner.post(`/api/v1/admin/outputs/${rid}/process`), owner.post(`/api/v1/admin/outputs/${rid}/process`)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    const after = (await owner.request(`/api/v1/admin/outputs/${rid}`)).json.data;
    // 50 rows were claimed between them, none twice
    expect(after.counts.pending).toBe(10);
    expect(after.counts.ok + after.counts.attention).toBe(50);
  }, 120_000);
  it('deleting a run removes its files', async () => {
    const created = await start({ designId: bibDesign });
    const rid = created.json.data.id;
    const itemId = created.json.data.items[0].id;
    expect((await owner.request(`/api/v1/admin/outputs/${rid}`, { method: 'DELETE' })).status).toBe(200);
    expect((await owner.request(`/api/v1/admin/outputs/${rid}/download?item=${itemId}&kind=pdf`)).status).toBe(404);
  });
});
