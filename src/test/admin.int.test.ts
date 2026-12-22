/**
 * Admin console integration test (section 12): dashboard, users list, settings, reports and profile.
 * Runs against the real stack (npm run dev in another terminal). Everything it creates is removed.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';
import { buyDesign, deleteOrdersOf, jobId } from './shop';

if (existsSync('.env')) process.loadEnvFile('.env');

const run = Date.now().toString(36);
const owner = new Client();
const buyer = new Client();
const visitor = new Client();
let bib: Json;
let buyerId = '';
const designIds: string[] = [];
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect(
    (await buyer.post('/api/v1/auth/sign-up/email', { name: 'Admin Test Buyer', email: `admintest-${run}@presshouse.test`, password: 'first-password-1' }))
      .status,
  ).toBe(200);
  buyerId = (await buyer.session()).user.id;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  for (const id of designIds) await buyer.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  await deleteOrdersOf([buyerId]);
  if (buyerId) await owner.post('/api/v1/auth/admin/remove-user', { userId: buyerId });
});

async function buy(qty = 100) {
  const res = await buyer.post('/api/v1/designs', {
    product: 'numbers',
    templateId: bib.id,
    name: `Admin test ${designIds.length}`,
    scene: structuredClone(bib.scene),
    selection: { ...selection, qty },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  return buyDesign(buyer, res.json.data.id);
}

describe('permissions', () => {
  const routes = [
    '/api/v1/admin/dashboard',
    '/api/v1/admin/users',
    '/api/v1/admin/settings/business',
    '/api/v1/admin/settings/lists',
    '/api/v1/admin/reports',
    '/api/v1/admin/reports/xero',
    '/api/v1/admin/profile',
  ];
  it('keep every console read away from visitors and customers', async () => {
    for (const r of routes) {
      expect((await visitor.request(r)).status, r).toBe(401);
      expect((await buyer.request(r)).status, r).toBe(403);
      expect((await owner.request(r)).status, r).toBe(200);
    }
  });
});

describe('dashboard', () => {
  it('counts jobs by stage and lists the work waiting', async () => {
    const before = (await owner.request('/api/v1/admin/dashboard')).json.data;
    const { jobNumber } = await buy();
    const after = (await owner.request('/api/v1/admin/dashboard')).json.data;
    expect(after.byStage.proof ?? 0).toBe((before.byStage.proof ?? 0) + 1);
    expect(after.latest[0]).toMatchObject({ jobNumber, customer: 'Admin Test Buyer', stage: 'proof' });
    // approving moves it to "ready to print": production with no files made yet
    expect((await buyer.post(`/api/v1/jobs/${jobNumber}/proofs/1/decision`, { decision: 'approved' })).status).toBe(200);
    const ready = (await owner.request('/api/v1/admin/dashboard')).json.data.ready.map((j: Json) => j.jobNumber);
    expect(ready).toContain(jobNumber);
    // making files takes it off the list
    const id = await jobId(owner, jobNumber);
    const made = await owner.post('/api/v1/admin/outputs', { itemId: id });
    expect(made.status).toBe(201);
    expect((await owner.request('/api/v1/admin/dashboard')).json.data.ready.map((j: Json) => j.jobNumber)).not.toContain(jobNumber);
    await owner.request(`/api/v1/admin/outputs/${made.json.data.id}`, { method: 'DELETE' });
  });

  it('shows the job runs on the staff job read', async () => {
    const { jobNumber } = await buy();
    const id = await jobId(owner, jobNumber);
    const job = (await owner.request(`/api/v1/admin/jobs/${id}`)).json.data;
    expect(job).toMatchObject({ runIds: [], list: null, onlineDesign: true, approved: false });
    expect(job.placedAt).toMatch(/^\d{4}-/);
  });
});

describe('users', () => {
  it('lists people with order counts and filters them', async () => {
    await buy();
    const all = (await owner.request(`/api/v1/admin/users?q=admintest-${run}`)).json.data;
    expect(all).toMatchObject({ total: 1, page: 1, pageSize: 25 });
    expect(all.users[0]).toMatchObject({ email: `admintest-${run}@presshouse.test`, role: 'member', banned: false, isOwner: false });
    expect(all.users[0].orders).toBeGreaterThanOrEqual(1);
    const staff = (await owner.request('/api/v1/admin/users?role=admin')).json.data.users;
    expect(staff.length).toBeGreaterThanOrEqual(1);
    expect(staff.every((u: Json) => u.role === 'admin')).toBe(true);
    expect(staff[0].isOwner).toBe(true); // the owner is listed first
    expect((await owner.request(`/api/v1/admin/users?status=disabled&q=admintest-${run}`)).json.data.total).toBe(0);
    expect((await owner.request('/api/v1/admin/users?role=nope')).status).toBe(422);
    expect((await owner.request('/api/v1/admin/users?pageSize=500')).status).toBe(422);
  });

  it('shows a disabled person as disabled', async () => {
    expect((await owner.post('/api/v1/auth/admin/ban-user', { userId: buyerId, banReason: 'test' })).status).toBe(200);
    expect((await owner.request(`/api/v1/admin/users?status=disabled&q=admintest-${run}`)).json.data.total).toBe(1);
    expect((await owner.post('/api/v1/auth/admin/unban-user', { userId: buyerId })).status).toBe(200);
    // banning ends the person's sessions, so they sign in again
    expect((await buyer.signIn(`admintest-${run}@presshouse.test`, 'first-password-1')).status).toBe(200);
    expect((await owner.request(`/api/v1/admin/users?status=active&q=admintest-${run}`)).json.data.total).toBe(1);
  });
});

describe('settings', () => {
  it('saves business details and reads them back, with field messages for bad input', async () => {
    const before = (await owner.request('/api/v1/admin/settings/business')).json.data;
    try {
      const bad = await owner.request('/api/v1/admin/settings/business', { method: 'PUT', body: { name: '', supportEmail: 'nope', gstin: 'x' } });
      expect(bad.status).toBe(422);
      expect(Object.keys(bad.json.error.fields)).toEqual(expect.arrayContaining(['name', 'supportEmail', 'gstin']));
      const ok = await owner.request('/api/v1/admin/settings/business', {
        method: 'PUT',
        body: { name: 'PressHouse Test', supportEmail: 'help@presshouse.test', gstin: '27abcde1234f1z5', invoiceAddress: '1 Test Road, Pune' },
      });
      expect(ok.status, JSON.stringify(ok.json)).toBe(200);
      expect(ok.json.data).toMatchObject({ name: 'PressHouse Test', gstin: '27ABCDE1234F1Z5', invoiceAddress: '1 Test Road, Pune' });
      expect((await buyer.request('/api/v1/admin/settings/business', { method: 'PUT', body: before })).status).toBe(403);
    } finally {
      await owner.request('/api/v1/admin/settings/business', { method: 'PUT', body: { ...before, gstin: before.gstin ?? '' } });
    }
    expect((await owner.request('/api/v1/admin/settings/business')).json.data.name).toBe(before.name);
  });

  it('adds, renames and removes list entries, and adds a list', async () => {
    const lists = (await owner.request('/api/v1/admin/settings/lists')).json.data.lists as Json[];
    const materials = lists.find((l) => l.key === 'materials')!;
    expect(materials.items.length).toBeGreaterThan(3);
    const label = `Test paper ${run}`;
    const added = await owner.post(`/api/v1/admin/settings/lists/${materials.id}/items`, { label });
    expect(added.status).toBe(201);
    const item = (added.json.data.lists as Json[]).find((l) => l.key === 'materials')!.items.find((i: Json) => i.label === label);
    expect(item).toBeTruthy();
    expect((await owner.post(`/api/v1/admin/settings/lists/${materials.id}/items`, { label })).status).toBe(409);
    expect((await owner.post(`/api/v1/admin/settings/lists/${materials.id}/items`, { label: '' })).status).toBe(422);
    const renamed = await owner.request(`/api/v1/admin/settings/items/${item.id}`, { method: 'PUT', body: { label: `${label} B` } });
    expect(renamed.status).toBe(200);
    expect((renamed.json.data.lists as Json[]).find((l) => l.key === 'materials')!.items.map((i: Json) => i.label)).toContain(`${label} B`);
    const removed = await owner.request(`/api/v1/admin/settings/items/${item.id}`, { method: 'DELETE' });
    expect(removed.status).toBe(200);
    expect((await owner.request(`/api/v1/admin/settings/items/${item.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await owner.post('/api/v1/admin/settings/lists/not-a-uuid/items', { label: 'x' })).status).toBe(404);
    expect((await buyer.post(`/api/v1/admin/settings/lists/${materials.id}/items`, { label: 'x' })).status).toBe(403);
  });
});

describe('reports', () => {
  it('count a paid job in the totals and by product, and drop it when cancelled', async () => {
    const q = `from=${today}&to=${today}`;
    const before = (await owner.request(`/api/v1/admin/reports?${q}`)).json.data;
    const { jobNumber, orderNumber } = await buy(300);
    const paid = (await buyer.request(`/api/v1/orders/${orderNumber}`)).json.data.totalPaise as number;
    const after = (await owner.request(`/api/v1/admin/reports?${q}`)).json.data;
    expect(after.jobs).toBe(before.jobs + 1);
    expect(after.revenuePaise).toBe(before.revenuePaise + paid);
    expect(after.averagePaise).toBe(Math.round(after.revenuePaise / after.jobs));
    expect(after.byMonth).toHaveLength(1);
    expect(after.byMonth[0].jobs).toBe(after.jobs);
    expect(after.byProduct.find((p: Json) => p.name === 'Race and event numbers')).toBeTruthy();
    expect(after.range).toEqual({ from: today, to: today });

    const id = await jobId(owner, jobNumber);
    expect((await owner.post(`/api/v1/admin/jobs/${id}/flag`, { flag: 'cancelled', reason: 'Test cancel' })).status).toBe(200);
    const cancelled = (await owner.request(`/api/v1/admin/reports?${q}`)).json.data;
    expect(cancelled.jobs).toBe(before.jobs);
    expect(cancelled.revenuePaise).toBe(before.revenuePaise);
  });

  it('defaults to six months and refuses bad ranges', async () => {
    const six = (await owner.request('/api/v1/admin/reports')).json.data;
    expect(six.byMonth).toHaveLength(6);
    expect((await owner.request('/api/v1/admin/reports?from=2026-12-31&to=2026-01-01')).status).toBe(422);
    expect((await owner.request('/api/v1/admin/reports?from=2020-01-01&to=2026-12-31')).status).toBe(422);
    expect((await owner.request('/api/v1/admin/reports?from=nope&to=2026-12-31')).status).toBe(422);
  });

  it('exports a Xero CSV with the invoice and job of a paid order', async () => {
    const { jobNumber } = await buy(100);
    const res = await fetch(`${BASE}/api/v1/admin/reports/xero?from=${today}&to=${today}`, {
      headers: { origin: BASE, cookie: [...owner.cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toContain(`xero-invoices_${today}_${today}.csv`);
    const lines = (await res.text()).split('\r\n');
    expect(lines[0]).toMatch(/^\*ContactName,EmailAddress,\*InvoiceNumber/);
    const mine = lines.find((l) => l.includes(jobNumber))!;
    expect(mine).toContain('Admin Test Buyer');
    expect(mine).toMatch(/INV-\d{4}/);
    expect(mine).toMatch(/,1,\d+\.\d{2},200,GST 18%,INR$/);
  });
});

describe('staff profile', () => {
  it('changes the name and phone, and nothing else', async () => {
    const before = (await owner.request('/api/v1/admin/profile')).json.data;
    try {
      const bad = await owner.request('/api/v1/admin/profile', { method: 'PUT', body: { name: 'x', phone: '123' } });
      expect(bad.status).toBe(422);
      const ok = await owner.request('/api/v1/admin/profile', { method: 'PUT', body: { name: 'Shop Owner Test', phone: '+91 98765 43210' } });
      expect(ok.json.data).toMatchObject({ name: 'Shop Owner Test', phone: '9876543210', email: before.email, role: before.role });
    } finally {
      await owner.request('/api/v1/admin/profile', { method: 'PUT', body: { name: before.name, phone: before.phone } });
    }
    expect((await owner.request('/api/v1/admin/profile')).json.data.name).toBe(before.name);
  });
});
