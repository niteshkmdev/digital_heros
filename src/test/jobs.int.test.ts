/**
 * Orders and proofs integration test (section 10). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Paid jobs, automatic proofs, customer decisions, staff proofs, stage moves, flags and permissions.
 * Everything it creates is removed.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';
import { buyDesign, deleteOrdersOf, jobId } from './shop';

if (existsSync('.env')) process.loadEnvFile('.env');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n');

const run = Date.now().toString(36);
const owner = new Client();
const alice = new Client();
const stranger = new Client();
const visitor = new Client();
const fileIds: { client: Client; id: string }[] = [];
const designIds: string[] = [];
let bib: Json;
let aliceId = '';
let strangerId = '';
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

async function upload(client: Client, purpose: string, name: string, mime: string, bytes: Uint8Array) {
  const s = await client.post('/api/v1/files', { purpose, fileName: name, mimeType: mime, sizeBytes: bytes.byteLength });
  expect(s.status, JSON.stringify(s.json)).toBe(201);
  fileIds.push({ client, id: s.json.data.file.id });
  expect((await fetch(s.json.data.upload.url, { method: 'PUT', headers: s.json.data.upload.headers, body: bytes as BodyInit })).status).toBe(200);
  expect((await client.post(`/api/v1/files/${s.json.data.file.id}/confirm`)).status).toBe(200);
  return s.json.data.file.id as string;
}

/** Saves a design for alice and pays for it. Returns the job's number and staff id. */
async function newJob(change: (d: Json) => void = () => undefined) {
  const d = {
    product: 'numbers',
    templateId: bib.id,
    name: `Jobs test ${designIds.length}`,
    scene: structuredClone(bib.scene),
    selection: structuredClone(selection),
  };
  change(d);
  const res = await alice.post('/api/v1/designs', d);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  const { jobNumber } = await buyDesign(alice, res.json.data.id);
  return { jobNumber, id: await jobId(owner, jobNumber) };
}

const customerJob = (n: string, c = alice) => c.request(`/api/v1/jobs/${n}`);
const decide = (n: string, version: number, body: Json, c = alice) => c.post(`/api/v1/jobs/${n}/proofs/${version}/decision`, body);

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  expect(
    (await stranger.post('/api/v1/auth/sign-up/email', { name: 'Jobs Stranger', email: `jobs-${run}@presshouse.test`, password: 'first-password-1' })).status,
  ).toBe(200);
  aliceId = (await alice.session()).user.id;
  strangerId = (await stranger.session()).user.id;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  for (const id of designIds) await alice.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  await deleteOrdersOf([aliceId, strangerId]);
  for (const { client, id } of fileIds) await client.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  if (strangerId) await owner.post('/api/v1/auth/admin/remove-user', { userId: strangerId });
});

describe('the automatic proof', () => {
  let job: { jobNumber: string; id: string };
  it('is made when an online design is paid, and the job waits at the proof stage', async () => {
    job = await newJob();
    expect(job.jobNumber).toMatch(/^PH-\d+$/);
    const res = await customerJob(job.jobNumber);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const data = res.json.data;
    expect(data).toMatchObject({ stage: 'proof', flag: 'none', canDecide: true });
    expect(data.proofs).toHaveLength(1);
    expect(data.proofs[0]).toMatchObject({ version: 1, status: 'pending', source: 'automatic' });
    const png = Buffer.from(await (await fetch(data.proofs[0].file.url)).arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
  });
  it('shows on the order page as stage and job number', async () => {
    const order = (await alice.request(`/api/v1/orders/${(await owner.request(`/api/v1/admin/jobs/${job.id}`)).json.data.orderNumber}`)).json.data;
    expect(order.items[0]).toMatchObject({ jobNumber: job.jobNumber, stage: 'proof', flag: 'none' });
  });
  it('is hidden from other customers and from visitors', async () => {
    expect((await customerJob(job.jobNumber, stranger)).status).toBe(404);
    expect((await customerJob(job.jobNumber, visitor)).status).toBe(401);
    expect((await customerJob('PH-99999999', alice)).status).toBe(404);
    expect((await customerJob('not-a-job', alice)).status).toBe(404);
    expect((await decide(job.jobNumber, 1, { decision: 'approved' }, stranger)).status).toBe(404);
  });
  it('can be downloaded by its owner only', async () => {
    const proofFile = (await customerJob(job.jobNumber)).json.data.proofs[0].file;
    expect((await alice.request(`/api/v1/files/${proofFile.id}/download`)).status).toBe(200);
    expect((await stranger.request(`/api/v1/files/${proofFile.id}/download`)).status).toBe(404);
  });
});

describe('customer decisions', () => {
  it('approving moves the job to production and locks in the proof', async () => {
    const { jobNumber, id } = await newJob();
    const res = await decide(jobNumber, 1, { decision: 'approved' });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data).toMatchObject({ stage: 'production', canDecide: false });
    expect(res.json.data.proofs[0]).toMatchObject({ status: 'approved' });
    expect(res.json.data.proofs[0].decisions[0]).toMatchObject({ decision: 'approved' });
    const staff = (await owner.request(`/api/v1/admin/jobs/${id}`)).json.data;
    expect(staff).toMatchObject({ stage: 'production', approved: true, onlineDesign: true });
    expect(staff.events.at(-1)).toMatchObject({ to: 'production', forced: false });
    // a second decision is refused
    const again = await decide(jobNumber, 1, { decision: 'approved' });
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe('proof_not_current');
  });

  it('asking for changes needs a message and sends the job back to artwork', async () => {
    const { jobNumber } = await newJob();
    expect((await decide(jobNumber, 1, { decision: 'changes_requested' })).status).toBe(422);
    expect((await decide(jobNumber, 1, { decision: 'nonsense' })).status).toBe(422);
    expect((await decide(jobNumber, 7, { decision: 'approved' })).status).toBe(404);
    const res = await decide(jobNumber, 1, { decision: 'changes_requested', message: 'Make the number bigger' });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data).toMatchObject({ stage: 'artwork', canDecide: false });
    expect(res.json.data.proofs[0]).toMatchObject({ status: 'changes_requested' });
    expect(res.json.data.proofs[0].decisions[0]).toMatchObject({ decision: 'changes_requested', message: 'Make the number bigger' });
  });
});

describe('a staff proof', () => {
  it('replaces the old version, and only the newest version can be decided on', async () => {
    const { jobNumber, id } = await newJob();
    await decide(jobNumber, 1, { decision: 'changes_requested', message: 'Different colour please' });

    // staff upload the new proof the way the browser does, then register it
    const fileId = await upload(owner, 'proof', 'proof-v2.png', 'image/png', PNG);
    // customers cannot upload proofs
    const sneaky = await alice.post('/api/v1/files', { purpose: 'proof', fileName: 'p.png', mimeType: 'image/png', sizeBytes: PNG.byteLength });
    expect(sneaky.status).toBe(403);
    expect((await alice.post(`/api/v1/admin/jobs/${id}/proofs`, { fileId })).status).toBe(403);

    const reg = await owner.post(`/api/v1/admin/jobs/${id}/proofs`, { fileId, note: 'Colour changed' });
    expect(reg.status, JSON.stringify(reg.json)).toBe(201);
    const view = (await customerJob(jobNumber)).json.data;
    expect(view).toMatchObject({ stage: 'proof', canDecide: true });
    expect(view.proofs.map((p: Json) => [p.version, p.status, p.source])).toEqual([
      [1, 'superseded', 'automatic'],
      [2, 'pending', 'staff'],
    ]);
    expect(view.proofs[1].note).toBe('Colour changed');

    // the old version cannot be decided on any more
    const old = await decide(jobNumber, 1, { decision: 'approved' });
    expect(old.status).toBe(409);
    expect(old.json.error.code).toBe('proof_not_current');
    expect((await decide(jobNumber, 2, { decision: 'approved' })).json.data.stage).toBe('production');

    // the same file cannot be registered twice
    expect((await owner.post(`/api/v1/admin/jobs/${id}/proofs`, { fileId })).status).toBeGreaterThanOrEqual(400);
  });

  it('makes a new automatic proof on request', async () => {
    const { jobNumber, id } = await newJob();
    await decide(jobNumber, 1, { decision: 'changes_requested', message: 'One more try' });
    const res = await owner.post(`/api/v1/admin/jobs/${id}/proofs/auto`);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect((await customerJob(jobNumber)).json.data.proofs).toHaveLength(2);
  });
});

describe('a list job', () => {
  it('gets a labelled sample sheet', async () => {
    const lines = ['name,number,event'];
    for (let i = 1; i <= 30; i++) lines.push(`Rider ${i},${1000 + i},Trail 2026`);
    const csv = await upload(alice, 'csv', 'riders.csv', 'text/csv', new TextEncoder().encode(lines.join('\n')));
    const { jobNumber } = await newJob((d) => (d.selection.options.riders = csv));
    const view = (await customerJob(jobNumber)).json.data;
    expect(view.stage).toBe('proof');
    expect(view.proofs[0].note).toMatch(/Sample of 6 of 30 rows/);
  }, 60_000);
});

describe('supplied artwork', () => {
  it('waits at the artwork stage for staff, who can fetch the file', async () => {
    const art = await upload(alice, 'artwork', 'poster.pdf', 'application/pdf', PDF);
    const { jobNumber, id } = await newJob((d) => {
      d.scene.elements = [];
      d.templateId = null;
      d.scene.background = { colour: '#FFFFFF' }; // a canvas without a template has no template art
      d.artworkFileId = art;
    });
    expect(await customerJob(jobNumber).then((r) => r.json.data)).toMatchObject({ stage: 'artwork', proofs: [], canDecide: false });
    const staff = (await owner.request(`/api/v1/admin/jobs/${id}`)).json.data;
    expect(staff).toMatchObject({ suppliedArtwork: true, onlineDesign: false });
    const link = await owner.request(`/api/v1/admin/jobs/${id}/artwork`);
    expect(link.status, JSON.stringify(link.json)).toBe(200);
    expect(link.json.data.url).toMatch(/^https?:/);
    expect((await alice.request(`/api/v1/admin/jobs/${id}/artwork`)).status).toBe(403);
    // no automatic proof from a PDF we cannot draw
    expect((await owner.post(`/api/v1/admin/jobs/${id}/proofs/auto`)).status).toBe(400);
    // production files are not made for supplied artwork
    const out = await owner.post('/api/v1/admin/outputs', { itemId: id });
    expect(out.status).toBe(400);
    expect(out.json.error.code).toBe('artwork_supplied');
    // staff upload a proof and the customer approves it
    const proof = await upload(owner, 'proof', 'proof.png', 'image/png', PNG);
    expect((await owner.post(`/api/v1/admin/jobs/${id}/proofs`, { fileId: proof })).status).toBe(201);
    expect((await decide(jobNumber, 1, { decision: 'approved' })).json.data.stage).toBe('production');
    const out2 = await owner.post('/api/v1/admin/outputs', { itemId: id });
    expect(out2.status).toBe(400);
    expect(out2.json.error.code).toBe('artwork_supplied');
  });
});

describe('staff stage moves', () => {
  it('make the normal moves freely and force the others with a reason', async () => {
    const { jobNumber, id } = await newJob();
    const move = (to: string, reason?: string) => owner.post(`/api/v1/admin/jobs/${id}/stage`, { to, ...(reason ? { reason } : {}) });
    // same stage and quote are not moves
    expect((await move('proof')).status).toBe(400);
    expect((await move('quote')).status).toBe(400);
    // proof → production skips the customer: forced, needs a reason
    expect((await move('production')).status).toBe(422);
    const forced = await move('production', 'Customer approved by phone');
    expect(forced.status, JSON.stringify(forced.json)).toBe(200);
    expect(forced.json.data).toMatchObject({ stage: 'production', approved: true });
    expect(forced.json.data.events.at(-1)).toMatchObject({ to: 'production', forced: true, reason: 'Customer approved by phone' });
    expect(forced.json.data.proofs[0].decisions.at(-1)).toMatchObject({ decision: 'forced_approval' });
    // production → completed is a normal move
    expect((await move('completed')).json.data.stage).toBe('completed');
    // the customer sees the stage
    expect((await customerJob(jobNumber)).json.data.stage).toBe('completed');
    // customers cannot move jobs
    expect((await alice.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'proof' })).status).toBe(403);
  });

  it('refuse production without any proof', async () => {
    const art = await upload(alice, 'artwork', 'poster2.pdf', 'application/pdf', PDF);
    const { id } = await newJob((d) => {
      d.scene.elements = [];
      d.templateId = null;
      d.scene.background = { colour: '#FFFFFF' }; // a canvas without a template has no template art
      d.artworkFileId = art;
    });
    const res = await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'production', reason: 'Skip it' });
    expect(res.status).toBe(422);
    expect(res.json.error.code).toBe('no_proof');
  });

  it('moves order → artwork freely', async () => {
    // a paid job never rests at order for long, so use a forced move back to it first
    const { id } = await newJob();
    const back = await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'order', reason: 'Sent back to start' });
    expect(back.status, JSON.stringify(back.json)).toBe(200);
    const next = await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'artwork' });
    expect(next.status).toBe(200);
    expect(next.json.data.events.at(-1)).toMatchObject({ to: 'artwork', forced: false });
  });
});

describe('hold and cancel', () => {
  it('block decisions and moves, need reasons, and can be undone', async () => {
    const { jobNumber, id } = await newJob();
    const flag = (f: string, reason?: string) => owner.post(`/api/v1/admin/jobs/${id}/flag`, { flag: f, ...(reason ? { reason } : {}) });
    expect((await flag('on_hold')).status).toBe(422);
    expect((await flag('none')).status).toBe(400);
    const held = await flag('on_hold', 'Waiting for payment check');
    expect(held.status, JSON.stringify(held.json)).toBe(200);
    expect(held.json.data.flag).toBe('on_hold');
    const view = (await customerJob(jobNumber)).json.data;
    expect(view).toMatchObject({ flag: 'on_hold', canDecide: false });
    const blocked = await decide(jobNumber, 1, { decision: 'approved' });
    expect(blocked.status).toBe(409);
    expect(blocked.json.error.code).toBe('job_not_open');
    expect((await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'production', reason: 'Because' })).status).toBe(409);
    // releasing a hold needs no reason
    expect((await flag('none')).json.data.flag).toBe('none');
    // cancel, then reopen with a reason
    expect((await flag('cancelled', 'Customer asked to cancel')).json.data.flag).toBe('cancelled');
    expect((await flag('none')).status).toBe(422);
    expect((await flag('none', 'Customer changed their mind')).json.data.flag).toBe('none');
    // customers cannot hold or cancel
    expect((await alice.post(`/api/v1/admin/jobs/${id}/flag`, { flag: 'cancelled', reason: 'Nope' })).status).toBe(403);
    // and a cancelled job gets no production files
    await flag('cancelled', 'Cancelled again');
    expect((await owner.post('/api/v1/admin/outputs', { itemId: id })).status).toBeGreaterThanOrEqual(400);
  });
});

describe('the staff list', () => {
  it('filters by stage, flag and search, and is for staff only', async () => {
    const { jobNumber, id } = await newJob();
    const list = await owner.request(`/api/v1/admin/jobs?q=${jobNumber}`);
    expect(list.status).toBe(200);
    expect(list.json.data).toMatchObject({ total: 1, page: 1, pageSize: 25 });
    expect(list.json.data.jobs[0]).toMatchObject({ id, jobNumber, stage: 'proof', flag: 'none', approved: false });
    const byStage = await owner.request(`/api/v1/admin/jobs?stage=proof&q=${jobNumber}`);
    expect(byStage.json.data.jobs).toHaveLength(1);
    expect((await owner.request(`/api/v1/admin/jobs?stage=completed&q=${jobNumber}`)).json.data.jobs).toHaveLength(0);
    expect((await owner.request('/api/v1/admin/jobs?stage=bogus')).status).toBe(422);
    expect((await owner.request(`/api/v1/admin/jobs/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await owner.request('/api/v1/admin/jobs/not-a-uuid')).status).toBe(404);
    expect((await alice.request('/api/v1/admin/jobs')).status).toBe(403);
    expect((await visitor.request('/api/v1/admin/jobs')).status).toBe(401);
    expect((await alice.request(`/api/v1/admin/jobs/${id}`)).status).toBe(403);
  });

  it('filters by customer, product, date and whether files are unlocked, and pages', async () => {
    const { jobNumber } = await newJob();
    const get = async (qs: string) => (await owner.request(`/api/v1/admin/jobs?${qs}`)).json.data;
    const me = (await alice.session()).user.email;
    expect((await get(`customer=${encodeURIComponent(me)}&q=${jobNumber}`)).total).toBe(1);
    expect((await get(`customer=nobody-here-${run}&q=${jobNumber}`)).total).toBe(0);
    expect((await get(`product=numbers&q=${jobNumber}`)).total).toBe(1);
    expect((await get(`product=stamps&q=${jobNumber}`)).total).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    expect((await get(`from=${today}&to=${today}&q=${jobNumber}`)).total).toBe(1);
    expect((await get(`from=2020-01-01&to=2020-01-02&q=${jobNumber}`)).total).toBe(0);
    expect((await get(`unlocked=no&q=${jobNumber}`)).total).toBe(1);
    expect((await get(`unlocked=yes&q=${jobNumber}`)).total).toBe(0);
    expect((await owner.request('/api/v1/admin/jobs?from=yesterday')).status).toBe(422);
    const paged = await get(`customer=${encodeURIComponent(me)}&pageSize=2&page=1`);
    expect(paged.jobs.length).toBeLessThanOrEqual(2);
    expect(paged.total).toBeGreaterThanOrEqual(1);
    expect((await owner.request('/api/v1/admin/jobs?pageSize=1000')).status).toBe(422);
  });
});
