/**
 * Notification emails integration test (section 13). Runs against the real stack including Mailpit:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Order, proof, production, completion, hold and cancel emails, the staff alerts, the email log and resend.
 * Everything it creates is removed and the business details are put back.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client, type Json } from './client';
import { buyDesign, deleteOrdersOf, jobId } from './shop';

if (existsSync('.env')) process.loadEnvFile('.env');
const MAILPIT = process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025';

const run = Date.now().toString(36);
const support = `support-${run}@presshouse.test`;
const owner = new Client();
const alice = new Client();
const member = new Client();
const visitor = new Client();
const designIds: string[] = [];
let bib: Json;
let aliceId = '';
let aliceEmail = '';
let memberId = '';
let business: Json;
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };

type Mail = { Subject: string; ID: string };
const searchMail = async (to: string): Promise<Mail[]> =>
  ((await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages?: Mail[] }).messages ?? [];

/** Waits for an email to this address whose subject has this text, and returns its text body. */
async function mailWith(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const hit = (await searchMail(to)).find((m) => m.Subject.includes(subject));
    if (hit) return ((await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as { Text: string }).Text;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No "${subject}" email reached ${to}`);
}
const countMail = async (to: string, subject: string) => (await searchMail(to)).filter((m) => m.Subject.includes(subject)).length;

async function newJob() {
  const d = {
    product: 'numbers',
    templateId: bib.id,
    name: `Mail test ${designIds.length}`,
    scene: structuredClone(bib.scene),
    selection: structuredClone(selection),
  };
  const res = await alice.post('/api/v1/designs', d);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  const { jobNumber, orderNumber } = await buyDesign(alice, res.json.data.id);
  return { jobNumber, orderNumber, id: await jobId(owner, jobNumber) };
}
const emailsOf = async (id: string) => (await owner.request(`/api/v1/admin/jobs/${id}/emails`)).json.data.emails as Json[];
const saveBusiness = (supportEmail: string) =>
  owner.request('/api/v1/admin/settings/business', {
    method: 'PUT',
    body: { name: business.name, gstin: business.gstin ?? '', invoiceAddress: business.invoiceAddress, supportEmail },
  });

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  expect((await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!)).status).toBe(200);
  expect((await alice.signIn(process.env.SEED_CUSTOMER_EMAIL!, process.env.SEED_CUSTOMER_PASSWORD!)).status).toBe(200);
  expect(
    (await member.post('/api/v1/auth/sign-up/email', { name: 'Mail Member', email: `mail-${run}@presshouse.test`, password: 'first-password-1' })).status,
  ).toBe(200);
  const a = (await alice.session()).user;
  aliceId = a.id;
  aliceEmail = a.email;
  memberId = (await member.session()).user.id;
  business = (await owner.request('/api/v1/admin/settings/business')).json.data;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  if (business) await saveBusiness(business.supportEmail);
  for (const id of designIds) await alice.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  await deleteOrdersOf([aliceId, memberId]);
  if (memberId) await owner.post('/api/v1/auth/admin/remove-user', { userId: memberId });
});

describe('after payment', () => {
  let job: Awaited<ReturnType<typeof newJob>>;
  it('emails the customer the confirmation and the proof, and staff the new order', async () => {
    expect((await saveBusiness(support)).status).toBe(200);
    job = await newJob();
    const confirm = await mailWith(aliceEmail, `Order ${job.orderNumber} confirmed`);
    expect(confirm).toContain(job.jobNumber);
    expect(confirm).toContain(`/orders/${job.orderNumber}`);
    expect(await mailWith(aliceEmail, `Proof ready for ${job.jobNumber}`)).toContain(`/proofs/${job.jobNumber}`);
    const staff = await mailWith(support, `New order ${job.orderNumber}`);
    expect(staff).toContain(job.jobNumber);
    expect(staff).toContain('/admin/jobs');
  });
  it('writes each one to the log, visible to staff only', async () => {
    const list = await emailsOf(job.id);
    expect(list.map((m) => m.kind).sort()).toEqual(['order_paid', 'proof_ready', 'staff_new_order']);
    expect(list.every((m) => m.status === 'sent')).toBe(true);
    expect(list.find((m) => m.kind === 'staff_new_order').to).toBe(support);
    expect((await member.request(`/api/v1/admin/jobs/${job.id}/emails`)).status).toBe(403);
    expect((await visitor.request(`/api/v1/admin/jobs/${job.id}/emails`)).status).toBe(401);
  });
  it('refuses to resend an email that was sent', async () => {
    const sent = (await emailsOf(job.id))[0];
    const res = await owner.post(`/api/v1/admin/emails/${sent.id}/resend`);
    expect(res.status).toBe(409);
    expect((await member.post(`/api/v1/admin/emails/${sent.id}/resend`)).status).toBe(403);
  });
});

describe('proof decisions', () => {
  it('tells staff when the customer approves, and the customer the job is in production', async () => {
    const job = await newJob();
    expect((await alice.post(`/api/v1/jobs/${job.jobNumber}/proofs/1/decision`, { decision: 'approved' })).status).toBe(200);
    expect(await mailWith(support, `${job.jobNumber}: proof v1 approved`)).toContain(`/admin/jobs/${job.id}`);
    expect(await mailWith(aliceEmail, `${job.jobNumber} is in production`)).toContain('in production');
  });
  it('tells staff what the customer wants changed', async () => {
    const job = await newJob();
    expect(
      (await alice.post(`/api/v1/jobs/${job.jobNumber}/proofs/1/decision`, { decision: 'changes_requested', message: 'Make the number bigger' })).status,
    ).toBe(200);
    expect(await mailWith(support, `${job.jobNumber}: changes requested`)).toContain('Make the number bigger');
    // the customer is not emailed about their own request
    expect(await countMail(aliceEmail, `${job.jobNumber} is in production`)).toBe(0);
  });
});

describe('staff moves and flags', () => {
  it('emails production and completion', async () => {
    const job = await newJob();
    expect((await owner.post(`/api/v1/admin/jobs/${job.id}/stage`, { to: 'production', reason: 'Approved by phone' })).status).toBe(200);
    await mailWith(aliceEmail, `${job.jobNumber} is in production`);
    expect((await owner.post(`/api/v1/admin/jobs/${job.id}/stage`, { to: 'completed' })).status).toBe(200);
    expect(await mailWith(aliceEmail, `${job.jobNumber} is complete`)).toContain(`/orders/${job.orderNumber}`);
  });
  it('emails a hold with its reason, sends nothing on release, and emails a cancel', async () => {
    const job = await newJob();
    expect((await owner.post(`/api/v1/admin/jobs/${job.id}/flag`, { flag: 'on_hold', reason: 'Waiting for your logo file' })).status).toBe(200);
    expect(await mailWith(aliceEmail, `${job.jobNumber} is on hold`)).toContain('Waiting for your logo file');
    const before = (await emailsOf(job.id)).length;
    expect((await owner.post(`/api/v1/admin/jobs/${job.id}/flag`, { flag: 'none' })).status).toBe(200);
    expect((await emailsOf(job.id)).length).toBe(before);
    expect((await owner.post(`/api/v1/admin/jobs/${job.id}/flag`, { flag: 'cancelled', reason: 'Customer asked to cancel' })).status).toBe(200);
    expect(await mailWith(aliceEmail, `${job.jobNumber} was cancelled`)).toContain('Customer asked to cancel');
  });
  it('does not fail the action when there is nobody to email, and can resend later', async () => {
    expect((await saveBusiness('')).status).toBe(200);
    const job = await newJob();
    const skipped = (await emailsOf(job.id)).find((m) => m.kind === 'staff_new_order');
    expect(skipped).toMatchObject({ status: 'skipped', to: '' });
    // customer mail still went out
    await mailWith(aliceEmail, `Order ${job.orderNumber} confirmed`);
    expect((await saveBusiness(support)).status).toBe(200);
    const again = await owner.post(`/api/v1/admin/emails/${skipped.id}/resend`);
    expect(again.status, JSON.stringify(again.json)).toBe(200);
    expect(again.json.data.status).toBe('sent');
    await mailWith(support, `New order ${job.orderNumber}`);
  });
});
