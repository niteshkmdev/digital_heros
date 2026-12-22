/**
 * Helpers for integration tests that need a paid order. Payment goes through the local stand-in
 * gateway exactly as the browser does it. Orders cannot be deleted through the API, so clean-up
 * goes straight to the database.
 */
import { inArray } from 'drizzle-orm';
import { db, tables } from '@/server/db';
import * as storage from '@/server/services/storage';
import { expect } from 'vitest';
import type { Client, Json } from './client';

export const ADDRESS = { name: 'Asha Rao', phone: '9876543210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pin: '411001' };

/** Adds a saved design to the cart, pays for it, and returns the order and job numbers. */
export async function buyDesign(client: Client, designId: string, qty?: number): Promise<{ orderNumber: string; jobNumber: string }> {
  const cart = await client.post('/api/v1/cart/items', { designId, ...(qty ? { qty } : {}) });
  expect(cart.status, JSON.stringify(cart.json)).toBe(201);
  return payCart(client);
}

/** Checks out whatever is in the cart with the stand-in gateway, as the browser does. */
export async function payCart(client: Client, extra: Json = {}): Promise<{ orderNumber: string; jobNumber: string }> {
  const cart = await client.request('/api/v1/cart');
  const started = await client.post('/api/v1/checkout', { delivery: ADDRESS, expectedTotalPaise: cart.json.data.totalPaise, ...extra });
  expect(started.status, JSON.stringify(started.json)).toBe(200);
  const orderId = started.json.data.gateway.orderId;
  const sim = await client.post('/api/v1/checkout/simulate', { razorpayOrderId: orderId, outcome: 'success' });
  const paid = await client.post('/api/v1/checkout/verify', {
    razorpayOrderId: orderId,
    razorpayPaymentId: sim.json.data.paymentId,
    signature: sim.json.data.signature,
  });
  expect(paid.status, JSON.stringify(paid.json)).toBe(200);
  const orderNumber = paid.json.data.number as string;
  const order = await client.request(`/api/v1/orders/${orderNumber}`);
  return { orderNumber, jobNumber: (order.json as Json).data.items[0].jobNumber };
}

/** The job's id (order item) as staff know it. */
export async function jobId(owner: Client, jobNumber: string): Promise<string> {
  const list = await owner.request(`/api/v1/admin/jobs?q=${encodeURIComponent(jobNumber)}`);
  const job = list.json.data.jobs.find((j: Json) => j.jobNumber === jobNumber);
  expect(job, `job ${jobNumber} in the staff list`).toBeTruthy();
  return job.id;
}

/** Removes every order, payment, invoice, proof and file made for these customers. */
export async function deleteOrdersOf(userIds: string[]) {
  const d = db();
  const t = tables;
  const ids = userIds.filter(Boolean);
  if (ids.length === 0) return;
  const orders = await d.select({ id: t.order.id }).from(t.order).where(inArray(t.order.customerId, ids));
  const orderIds = orders.map((o) => o.id);
  if (orderIds.length === 0) return;
  const items = await d.select({ id: t.orderItem.id }).from(t.orderItem).where(inArray(t.orderItem.orderId, orderIds));
  const itemIds = items.map((i) => i.id);
  const fileIds: string[] = [];
  const invoices = await d.select({ fileId: t.invoice.fileId }).from(t.invoice).where(inArray(t.invoice.orderId, orderIds));
  for (const i of invoices) if (i.fileId) fileIds.push(i.fileId);
  if (itemIds.length) {
    for (const p of await d.select({ fileId: t.proof.fileId }).from(t.proof).where(inArray(t.proof.itemId, itemIds))) fileIds.push(p.fileId);
    const runs = await d.select({ id: t.outputRun.id }).from(t.outputRun).where(inArray(t.outputRun.itemId, itemIds));
    // outputs are removed through the API by the tests that make them; any left over go here
    if (runs.length)
      await d.delete(t.outputRun).where(
        inArray(
          t.outputRun.id,
          runs.map((r) => r.id),
        ),
      );
    await d.delete(t.jobEvent).where(inArray(t.jobEvent.itemId, itemIds));
    await d.update(t.orderItem).set({ approvedProofId: null, stage: 'order' }); // the gate check ties production to an approved proof.where(inArray(t.orderItem.id, itemIds));
    await d.delete(t.proof).where(inArray(t.proof.itemId, itemIds));
  }
  await d.delete(t.invoice).where(inArray(t.invoice.orderId, orderIds));
  await d.delete(t.payment).where(inArray(t.payment.orderId, orderIds));
  await d.delete(t.orderItem).where(inArray(t.orderItem.orderId, orderIds));
  await d.delete(t.order).where(inArray(t.order.id, orderIds));
  if (fileIds.length) {
    for (const f of await d.select().from(t.file).where(inArray(t.file.id, fileIds))) await storage.deleteObject(f.objectKey);
    await d.delete(t.file).where(inArray(t.file.id, fileIds));
  }
}
