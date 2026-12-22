/**
 * Customer dashboard integration test (section 11). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Profile, orders list, invoices, overview and one-click reorder. Everything it creates is removed.
 */
import { existsSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, tables } from '@/server/db';
import { BASE, Client, type Json } from './client';
import { ADDRESS, buyDesign, deleteOrdersOf, jobId, payCart } from './shop';

if (existsSync('.env')) process.loadEnvFile('.env');

const run = Date.now().toString(36);
const owner = new Client();
const buyer = new Client();
const stranger = new Client();
const visitor = new Client();
let bib: Json;
let buyerId = '';
let strangerId = '';
const designIds: string[] = [];
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

async function saveDesign(name: string, qty = 100) {
  const res = await buyer.post('/api/v1/designs', {
    product: 'numbers',
    templateId: bib.id,
    name,
    scene: structuredClone(bib.scene),
    selection: { ...selection, qty },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  return res.json.data.id as string;
}

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  for (const [c, tag] of [
    [buyer, 'buyer'],
    [stranger, 'stranger'],
  ] as const)
    expect(
      (await c.post('/api/v1/auth/sign-up/email', { name: `Dash ${tag}`, email: `dash-${tag}-${run}@presshouse.test`, password: 'first-password-1' })).status,
    ).toBe(200);
  buyerId = (await buyer.session()).user.id;
  strangerId = (await stranger.session()).user.id;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  for (const id of designIds) await buyer.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  await deleteOrdersOf([buyerId, strangerId]);
  for (const id of [buyerId, strangerId]) if (id) await owner.post('/api/v1/auth/admin/remove-user', { userId: id });
});

describe('profile', () => {
  const body = { name: 'Dash Buyer', phone: '+91 98765-43210', delivery: ADDRESS, gstin: '27ABCDE1234F1Z5' };

  it('needs a session and starts empty', async () => {
    expect((await visitor.request('/api/v1/account/profile')).status).toBe(401);
    expect((await visitor.request('/api/v1/account/overview')).status).toBe(401);
    const res = await buyer.request('/api/v1/account/profile');
    expect(res.json.data).toMatchObject({ name: 'Dash buyer', emailVerified: false, delivery: null, gstin: null, phone: '' });
  });

  it('refuses bad details with field messages', async () => {
    const bad = await buyer.request('/api/v1/account/profile', {
      method: 'PUT',
      body: { ...body, name: 'x', delivery: { ...ADDRESS, pin: '12' }, gstin: 'nope' },
    });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.json.error.fields)).toEqual(expect.arrayContaining(['name', 'delivery.pin', 'gstin']));
    expect((await buyer.request('/api/v1/account/profile', { method: 'PUT', body: { ...body, phone: '123' } })).status).toBe(422);
  });

  it('saves, reads back, and keeps each customer apart', async () => {
    const res = await buyer.request('/api/v1/account/profile', { method: 'PUT', body });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data).toMatchObject({ name: 'Dash Buyer', phone: '9876543210', delivery: ADDRESS, gstin: '27ABCDE1234F1Z5' });
    expect((await stranger.request('/api/v1/account/profile')).json.data).toMatchObject({ delivery: null, gstin: null });
    // clearing the address and GSTIN
    const cleared = await buyer.request('/api/v1/account/profile', { method: 'PUT', body: { name: 'Dash Buyer', delivery: null, gstin: '' } });
    expect(cleared.json.data).toMatchObject({ delivery: null, gstin: null });
  });

  it('is filled in from checkout only when nothing is saved yet', async () => {
    const id = await saveDesign('Profile bib');
    expect((await buyer.post('/api/v1/cart/items', { designId: id })).status).toBe(201);
    await payCart(buyer, { saveAsDefault: true });
    expect((await buyer.request('/api/v1/account/profile')).json.data.delivery).toMatchObject({ name: ADDRESS.name, pin: '411001' });
    // a second checkout with other details does not overwrite what is saved
    expect((await buyer.post('/api/v1/cart/items', { designId: id })).status).toBe(201);
    const cart = await buyer.request('/api/v1/cart');
    const other = { ...ADDRESS, name: 'Someone Else' };
    const started = await buyer.post('/api/v1/checkout', { delivery: other, expectedTotalPaise: cart.json.data.totalPaise, saveAsDefault: true });
    expect(started.status).toBe(200);
    expect((await buyer.request('/api/v1/account/profile')).json.data.delivery.name).toBe(ADDRESS.name);
    await buyer.request(`/api/v1/cart/items/${cart.json.data.items[0].id}`, { method: 'DELETE' });
  });
});

describe('orders, invoices and overview', () => {
  let first: { orderNumber: string; jobNumber: string };
  let second: { orderNumber: string; jobNumber: string };

  beforeAll(async () => {
    first = await buyDesign(buyer, await saveDesign('Dash one', 100));
    second = await buyDesign(buyer, await saveDesign('Dash two', 200));
  }, 60_000);

  it('lists my jobs newest first, never carts, and nobody else’s', async () => {
    // something sits in the cart: it must not show as an order
    const open = await buyer.post('/api/v1/cart/items', { designId: designIds[0] });
    expect(open.status).toBe(201);
    const res = await buyer.request('/api/v1/orders');
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const jobs = res.json.data.jobs as Json[];
    expect(res.json.data).toMatchObject({ page: 1, pageSize: 20, view: 'all' });
    expect(jobs.map((j) => j.jobNumber).slice(0, 2)).toEqual([second.jobNumber, first.jobNumber]);
    expect(jobs.every((j) => j.stage !== 'quote')).toBe(true);
    expect(jobs[0]).toMatchObject({ product: 'Race and event numbers', qty: 200, stage: 'proof', flag: 'none' });
    expect(res.json.data.total).toBe(jobs.length);
    expect((await stranger.request('/api/v1/orders')).json.data).toMatchObject({ jobs: [], total: 0 });
    expect((await visitor.request('/api/v1/orders')).status).toBe(401);
    for (const item of (await buyer.request('/api/v1/cart')).json.data.items) await buyer.request(`/api/v1/cart/items/${item.id}`, { method: 'DELETE' });
  });

  it('filters open and completed, and pages', async () => {
    const id = await jobId(owner, first.jobNumber);
    expect((await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'production', reason: 'Approved by phone' })).status).toBe(200);
    expect((await owner.post(`/api/v1/admin/jobs/${id}/stage`, { to: 'completed' })).status).toBe(200);
    const done = (await buyer.request('/api/v1/orders?view=completed')).json.data.jobs as Json[];
    expect(done.map((j) => j.jobNumber)).toEqual([first.jobNumber]);
    const open = (await buyer.request('/api/v1/orders?view=open')).json.data.jobs as Json[];
    expect(open.map((j) => j.jobNumber)).not.toContain(first.jobNumber);
    expect(open.map((j) => j.jobNumber)).toContain(second.jobNumber);
    expect((await buyer.request('/api/v1/orders?page=2')).json.data.jobs).toEqual([]);
    expect((await buyer.request('/api/v1/orders?view=nope')).status).toBe(422);
    expect((await buyer.request('/api/v1/orders?page=0')).status).toBe(422);
  });

  it('lists my invoices with the numbers and amounts of my orders', async () => {
    const res = await buyer.request('/api/v1/invoices');
    expect(res.status).toBe(200);
    const orders = (res.json.data.invoices as Json[]).map((i) => i.orderNumber);
    expect(orders).toEqual(expect.arrayContaining([first.orderNumber, second.orderNumber]));
    expect(res.json.data.invoices[0].number).toMatch(/^INV-\d{4}$/);
    expect(res.json.data.invoices[0].totalPaise).toBe(res.json.data.invoices[0].subtotalPaise + res.json.data.invoices[0].taxPaise);
    expect((await stranger.request('/api/v1/invoices')).json.data.invoices).toEqual([]);
  });

  it('shows status, the proofs waiting for me and my latest jobs', async () => {
    const res = await buyer.request('/api/v1/account/overview');
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const o = res.json.data;
    expect(o.profile).toMatchObject({ emailVerified: false, hasAddress: true, hasGstin: false });
    expect(o.recent.length).toBeGreaterThanOrEqual(2);
    const waiting = o.activeProofs.map((p: Json) => p.jobNumber);
    expect(waiting).toContain(second.jobNumber);
    expect(waiting).not.toContain(first.jobNumber);
    expect(o.activeProofs.find((p: Json) => p.jobNumber === second.jobNumber)).toMatchObject({ version: 1, versions: 1 });
    // approving takes it off the list
    expect((await buyer.post(`/api/v1/jobs/${second.jobNumber}/proofs/1/decision`, { decision: 'approved' })).status).toBe(200);
    expect((await buyer.request('/api/v1/account/overview')).json.data.activeProofs.map((p: Json) => p.jobNumber)).not.toContain(second.jobNumber);
    expect((await stranger.request('/api/v1/account/overview')).json.data).toMatchObject({ activeProofs: [], recent: [], openJobs: 0 });
  });
});

describe('one-click reorder', () => {
  let job: { orderNumber: string; jobNumber: string };

  it('puts the job back in the cart, priced today, without needing the saved design', async () => {
    const designId = await saveDesign('Reorder me', 150);
    job = await buyDesign(buyer, designId);
    // deleting the saved design must not matter
    expect((await buyer.request(`/api/v1/designs/${designId}`, { method: 'DELETE' })).status).toBe(200);
    const res = await buyer.post(`/api/v1/jobs/${job.jobNumber}/reorder`);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    const cart = res.json.data;
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({ qty: 150, designId: null, suppliedArtwork: false, problem: null });
    // the price is today's price for the same choices
    const was = (await buyer.request(`/api/v1/orders/${job.orderNumber}`)).json.data.items[0].totalPaise;
    expect(cart.items[0].totalPaise).toBe(was);
  });

  it('becomes a new job with its own proof when paid', async () => {
    const again = await payCart(buyer);
    expect(again.jobNumber).not.toBe(job.jobNumber);
    const view = (await buyer.request(`/api/v1/jobs/${again.jobNumber}`)).json.data;
    expect(view).toMatchObject({ stage: 'proof', canDecide: true });
    expect(view.proofs).toHaveLength(1);
    expect(view.proofs[0]).toMatchObject({ version: 1, status: 'pending', source: 'automatic' });
    const staff = (await owner.request(`/api/v1/admin/jobs/${await jobId(owner, again.jobNumber)}`)).json.data;
    expect(staff).toMatchObject({ approved: false, onlineDesign: true });
  });

  it('is only for my own past jobs', async () => {
    expect((await stranger.post(`/api/v1/jobs/${job.jobNumber}/reorder`)).status).toBe(404);
    expect((await visitor.post(`/api/v1/jobs/${job.jobNumber}/reorder`)).status).toBe(401);
    expect((await buyer.post('/api/v1/jobs/PH-99999999/reorder')).status).toBe(404);
    expect((await buyer.post('/api/v1/jobs/nope/reorder')).status).toBe(404);
    // a job still in the cart is not a past job
    const id = await saveDesign('In cart');
    const cart = await buyer.post('/api/v1/cart/items', { designId: id });
    const line = (await db().select({ n: tables.orderItem.jobNumber }).from(tables.orderItem).where(eq(tables.orderItem.id, cart.json.data.items[0].id)))[0];
    expect((await buyer.post(`/api/v1/jobs/${line.n}/reorder`)).status).toBe(404);
    await buyer.request(`/api/v1/cart/items/${cart.json.data.items[0].id}`, { method: 'DELETE' });
  });
});
