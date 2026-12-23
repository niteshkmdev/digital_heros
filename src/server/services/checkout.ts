import 'server-only';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { saveDefaultsIfEmpty } from './account';
import { getBusiness } from './settings';
import { finalJobNumbers, type CheckoutInput, type Delivery } from '@/lib/checkout';
import type { OrderSnapshot } from '@/lib/pricing';
import { ApiError, badRequest, invalid, notFound } from '@/server/api/errors';
import { db, tables } from '@/server/db';
import { getGateway, requireSimulated, signPayment, verifyPayment, verifyWebhook } from '@/server/payments/gateway';
import { renderInvoice, type InvoiceData } from '@/server/print/invoice';
import { findCart, getCart } from './cart';
import { createServerFile } from './files';
import { startJobs } from './jobs';
import { notifyMismatch, notifyPaid } from './notifications';
import { DOWNLOAD_URL_SECONDS } from '@/lib/files';

const { order, orderItem, payment, paymentEvent, invoice, jobEvent, file, design } = tables;
type Actor = { id: string; email: string; name?: string | null };

/* ---------- start: check the cart, price it again, open a gateway order ---------- */

export async function startCheckout(actor: Actor, input: CheckoutInput) {
  const cart = await findCart(actor.id);
  if (!cart) throw badRequest('Your cart is empty.', 'cart_empty');
  // re-price from fresh data (D60); this also cancels a payment started for older prices
  const view = await getCart(actor);
  if (view.items.length === 0) throw badRequest('Your cart is empty.', 'cart_empty');
  const bad = view.items.find((i) => i.problem);
  if (bad) throw invalid({ cart: [`${bad.product.name}: ${bad.problem}`] }, 'Remove or fix the items marked in your cart before paying.');
  if (view.totalPaise !== input.expectedTotalPaise)
    throw new ApiError(409, 'price_changed', 'The price changed since you last looked. Check the new total and pay again.', {
      total: [String(view.totalPaise)],
    });
  if (view.totalPaise <= 0) throw badRequest('There is nothing to pay for.', 'nothing_to_pay');

  await db()
    .update(order)
    .set({
      delivery: input.delivery,
      gstin: input.gstin,
      email: actor.email,
      subtotalPaise: view.subtotalPaise,
      taxPaise: view.taxPaise,
      totalPaise: view.totalPaise,
    })
    .where(eq(order.id, cart.id));

  if (input.saveAsDefault) await saveDefaultsIfEmpty(actor, input.delivery, input.gstin);

  const gateway = getGateway();
  // reuse a gateway order already open for this exact amount (a double click or a reload)
  const [open] = await db()
    .select()
    .from(payment)
    .where(and(eq(payment.orderId, cart.id), eq(payment.status, 'created'), eq(payment.amountPaise, view.totalPaise)))
    .orderBy(desc(payment.createdAt))
    .limit(1);
  let providerOrderId = open?.providerOrderId;
  if (!providerOrderId) {
    const made = await gateway.createOrder({ amountPaise: view.totalPaise, receipt: cart.number, notes: { orderNumber: cart.number } });
    providerOrderId = made.id;
    await db().insert(payment).values({ orderId: cart.id, providerOrderId, amountPaise: view.totalPaise, currency: 'INR' });
  }
  return {
    order: { id: cart.id, number: cart.number, totalPaise: view.totalPaise },
    gateway: { mode: gateway.mode, keyId: gateway.keyId, orderId: providerOrderId, amountPaise: view.totalPaise, currency: 'INR' as const },
    prefill: { name: input.delivery.name, email: actor.email, contact: input.delivery.phone },
  };
}

/* ---------- the stand-in's "pay" button (offline development and tests only) ---------- */

export async function simulatePayment(actor: Actor, providerOrderId: string, outcome: 'success' | 'failure') {
  const gateway = requireSimulated();
  const [row] = await db()
    .select({ p: payment })
    .from(payment)
    .innerJoin(order, eq(payment.orderId, order.id))
    .where(and(eq(payment.providerOrderId, providerOrderId), eq(order.customerId, actor.id)));
  if (!row) throw notFound('That payment was not found.');
  if (outcome === 'failure') {
    await db()
      .update(payment)
      .set({ status: 'failed' })
      .where(and(eq(payment.id, row.p.id), eq(payment.status, 'created')));
    return { paymentId: null, signature: null };
  }
  const paymentId = `pay_sim_${row.p.id.replace(/-/g, '').slice(0, 14)}`;
  return { paymentId, signature: signPayment(providerOrderId, paymentId, gateway.paymentSecret) };
}

/* ---------- the browser comes back with a signed payment ---------- */

export async function confirmPayment(actor: Actor, input: { razorpayOrderId: string; razorpayPaymentId: string; signature: string }) {
  const [row] = await db()
    .select({ p: payment, o: order })
    .from(payment)
    .innerJoin(order, eq(payment.orderId, order.id))
    .where(and(eq(payment.providerOrderId, input.razorpayOrderId), eq(order.customerId, actor.id)));
  if (!row) throw notFound('That payment was not found.');
  if (!verifyPayment(input.razorpayOrderId, input.razorpayPaymentId, input.signature, getGateway().paymentSecret))
    throw badRequest(
      'We could not verify this payment. If money was taken it will be matched to your order automatically; contact us if it is not.',
      'bad_signature',
    );
  const result = await markPaid({
    providerOrderId: input.razorpayOrderId,
    providerPaymentId: input.razorpayPaymentId,
    amountPaise: row.p.amountPaise,
    raw: { source: 'browser' },
  });
  if (result === 'mismatch')
    throw new ApiError(409, 'payment_mismatch', 'This payment does not match your order any more. Contact us and we will sort it out.');
  return { number: row.o.number, paid: true };
}

/* ---------- the one place an order becomes paid (D63) ---------- */

type Paid = 'paid' | 'already_paid' | 'unknown' | 'mismatch';

export async function markPaid(input: {
  providerOrderId: string;
  providerPaymentId: string;
  amountPaise: number;
  currency?: string;
  raw?: unknown;
}): Promise<Paid> {
  const outcome = await db().transaction(async (tx): Promise<{ result: Paid; orderId?: string; alertOrderId?: string }> => {
    const [pay] = await tx.select().from(payment).where(eq(payment.providerOrderId, input.providerOrderId)).for('update');
    if (!pay) return { result: 'unknown' };
    const [ord] = await tx.select().from(order).where(eq(order.id, pay.orderId)).for('update');
    if (pay.status === 'captured' || ord.status === 'paid') return { result: 'already_paid', orderId: ord.id };
    // the money must be exactly what this order asked for, in rupees, for the cart as it is now
    if (
      input.amountPaise !== pay.amountPaise ||
      (input.currency ?? 'INR') !== pay.currency ||
      pay.amountPaise !== ord.totalPaise ||
      ord.status !== 'quote' ||
      pay.status === 'failed'
    ) {
      await tx
        .update(payment)
        .set({ raw: { mismatch: true, received: input.raw ?? null, amountPaise: input.amountPaise } })
        .where(eq(payment.id, pay.id));
      // the browser check and the webhook can both see it: staff are told once
      const first = !(pay.raw as { mismatch?: boolean } | null)?.mismatch;
      return { result: 'mismatch', alertOrderId: first ? ord.id : undefined };
    }
    await tx
      .update(payment)
      .set({ status: 'captured', providerPaymentId: input.providerPaymentId, signatureVerified: true, raw: (input.raw ?? null) as never })
      .where(eq(payment.id, pay.id));
    await tx.update(order).set({ status: 'paid', paidAt: new Date() }).where(eq(order.id, ord.id));

    const items = await tx.select().from(orderItem).where(eq(orderItem.orderId, ord.id)).orderBy(asc(orderItem.position));
    const numbers = finalJobNumbers(ord.number, items.length);
    for (const [i, item] of items.entries()) {
      // freeze the artwork now: later edits or deletion of the saved design must not change what is proofed and printed
      // (a reordered item already carries its own copy and has no saved design, D75)
      let artworkScene: unknown = item.artworkScene;
      if (!artworkScene && item.designId && !item.artworkFileId) {
        const [d] = await tx.select({ scene: design.scene }).from(design).where(eq(design.id, item.designId));
        artworkScene = d?.scene ?? null;
      }
      await tx
        .update(orderItem)
        .set({ jobNumber: numbers[i], stage: 'order', artworkScene: artworkScene as never })
        .where(eq(orderItem.id, item.id));
      await tx.insert(jobEvent).values({ itemId: item.id, fromStage: 'quote', toStage: 'order', reason: 'Payment received', actorId: ord.customerId });
    }
    await tx.insert(invoice).values({ orderId: ord.id, subtotalPaise: ord.subtotalPaise, taxPaise: ord.taxPaise, totalPaise: ord.totalPaise });
    return { result: 'paid', orderId: ord.id };
  });
  if (outcome.result === 'mismatch') console.error('payment does not match its order', { providerOrderId: input.providerOrderId });
  if (outcome.alertOrderId) await notifyMismatch(outcome.alertOrderId);
  // the PDF is made outside the transaction (it writes to S3); a failure here is repaired on the next read
  if (outcome.orderId) await ensureInvoiceFile(outcome.orderId).catch((error) => console.error('invoice file failed', error));
  // proof v1 for online designs, or the Artwork stage for supplied files (D67); a failure leaves the job in Order for staff
  // order confirmation first, so it arrives before the proof-ready email (never throws, D93)
  if (outcome.result === 'paid' && outcome.orderId) await notifyPaid(outcome.orderId);
  if (outcome.result === 'paid' && outcome.orderId) await startJobs(outcome.orderId).catch((error) => console.error('could not start jobs', error));
  return outcome.result;
}

/* ---------- invoice ---------- */

async function businessDetails() {
  const b = await getBusiness();
  return { name: b.name, supportEmail: b.supportEmail, gstin: b.gstin, address: b.invoiceAddress };
}

/** Makes the invoice PDF if it does not exist yet. Safe to call again. */
export async function ensureInvoiceFile(orderId: string) {
  const [inv] = await db().select().from(invoice).where(eq(invoice.orderId, orderId));
  if (!inv || inv.fileId) return inv?.fileId ?? null;
  const [ord] = await db().select().from(order).where(eq(order.id, orderId));
  const items = await db().select().from(orderItem).where(eq(orderItem.orderId, orderId)).orderBy(asc(orderItem.position));
  const [pay] = await db()
    .select()
    .from(payment)
    .where(and(eq(payment.orderId, orderId), eq(payment.status, 'captured')));
  const data: InvoiceData = {
    number: inv.number,
    issuedAt: inv.issuedAt,
    orderNumber: ord.number,
    business: await businessDetails(),
    buyer: { email: ord.email, gstin: ord.gstin, delivery: ord.delivery as Delivery },
    lines: items.map((i) => {
      const s = i.config as OrderSnapshot;
      return {
        description: `${i.jobNumber}  ${s.product.name}`,
        detail: [`${s.size.widthMm} × ${s.size.heightMm} mm`, ...s.options.map((o) => `${o.label}: ${o.answer}`)].join(', '),
        qty: i.qty,
        unitPaise: i.unitPaise,
        taxLabel: s.taxLabel,
        taxRateBp: s.taxRateBp,
        taxPaise: i.taxPaise,
        totalPaise: i.totalPaise,
      };
    }),
    subtotalPaise: inv.subtotalPaise,
    taxPaise: inv.taxPaise,
    totalPaise: inv.totalPaise,
    paymentRef: pay?.providerPaymentId ?? null,
  };
  const body = await renderInvoice(data);
  const made = await createServerFile({ purpose: 'invoice', ownerId: ord.customerId, fileName: `${inv.number}.pdf`, body });
  // only one writer wins if two repairs run at once
  const updated = await db()
    .update(invoice)
    .set({ fileId: made.id })
    .where(and(eq(invoice.id, inv.id), sql`${invoice.fileId} is null`))
    .returning({ id: invoice.id });
  return updated.length ? made.id : (await db().select().from(invoice).where(eq(invoice.id, inv.id)))[0].fileId;
}

/* ---------- Razorpay webhook (D64) ---------- */

type WebhookEvent = {
  event?: string;
  payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string } } };
};

export async function handleWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<{ ok: boolean; reason?: string }> {
  const gateway = getGateway();
  if (!verifyWebhook(rawBody, signature, gateway.webhookSecret)) return { ok: false, reason: 'bad_signature' };
  let event: WebhookEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: 'bad_body' };
  }
  const entity = event.payload?.payment?.entity;
  // Razorpay sends an event id header; without one, the payment id and event name stand in
  const id = eventId ?? `${event.event}:${entity?.id ?? 'none'}`;
  const stored = await db()
    .insert(paymentEvent)
    .values({ eventId: id, type: event.event ?? 'unknown', payload: event as never })
    .onConflictDoNothing()
    .returning({ id: paymentEvent.eventId });
  if (stored.length === 0) return { ok: true, reason: 'duplicate' };

  try {
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && entity?.id && entity.order_id && typeof entity.amount === 'number') {
      await markPaid({
        providerOrderId: entity.order_id,
        providerPaymentId: entity.id,
        amountPaise: entity.amount,
        currency: entity.currency,
        raw: { source: 'webhook', eventId: id },
      });
    } else if (event.event === 'payment.failed' && entity?.order_id) {
      // a failed attempt does not close the order: the customer can try again on the same gateway order
      await db()
        .update(payment)
        .set({ raw: { lastFailure: entity } as never })
        .where(and(eq(payment.providerOrderId, entity.order_id), eq(payment.status, 'created'), sql`coalesce(${payment.raw}->>'mismatch', '') <> 'true'`));
    }
  } catch (error) {
    // forget the event, or Razorpay's retry would be taken for a duplicate and the payment lost
    await db().delete(paymentEvent).where(eq(paymentEvent.eventId, id));
    throw error;
  }
  return { ok: true };
}

/* ---------- reading an order ---------- */

export async function getOrderByNumber(actor: { id: string }, number: string) {
  const [ord] = await db()
    .select()
    .from(order)
    .where(and(eq(order.number, number), eq(order.customerId, actor.id)));
  // a quote is the cart, not an order
  if (!ord || ord.status === 'quote') throw notFound('That order was not found.');
  const items = await db().select().from(orderItem).where(eq(orderItem.orderId, ord.id)).orderBy(asc(orderItem.position));
  let [inv] = await db().select().from(invoice).where(eq(invoice.orderId, ord.id));
  if (inv && !inv.fileId) {
    await ensureInvoiceFile(ord.id).catch(() => null);
    [inv] = await db().select().from(invoice).where(eq(invoice.orderId, ord.id));
  }
  return {
    number: ord.number,
    status: ord.status,
    paidAt: ord.paidAt?.toISOString() ?? null,
    subtotalPaise: ord.subtotalPaise,
    taxPaise: ord.taxPaise,
    totalPaise: ord.totalPaise,
    delivery: ord.delivery as Delivery,
    gstin: ord.gstin,
    items: items.map((i) => {
      const s = i.config as OrderSnapshot;
      return {
        jobNumber: i.jobNumber,
        stage: i.stage,
        flag: i.flag,
        product: s.product.name,
        size: `${s.size.widthMm} × ${s.size.heightMm} mm`,
        options: s.options.map((o) => ({ label: o.label, answer: o.answer })),
        qty: i.qty,
        totalPaise: i.totalPaise,
      };
    }),
    invoice: inv ? { number: inv.number, fileId: inv.fileId } : null,
  };
}

/** A short-lived link to the invoice PDF (the customer's own order only). */
export async function invoiceLink(actor: { id: string }, number: string) {
  const o = await getOrderByNumber(actor, number);
  if (!o.invoice?.fileId) throw notFound('The invoice is not ready yet.');
  const [f] = await db().select().from(file).where(eq(file.id, o.invoice.fileId));
  const storage = await import('./storage');
  return {
    url: await storage.presignDownload(f.objectKey, {
      fileName: f.originalName,
      disposition: 'attachment',
      contentType: f.mimeType,
      expiresInSeconds: DOWNLOAD_URL_SECONDS,
    }),
    name: f.originalName,
  };
}
