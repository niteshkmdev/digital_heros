/**
 * File storage integration test (section 05). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Talks HTTP to the dev server, uploads to the real S3-compatible server with the signed links
 * the API hands out, and downloads again with the signed links. Everything it makes is removed.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const run = Date.now().toString(36);
const otherEmail = `files-other-${run}@presshouse.test`;

// a real 1x1 PNG, and the smallest thing that is honestly a PDF
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const svg = (inner: string) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${inner}</svg>`);

const owner = new Client(); // seeded admin
const alice = new Client(); // seeded customer
const other = new Client(); // a second customer
const made: string[] = []; // file ids to remove at the end
let otherId = '';

type Started = { status: number; json: Json; id: string; url: string; headers: Record<string, string> };

/** Step 1 of the flow: ask for a signed link. */
async function start(client: Client, name: string, size: number, purpose = 'logo', mimeType = ''): Promise<Started> {
  const res = await client.post('/api/v1/files', { purpose, fileName: name, mimeType, sizeBytes: size });
  const id = res.json?.data?.file?.id ?? '';
  if (id) made.push(id);
  return { status: res.status, json: res.json, id, url: res.json?.data?.upload?.url, headers: res.json?.data?.upload?.headers };
}

/** Step 2: send the bytes straight to S3, the way the browser does. */
const put = (s: Started, bytes: Uint8Array, headers = s.headers) => fetch(s.url, { method: 'PUT', headers, body: bytes as BodyInit });

/** All three steps. Returns the confirm answer. */
async function upload(client: Client, name: string, bytes: Uint8Array, purpose = 'logo', mimeType = '') {
  const s = await start(client, name, bytes.byteLength, purpose, mimeType);
  expect(s.status).toBe(201);
  expect((await put(s, bytes)).status).toBe(200);
  return { id: s.id, confirm: await client.post(`/api/v1/files/${s.id}/confirm`) };
}

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  const res = await other.post('/api/v1/auth/sign-up/email', { name: 'Other Member', email: otherEmail, password: 'first-password-1' });
  expect(res.status).toBe(200);
  otherId = (await other.session()).user.id;
});

afterAll(async () => {
  for (const id of made) await alice.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  for (const id of made) await other.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  for (const id of made) await owner.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  if (otherId) await owner.post('/api/v1/auth/admin/remove-user', { userId: otherId });
});

describe('who can start an upload', () => {
  it('needs a session', async () => {
    const res = await new Client().post('/api/v1/files', { purpose: 'logo', fileName: 'a.png', sizeBytes: 5 });
    expect(res.status).toBe(401);
  });

  it('refuses types the purpose does not take', async () => {
    const res = await start(alice, 'run.exe', 100);
    expect(res.status).toBe(422);
    expect(res.json.error.fields.fileName[0]).toMatch(/must be/);
    expect((await start(alice, 'photo.png', 100, 'csv')).status).toBe(422);
  });

  it('refuses oversize and empty files before signing anything', async () => {
    expect((await start(alice, 'big.png', 3 * 1024 * 1024, 'avatar')).status).toBe(422);
    expect((await start(alice, 'empty.png', 0)).status).toBe(422);
  });

  it('refuses purposes only the system uses', async () => {
    for (const purpose of ['output', 'invoice']) {
      const res = await owner.post('/api/v1/files', { purpose, fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10 });
      expect(res.status, purpose).toBe(422); // not even a choice the route accepts
    }
  });

  it('keeps proof uploads to staff', async () => {
    expect((await start(alice, 'p.png', PNG.byteLength, 'proof', 'image/png')).status).toBe(403);
  });

  it('keeps template backgrounds to admins', async () => {
    expect((await start(alice, 'bg.png', PNG.byteLength, 'template_background')).status).toBe(403);
    const adminStart = await start(owner, 'bg.png', PNG.byteLength, 'template_background', 'image/png');
    expect(adminStart.status).toBe(201);
  });
});

describe('upload, confirm and download', () => {
  let fileId = '';

  it('stores a PNG: sign, PUT to S3, confirm, then it is ready', async () => {
    const { id, confirm } = await upload(alice, 'Café Logo (final).PNG', PNG, 'logo', 'image/png');
    fileId = id;
    expect(confirm.status).toBe(200);
    expect(confirm.json.data).toMatchObject({
      status: 'ready',
      name: 'cafe-logo-final.png',
      originalName: 'Café Logo (final).PNG',
      mimeType: 'image/png',
      sizeBytes: PNG.byteLength,
    });
    // the key never leaves the server
    expect(JSON.stringify(confirm.json)).not.toContain('objectKey');
    expect(JSON.stringify(confirm.json)).not.toContain('logo/');
  });

  it('confirming twice is harmless', async () => {
    expect((await alice.post(`/api/v1/files/${fileId}/confirm`)).json.data.status).toBe('ready');
  });

  it('hands the owner a signed link that returns the same bytes', async () => {
    const res = await alice.request(`/api/v1/files/${fileId}/download`);
    expect(res.status).toBe(200);
    const got = await fetch(res.json.data.url);
    expect(got.status).toBe(200);
    expect(got.headers.get('content-disposition')).toMatch(/^attachment; filename="cafe-logo-final.png"/);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(PNG);
  });

  it('shows images inline when asked, but never lets an SVG open in the page', async () => {
    const png = await fetch((await alice.request(`/api/v1/files/${fileId}/download?disposition=inline`)).json.data.url);
    expect(png.headers.get('content-disposition')).toMatch(/^inline/);
    const { id } = await upload(alice, 'shape.svg', svg('<rect width="5" height="5"/>'), 'logo', 'image/svg+xml');
    const link = (await alice.request(`/api/v1/files/${id}/download?disposition=inline`)).json.data.url;
    expect((await fetch(link)).headers.get('content-disposition')).toMatch(/^attachment/);
  });

  it('lets an admin download a customer file', async () => {
    const res = await owner.request(`/api/v1/files/${fileId}/download`);
    expect(res.status).toBe(200);
    expect((await fetch(res.json.data.url)).status).toBe(200);
  });

  it('answers "not found" to another customer, for download, confirm and delete alike', async () => {
    expect((await other.request(`/api/v1/files/${fileId}/download`)).status).toBe(404);
    expect((await other.post(`/api/v1/files/${fileId}/confirm`)).status).toBe(404);
    expect((await other.request(`/api/v1/files/${fileId}`, { method: 'DELETE' })).status).toBe(404);
    // same answer for an id that does not exist, so ids cannot be probed
    expect((await other.request(`/api/v1/files/${crypto.randomUUID()}/download`)).status).toBe(404);
    expect((await other.request('/api/v1/files/not-an-id/download')).status).toBe(404);
  });

  it('refuses a download link to someone not signed in', async () => {
    expect((await new Client().request(`/api/v1/files/${fileId}/download`)).status).toBe(401);
  });
});

describe('a link cannot be bent', () => {
  it('rejects a body of a different size than was announced', async () => {
    const s = await start(alice, 'tiny.png', PNG.byteLength + 50, 'logo', 'image/png');
    // the browser would send the real length, which no longer matches the signature
    const res = await put(s, PNG);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await alice.post(`/api/v1/files/${s.id}/confirm`)).status).toBe(409); // nothing arrived
  });

  it('rejects another content type than was signed', async () => {
    const s = await start(alice, 'wrong-type.png', PNG.byteLength, 'logo', 'image/png');
    const res = await put(s, PNG, { 'content-type': 'text/html' });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('says so when confirm comes before the upload', async () => {
    const s = await start(alice, 'later.png', PNG.byteLength, 'logo', 'image/png');
    const res = await alice.post(`/api/v1/files/${s.id}/confirm`);
    expect(res.status).toBe(409);
    expect(res.json.error.code).toBe('upload_missing');
  });
});

describe('content must match the name', () => {
  it('rejects a PDF renamed to .png, and removes it', async () => {
    const { id, confirm } = await upload(alice, 'sneaky.png', PDF, 'logo', 'image/png');
    expect(confirm.status).toBe(422);
    expect(confirm.json.error.code).toBe('file_rejected');
    expect((await alice.post(`/api/v1/files/${id}/confirm`)).status).toBe(409);
    expect((await alice.request(`/api/v1/files/${id}/download`)).status).toBe(409);
  });

  it('rejects a script renamed to .pdf', async () => {
    const { confirm } = await upload(alice, 'invoice.pdf', new TextEncoder().encode('<script>alert(1)</script>'), 'artwork', 'application/pdf');
    expect(confirm.status).toBe(422);
  });

  it('accepts a real PDF as artwork, and a CSV for data', async () => {
    expect((await upload(alice, 'poster.pdf', PDF, 'artwork', 'application/pdf')).confirm.status).toBe(200);
    expect(
      (await upload(alice, 'riders.csv', new TextEncoder().encode('name,number\nAsha,12\nRavi,13\n'), 'csv', 'application/vnd.ms-excel')).confirm.status,
    ).toBe(200);
  });

  it('rejects an SVG with a script, accepts a clean one', async () => {
    expect((await upload(alice, 'evil.svg', svg('<script>alert(1)</script>'), 'artwork', 'image/svg+xml')).confirm.status).toBe(422);
    expect((await upload(alice, 'evil2.svg', svg('<image href="http://evil.example/x.png"/>'), 'artwork', 'image/svg+xml')).confirm.status).toBe(422);
    expect(
      (await upload(alice, 'good.svg', svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="5" height="5"/>'), 'artwork', 'image/svg+xml'))
        .confirm.status,
    ).toBe(200);
  });
});

describe('delete and limits', () => {
  it('removes the file for good', async () => {
    const { id } = await upload(alice, 'gone.png', PNG, 'logo', 'image/png');
    expect((await alice.request(`/api/v1/files/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await alice.request(`/api/v1/files/${id}/download`)).status).toBe(404);
  });

  it('stops one user from piling up unfinished uploads', async () => {
    const results: number[] = [];
    // other has made nothing pending yet; the cap is 25
    for (let i = 0; i < 26; i++) results.push((await start(other, `p${i}.png`, 10, 'logo', 'image/png')).status);
    expect(results.slice(0, 25).every((s) => s === 201)).toBe(true);
    expect(results[25]).toBe(429);
  });
});
