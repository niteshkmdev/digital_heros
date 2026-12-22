/**
 * Cart, checkout and payment integration test (section 09). Runs against the real stack with the
 * local stand-in gateway (Razorpay keys blank):
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Orders cannot be deleted through the API (payments and invoices are kept), so clean-up goes
 * straight to the database for the one test account this file creates.
 */
import { existsSync } from 'node:fs';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, tables } from '@/server/db';
import { signPayment, signWebhook } from '@/server/payments/gateway';
import * as storage from '@/server/services/storage';
import { BASE, Client, type Json } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const run = Date.now().toString(36);
const PAY_SECRET = 'simulated-payment-secret';
const WEBHOOK_SECRET = 'simulated-webhook-secret';

const buyer = new Client();
const stranger = new Client();
const visitor = new Client();
let buyerId = '';
let strangerId = '';
let bib: Json;
const designIds: string[] = [];
const selection = { size: { preset: 'a5' }, qty: 100, options: { material: 'synthetic', pins: false } };
const address = { name: 'Asha Rao', phone: '+91 98765 43210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pin: '411001' };

async function saveDesign(client: Client, name: string) {
  const res = await client.post('/api/v1/designs', { product: 'numbers', templateId: bib.id, name, scene: structuredClone(bib.scene), selection });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  designIds.push(res.json.data.id);
  return res.json.data.id as string;
}
const addToCart = (client: Client, designId: string, qty?: number) => client.post('/api/v1/cart/items', { designId, ...(qty ? { qty } : {}) });
const startPay = (client: Client, total: number) => client.post('/api/v1/checkout', { delivery: address, expectedTotalPaise: total });
const webhookBody = (event: string, orderId: string, paymentId: string, amount: number) =>
  JSON.stringify({ event, payload: { payment: { entity: { id: paymentId, order_id: orderId, amount, currency: 'INR', status: 'captured' } } } });
async function sendWebhook(body: string, secret = WEBHOOK_SECRET, eventId = `evt_${run}_${Math.random().toString(36).slice(2)}`) {
  const res = await fetch(`${BASE}/api/v1/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(body, secret), 'x-razorpay-event-id': eventId },
    body,
  });
  return { status: res.status, json: await res.json(), eventId };
}

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  for (const [c, tag] of [
    [buyer, 'buyer'],
    [stranger, 'stranger'],
  ] as const) {
    expect(
      (await c.post('/api/v1/auth/sign-up/email', { name: `Checkout ${tag}`, email: `checkout-${tag}-${run}@presshouse.test`, password: 'first-password-1' }))
        .status,
    ).toBe(200);
  }
  buyerId = (await buyer.session()).user.id;
  strangerId = (await stranger.session()).user.id;
  bib = (await visitor.request('/api/v1/products/numbers/templates')).json.data.templates.find((t: Json) => t.slug === 'trail-bib');
}, 60_000);

afterAll(async () => {
  for (const id of designIds) {
    await buyer.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
    await stranger.request(`/api/v1/designs/${id}`, { method: 'DELETE' });
  }
  const d = db();
  const t = tables;
  const orders = await d
    .select({ id: t.order.id })
    .from(t.order)
    .where(inArray(t.order.customerId, [buyerId, strangerId].filter(Boolean)));
  const orderIds = orders.map((o) => o.id);
  if (orderIds.length) {
    const invoices = await d.select({ fileId: t.invoice.fileId }).from(t.invoice).where(inArray(t.invoice.orderId, orderIds));
    const fileIds = invoices.flatMap((i) => (i.fileId ? [i.fileId] : []));
    const items = await d.select({ id: t.orderItem.id }).from(t.orderItem).where(inArray(t.orderItem.orderId, orderIds));
    if (items.length)
      await d.delete(t.jobEvent).where(
        inArray(
          t.jobEvent.itemId,
          items.map((i) => i.id),
        ),
      );
    await d.delete(t.invoice).where(inArray(t.invoice.orderId, orderIds));
    await d.delete(t.payment).where(inArray(t.payment.orderId, orderIds));
    await d.delete(t.orderItem).where(inArray(t.orderItem.orderId, orderIds));
    await d.delete(t.order).where(inArray(t.order.id, orderIds));
    if (fileIds.length) {
      for (const f of await d.select().from(t.file).where(inArray(t.file.id, fileIds))) await storage.deleteObject(f.objectKey);
      await d.delete(t.file).where(inArray(t.file.id, fileIds));
    }
  }
  await d
    .delete(t.paymentEvent)
    .where(eq(t.paymentEvent.provider, 'razorpay'))
    .catch(() => undefined);
  const owner = new Client();
  await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
  for (const id of [buyerId, strangerId]) if (id) await owner.post('/api/v1/auth/admin/remove-user', { userId: id });
});

describe('the cart', () => {
  it('needs a session', async () => {
    for (const path of ['/api/v1/cart', '/api/v1/orders/PH-1']) expect((await visitor.request(path)).status).toBe(401);
    expect((await visitor.post('/api/v1/cart/items', { designId: crypto.randomUUID() })).status).toBe(401);
    expect((await visitor.post('/api/v1/checkout', {})).status).toBe(401);
  });

  it('starts empty and refuses to check out', async () => {
    const res = await buyer.request('/api/v1/cart');
    expect(res.json.data).toMatchObject({ items: [], totalPaise: 0, canCheckout: false });
    const pay = await startPay(buyer, 0);
    expect(pay.status).toBe(400);
    expect(pay.json.error.code).toBe('cart_empty');
  });

  let first = '';
  let itemId = '';
  it('adds one of my designs, priced on the server', async () => {
    first = await saveDesign(buyer, 'Cart bib one');
    const res = await addToCart(buyer, first);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    const cart = res.json.data;
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({ qty: 100, product: { slug: 'numbers' }, designName: 'Cart bib one', problem: null });
    expect(cart.subtotalPaise + cart.taxPaise).toBe(cart.totalPaise);
    expect(cart.totalPaise).toBeGreaterThan(0);
    expect(cart.canCheckout).toBe(true);
    itemId = cart.items[0].id;
    // the same number the public calculator gives
    const quote = await visitor.post('/api/v1/quote', { product: 'numbers', selection: { ...selection } });
    expect(cart.items[0].totalPaise).toBe(quote.json.data.quote.totalPaise);
  });

  it("will not take someone else's design, and shows nothing of another cart", async () => {
    expect((await addToCart(stranger, first)).status).toBe(404);
    expect((await stranger.request('/api/v1/cart')).json.data.items).toEqual([]);
    expect((await stranger.request(`/api/v1/cart/items/${itemId}`, { method: 'DELETE' })).status).toBe(404);
    expect((await stranger.request(`/api/v1/cart/items/${itemId}`, { method: 'PATCH', body: { qty: 5 } })).status).toBe(404);
  });

  it('prices a new quantity again, and refuses one the product does not allow', async () => {
    const before = (await buyer.request('/api/v1/cart')).json.data;
    const more = await buyer.request(`/api/v1/cart/items/${itemId}`, { method: 'PATCH', body: { qty: 200 } });
    expect(more.status, JSON.stringify(more.json)).toBe(200);
    expect(more.json.data.items[0].qty).toBe(200);
    expect(more.json.data.totalPaise).toBeGreaterThan(before.totalPaise);
    expect((await buyer.request(`/api/v1/cart/items/${itemId}`, { method: 'PATCH', body: { qty: 0 } })).status).toBe(422);
    expect((await buyer.request(`/api/v1/cart/items/${itemId}`, { method: 'PATCH', body: { qty: 99_999_999 } })).status).toBe(422);
    expect((await buyer.request('/api/v1/cart')).json.data.items[0].qty).toBe(200);
  });

  it('removes an item', async () => {
    const second = await saveDesign(buyer, 'Cart bib two');
    const two = await addToCart(buyer, second, 50);
    expect(two.json.data.items).toHaveLength(2);
    const gone = await buyer.request(`/api/v1/cart/items/${two.json.data.items[1].id}`, { method: 'DELETE' });
    expect(gone.json.data.items).toHaveLength(1);
  });
});

describe('checkout', () => {
  it('checks the address with a message per field', async () => {
    const total = (await buyer.request('/api/v1/cart')).json.data.totalPaise;
    const res = await buyer.post('/api/v1/checkout', { delivery: { ...address, pin: '123', phone: '12' }, expectedTotalPaise: total });
    expect(res.status).toBe(422);
    expect(Object.keys(res.json.error.fields)).toEqual(expect.arrayContaining(['delivery.pin', 'delivery.phone']));
    expect((await buyer.post('/api/v1/checkout', { delivery: address, gstin: 'nope', expectedTotalPaise: total })).status).toBe(422);
  });

  it('answers price_changed when the total is not the one on screen, and charges nothing', async () => {
    const total = (await buyer.request('/api/v1/cart')).json.data.totalPaise;
    const res = await startPay(buyer, total - 100);
    expect(res.status).toBe(409);
    expect(res.json.error.code).toBe('price_changed');
    expect(res.json.error.fields.total).toEqual([String(total)]);
  });

  let total = 0;
  let gatewayOrder = '';
  it('opens a payment for the server total, and a repeat reuses it', async () => {
    total = (await buyer.request('/api/v1/cart')).json.data.totalPaise;
    const res = await startPay(buyer, total);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data.gateway).toMatchObject({ mode: 'simulated', amountPaise: total, currency: 'INR' });
    expect(res.json.data.gateway.orderId).toMatch(/^order_sim_/);
    expect(res.json.data.order.number).toMatch(/^PH-\d+$/);
    gatewayOrder = res.json.data.gateway.orderId;
    expect((await startPay(buyer, total)).json.data.gateway.orderId).toBe(gatewayOrder);
  });

  it('refuses a signature that does not match, and another customer paying for my order', async () => {
    const bad = await buyer.post('/api/v1/checkout/verify', { razorpayOrderId: gatewayOrder, razorpayPaymentId: 'pay_forged1', signature: 'a'.repeat(64) });
    expect(bad.status).toBe(400);
    expect(bad.json.error.code).toBe('bad_signature');
    const sig = signPayment(gatewayOrder, 'pay_stolen1', PAY_SECRET);
    expect((await stranger.post('/api/v1/checkout/verify', { razorpayOrderId: gatewayOrder, razorpayPaymentId: 'pay_stolen1', signature: sig })).status).toBe(
      404,
    );
    expect((await buyer.request('/api/v1/cart')).json.data.items).toHaveLength(1); // still a cart
  });

  it('cancels the open payment when the cart changes, so a late payment cannot complete it', async () => {
    const cart = (await buyer.request('/api/v1/cart')).json.data;
    await buyer.request(`/api/v1/cart/items/${cart.items[0].id}`, { method: 'PATCH', body: { qty: 300 } });
    const sim = await buyer.post('/api/v1/checkout/simulate', { razorpayOrderId: gatewayOrder, outcome: 'success' });
    const late = await buyer.post('/api/v1/checkout/verify', {
      razorpayOrderId: gatewayOrder,
      razorpayPaymentId: sim.json.data.paymentId,
      signature: sim.json.data.signature,
    });
    expect(late.status).toBe(409);
    expect(late.json.error.code).toBe('payment_mismatch');
    expect((await buyer.request('/api/v1/cart')).json.data.items[0].qty).toBe(300);
  });

  let number = '';
  it('pays with a verified signature: the order is paid and verifying again changes nothing', async () => {
    const cart = (await buyer.request('/api/v1/cart')).json.data;
    const started = await startPay(buyer, cart.totalPaise);
    const order = started.json.data.gateway.orderId;
    number = started.json.data.order.number;
    expect(order).not.toBe(gatewayOrder);
    const sim = await buyer.post('/api/v1/checkout/simulate', { razorpayOrderId: order, outcome: 'success' });
    const body = { razorpayOrderId: order, razorpayPaymentId: sim.json.data.paymentId, signature: sim.json.data.signature };
    const paid = await buyer.post('/api/v1/checkout/verify', body);
    expect(paid.status, JSON.stringify(paid.json)).toBe(200);
    expect(paid.json.data).toEqual({ number, paid: true });
    expect((await buyer.post('/api/v1/checkout/verify', body)).status).toBe(200);

    const o = (await buyer.request(`/api/v1/orders/${number}`)).json.data;
    expect(o).toMatchObject({ number, status: 'paid', totalPaise: cart.totalPaise, delivery: { name: 'Asha Rao', phone: '9876543210', pin: '411001' } });
    expect(o.items).toHaveLength(1);
    expect(o.items[0]).toMatchObject({ jobNumber: number, stage: 'order', qty: 300, product: 'Race and event numbers' });
    expect(o.invoice.number).toMatch(/^INV-\d{4}$/);
    expect(o.invoice.fileId).toBeTruthy();
  });

  it('gives the customer a working invoice PDF, and only that customer', async () => {
    const link = await buyer.request(`/api/v1/orders/${number}/invoice`);
    expect(link.status).toBe(200);
    const bytes = new Uint8Array(await (await fetch(link.json.data.url)).arrayBuffer());
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    expect(link.json.data.name).toMatch(/^INV-\d{4}\.pdf$/);
    expect((await stranger.request(`/api/v1/orders/${number}`)).status).toBe(404);
    expect((await stranger.request(`/api/v1/orders/${number}/invoice`)).status).toBe(404);
    expect((await buyer.request('/api/v1/orders/not-a-number')).status).toBe(404);
  });

  it('starts a fresh cart afterwards', async () => {
    expect((await buyer.request('/api/v1/cart')).json.data).toMatchObject({ items: [], id: null });
    const again = await addToCart(buyer, designIds[0]);
    expect(again.status).toBe(201);
    expect(again.json.data.number).not.toBe(number);
    await buyer.request(`/api/v1/cart/items/${again.json.data.items[0].id}`, { method: 'DELETE' });
  });
});

describe('several items and the webhook', () => {
  let number = '';
  let gateway: Json;

  it('numbers the jobs -1 and -2 when an order has two items', async () => {
    const a = await saveDesign(buyer, 'Two items A');
    const b = await saveDesign(buyer, 'Two items B');
    await addToCart(buyer, a);
    const cart = (await addToCart(buyer, b, 20)).json.data;
    expect(cart.items).toHaveLength(2);
    const started = await startPay(buyer, cart.totalPaise);
    gateway = started.json.data.gateway;
    number = started.json.data.order.number;
    const sim = await buyer.post('/api/v1/checkout/simulate', { razorpayOrderId: gateway.orderId, outcome: 'success' });
    // the browser never comes back: the webhook finishes the order. First, a webhook with the wrong signature is refused.
    const body = webhookBody('payment.captured', gateway.orderId, sim.json.data.paymentId, gateway.amountPaise);
    const forged = await sendWebhook(body, 'wrong-secret');
    expect(forged.status).toBe(400);
    expect((await buyer.request(`/api/v1/orders/${number}`)).status).toBe(404); // still a cart
  });

  it('ignores a captured event for the wrong amount', async () => {
    const body = webhookBody('payment.captured', gateway.orderId, 'pay_wrong_amount1', gateway.amountPaise - 1);
    const res = await sendWebhook(body);
    expect(res.status).toBe(200);
    expect((await buyer.request(`/api/v1/orders/${number}`)).status).toBe(404);
  });

  it('marks the order paid from a signed webhook, and a repeated event does nothing', async () => {
    const body = webhookBody('payment.captured', gateway.orderId, 'pay_webhook_ok1', gateway.amountPaise);
    const first = await sendWebhook(body);
    expect(first.status, JSON.stringify(first.json)).toBe(200);
    expect(first.json.data).toEqual({ received: true, duplicate: false });
    const second = await sendWebhook(body, WEBHOOK_SECRET, first.eventId);
    expect(second.json.data).toEqual({ received: true, duplicate: true });
    const o = (await buyer.request(`/api/v1/orders/${number}`)).json.data;
    expect(o.status).toBe('paid');
    expect(o.items.map((i: Json) => i.jobNumber)).toEqual([`${number}-1`, `${number}-2`]);
    expect(o.invoice.fileId).toBeTruthy();
    // a second payment event for the same order (a different event id) cannot pay it twice
    const again = await sendWebhook(webhookBody('order.paid', gateway.orderId, 'pay_webhook_ok1', gateway.amountPaise));
    expect(again.status).toBe(200);
    const invoices = await db()
      .select()
      .from(tables.invoice)
      .innerJoin(tables.order, eq(tables.invoice.orderId, tables.order.id))
      .where(eq(tables.order.number, number));
    expect(invoices).toHaveLength(1);
  });

  it('accepts a payment.failed event without closing anything and refuses a malformed body', async () => {
    expect((await sendWebhook(webhookBody('payment.failed', 'order_sim_unknown000', 'pay_x00000', 100))).status).toBe(200);
    expect((await sendWebhook('not json')).status).toBe(400);
  });
});
