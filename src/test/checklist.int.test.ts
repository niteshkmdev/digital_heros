/**
 * PRD section 16 testing checklist, walked end to end, plus the section 15 security behaviour.
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Item 9 (mobile and desktop layout) is a browser check, recorded in Plans/15-PRD-Checklist.md.
 * It makes its own customer and removes everything it creates.
 */
import { existsSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hit } from '@/server/api/rate-limit';
import { db, tables } from '@/server/db';
import { signWebhook } from '@/server/payments/gateway';
import { BASE, Client, type Json } from './client';
import { buyDesign, deleteOrdersOf, jobId, ADDRESS } from './shop';

if (existsSync('.env')) process.loadEnvFile('.env');
const MAILPIT = process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025';
const run = Date.now().toString(36);
const email = `checklist-${run}@presshouse.test`;
const password = 'first-password-1';

const owner = new Client();
const me = new Client();
const visitor = new Client();
let myId = '';
let bib: Json;
let business: Json;
const designIds: string[] = [];
const runIds: string[] = [];
const fileIds: string[] = [];
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

const quote = (qty: number) => visitor.post('/api/v1/quote', { product: 'numbers', selection: { ...selection, qty } });
const design = (name: string, scene: Json, options: Json = {}) =>
  me.post('/api/v1/designs', {
    product: 'numbers',
    templateId: bib.id,
    name,
    scene,
    selection: { ...selection, options: { ...selection.options, ...options } },
  });
async function saved(name: string, options: Json = {}) {
  const res = await design(name, structuredClone(bib.scene), options);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  return res.json.data.id as string;
}
async function uploadCsv(rows: number) {
  const lines = ['name,number,event'];
  for (let i = 1; i <= rows; i++) lines.push(`Rider ${i},${i},Trail 2026`);
  const bytes = new TextEncoder().encode(lines.join('\n'));
  const s = await me.post('/api/v1/files', { purpose: 'csv', fileName: `riders-${rows}.csv`, mimeType: 'text/csv', sizeBytes: bytes.byteLength });
  expect(s.status, JSON.stringify(s.json)).toBe(201);
  fileIds.push(s.json.data.file.id);
  expect((await fetch(s.json.data.upload.url, { method: 'PUT', headers: s.json.data.upload.headers, body: bytes })).status).toBe(200);
  expect((await me.post(`/api/v1/files/${s.json.data.file.id}/confirm`)).status).toBe(200);
  return s.json.data.file.id as string;
}
async function webhook(event: string, entity: Json, eventId: string) {
  const body = JSON.stringify({ event, payload: { payment: { entity } } });
  const res = await fetch(`${BASE}/api/v1/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': signWebhook(body, 'simulated-webhook-secret'),
      'x-razorpay-event-id': eventId,
    },
    body,
  });
  return { status: res.status, json: (await res.json()) as Json };
}
const mails = async (to: string, subject: string) =>
  (
    ((await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages?: { Subject: string }[] }).messages ?? []
  ).filter((m) => m.Subject.includes(subject)).length;
const saveBusiness = (supportEmail: string) =>
  owner.request('/api/v1/admin/settings/business', {
    method: 'PUT',
    body: { name: business.name, gstin: business.gstin ?? '', invoiceAddress: business.invoiceAddress, supportEmail },
  });

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  business = (await owner.request('/api/v1/admin/settings/business')).json.data;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  if (business) await saveBusiness(business.supportEmail);
  for (const id of runIds) await owner.request(`/api/v1/admin/outputs/${id}`, { method: 'DELETE' });
  for (const id of designIds) await me.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  await deleteOrdersOf([myId]);
  for (const id of fileIds) await me.request(`/api/v1/files/${id}`, { method: 'DELETE' });
  if (myId) await owner.post('/api/v1/auth/admin/remove-user', { userId: myId });
});

describe('1 signup and login', () => {
  it('creates an account, signs out, refuses a wrong password and signs in again', async () => {
    expect((await me.post('/api/v1/auth/sign-up/email', { name: 'Check List', email, password })).status).toBe(200);
    myId = (await me.session()).user.id;
    await me.post('/api/v1/auth/sign-out');
    expect(await me.session()).toBeNull();
    expect((await me.signIn(email, 'wrong-password')).status).toBe(401);
    expect((await me.signIn(email, password)).status).toBe(200);
  });
});

describe('2 and 3 live pricing and volume discounts', () => {
  it('prices on the server and refuses a choice the product does not have', async () => {
    expect((await quote(100)).json.data.quote.totalPaise).toBeGreaterThan(0);
    const bad = await visitor.post('/api/v1/quote', { product: 'numbers', selection: { ...selection, options: { material: 'gold' } } });
    expect(bad.status).toBe(422);
  });
  it('charges less per unit for a bigger quantity', async () => {
    const small = (await quote(10)).json.data.quote.totalPaise / 10;
    const large = (await quote(1000)).json.data.quote.totalPaise / 1000;
    expect(large).toBeLessThan(small);
  });
});

describe('4 designer print-area limits', () => {
  it('will not save an element outside the safe area', async () => {
    const scene = structuredClone(bib.scene);
    scene.elements[0].xMm = -scene.widthMm;
    expect((await design('Outside', scene)).status).toBe(422);
  });
});

describe('5 to 8 proof gate, print files, reorder and the admin pipeline', () => {
  let job = '';
  let number = '';
  it('keeps print files locked until the customer approves the proof', async () => {
    const riders = await uploadCsv(3);
    number = (await buyDesign(me, await saved('Checklist list', { riders }))).jobNumber;
    job = await jobId(owner, number);
    const early = await owner.post('/api/v1/admin/outputs', { itemId: job });
    expect(early.status).toBeGreaterThanOrEqual(400);
    expect((await me.post(`/api/v1/jobs/${number}/proofs/1/decision`, { decision: 'approved' })).status).toBe(200);
  }, 60_000);

  it('merges the list into one print file per row, delivered as a ZIP to staff only', async () => {
    let out = (await owner.post('/api/v1/admin/outputs', { itemId: job })).json.data;
    runIds.push(out.id);
    while (out.counts.pending > 0) out = (await owner.post(`/api/v1/admin/outputs/${out.id}/process`, {})).json.data;
    expect(out.counts.total).toBe(3);
    expect(out.zipParts).toBe(1);
    const path = `${BASE}/api/v1/admin/outputs/${out.id}/download`;
    const res = await fetch(path, { headers: { origin: BASE, cookie: [...owner.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } });
    const names = Object.keys(unzipSync(new Uint8Array(await res.arrayBuffer())));
    expect(names.filter((n) => n.endsWith('.pdf'))).toHaveLength(3);
    expect((await me.request(`/api/v1/admin/outputs/${out.id}/download`)).status).toBe(403);
  }, 120_000);

  it('moves the job to completed and lets the customer reorder it', async () => {
    const done = await owner.post(`/api/v1/admin/jobs/${job}/stage`, { to: 'completed' });
    expect(done.status, JSON.stringify(done.json)).toBe(200);
    expect((await me.post(`/api/v1/jobs/${number}/reorder`)).status).toBe(201);
    const cart = (await me.request('/api/v1/cart')).json.data;
    expect(cart.items).toHaveLength(1);
    await me.request(`/api/v1/cart/items/${cart.items[0].id}`, { method: 'DELETE' });
  });
});

describe('10 errors and edge cases', () => {
  it('answers with a clear error shape', async () => {
    expect((await visitor.request('/api/v1/orders')).status).toBe(401);
    expect((await me.request('/api/v1/admin/dashboard')).status).toBe(403);
    expect((await me.request('/api/v1/orders/PH-0')).status).toBe(404);
    const bad = await me.post('/api/v1/designs', {});
    expect(bad.status).toBe(422);
    expect(bad.json.error.fields).toBeTruthy();
  });
  it('refuses a list longer than one job can print, before payment', async () => {
    const riders = await uploadCsv(5001);
    const res = await me.post('/api/v1/cart/items', { designId: await saved('Too long', { riders }) });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.json.error)).toContain('5001 rows');
  }, 60_000);
});

describe('security (section 15)', () => {
  it('sends a content security policy', async () => {
    const policy = (await fetch(`${BASE}/`)).headers.get('content-security-policy');
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain('https://checkout.razorpay.com');
  });
  it('counts requests in the database and blocks the one over the limit', async () => {
    const limit = { name: `test-${run}`, max: 2, seconds: 60 };
    expect((await hit(limit, 'a')).ok).toBe(true);
    expect((await hit(limit, 'a')).ok).toBe(true);
    const third = await hit(limit, 'a');
    expect(third.ok).toBe(false);
    expect(third.retryAfter).toBeGreaterThan(0);
    expect((await hit(limit, 'b')).ok).toBe(true);
  });
  it('runs cleanup only with the secret', async () => {
    const call = (auth: string) => fetch(`${BASE}/api/v1/cron/cleanup`, { headers: { authorization: auth } });
    expect((await call('Bearer wrong')).status).toBe(401);
    expect((await call(`Bearer ${process.env.CRON_SECRET}`)).status).toBe(200);
  });
  it('lets Razorpay retry an event whose handling failed', async () => {
    // a payment id that already paid another order breaks the unique rule, so saving fails half way
    const [used] = await db().select({ id: tables.payment.providerPaymentId }).from(tables.payment).where(eq(tables.payment.status, 'captured')).limit(1);
    expect((await me.post('/api/v1/cart/items', { designId: await saved('Retry') })).status).toBe(201);
    const total = (await me.request('/api/v1/cart')).json.data.totalPaise;
    const gateway = (await me.post('/api/v1/checkout', { delivery: ADDRESS, expectedTotalPaise: total })).json.data.gateway;
    const entity = { id: used.id, order_id: gateway.orderId, amount: gateway.amountPaise, currency: 'INR' };
    expect((await webhook('payment.captured', entity, `evt_retry_${run}`)).status).toBe(500);
    expect((await webhook('payment.captured', entity, `evt_retry_${run}`)).status).toBe(500); // not taken for a duplicate
    const fixed = await webhook('payment.captured', { ...entity, id: `pay_retry_${run}` }, `evt_retry_${run}`);
    expect(fixed.json.data).toEqual({ received: true, duplicate: false });
  }, 60_000);

  it('tells staff once when the money does not match the order, and shows it on the dashboard', async () => {
    const support = `support-${run}@presshouse.test`;
    expect((await saveBusiness(support)).status).toBe(200);
    expect((await me.post('/api/v1/cart/items', { designId: await saved('Mismatch') })).status).toBe(201);
    const total = (await me.request('/api/v1/cart')).json.data.totalPaise;
    const gateway = (await me.post('/api/v1/checkout', { delivery: ADDRESS, expectedTotalPaise: total })).json.data.gateway;
    const entity = { id: `pay_short_${run}`, order_id: gateway.orderId, amount: gateway.amountPaise - 100, currency: 'INR' };
    expect((await webhook('payment.captured', entity, `evt_short1_${run}`)).status).toBe(200);
    expect((await webhook('payment.failed', entity, `evt_failed_${run}`)).status).toBe(200);
    expect((await webhook('order.paid', entity, `evt_short2_${run}`)).status).toBe(200);
    const list = (await owner.request('/api/v1/admin/dashboard')).json.data.mismatches as Json[];
    expect(list.find((m) => m.reference === gateway.orderId)).toMatchObject({ expectedPaise: total, receivedPaise: total - 100 });
    for (let i = 0; i < 20 && (await mails(support, 'Payment mismatch')) === 0; i++) await new Promise((r) => setTimeout(r, 250));
    expect(await mails(support, 'Payment mismatch')).toBe(1);
  }, 60_000);
});
