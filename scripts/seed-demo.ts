/**
 * Demo jobs for the seed customer, spread across every stage. Local development only.
 *
 *   npm run db:up && npm run db:seed && npm run dev   (in another terminal)
 *   npm run db:seed:demo
 *
 * me go through the real API, like a buyer: save design, cart, stand-in payment, proof, stage moves. So proofs,
 * invoices, history and emails are real. Needs PAYMENTS_PROVIDER stand-in; real gateway has no "simulate".
 */
import { defaultSelection } from '../src/lib/pricing/defaults';
import { BASE, Client, type Json } from '../src/test/client';

type Then = 'proof' | 'changes' | 'production' | 'completed' | 'hold' | 'cancel';

const ADDRESS = { name: 'Asha Rao', phone: '9876543210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pin: '411001' };

// one order each; two lines = one order with two jobs
const ORDERS: { product: string; qty?: number; then: Then }[][] = [
  [{ product: 'labels', then: 'completed' }],
  [{ product: 'trophies', then: 'completed' }],
  [
    { product: 'numbers', qty: 200, then: 'production' },
    { product: 'event-wristbands', then: 'production' },
  ],
  [{ product: 'mtb-boards', then: 'production' }],
  [{ product: 'stamps', then: 'proof' }],
  [
    { product: 'medals', then: 'proof' },
    { product: 'award-plaques', then: 'changes' },
  ],
  [{ product: 'wooden-coasters', then: 'changes' }],
  [{ product: 'bottle-labels', then: 'hold' }],
  [{ product: 'name-plates', then: 'cancel' }],
  [{ product: 'die-cut-stickers', then: 'proof' }],
];

function ok(res: { status: number; json: Json; text: string }, what: string): Json {
  if (res.status >= 300) throw new Error(`${what}: ${res.status} ${res.text.slice(0, 400)}`);
  return res.json?.data;
}

async function main() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE)) throw new Error('Demo jobs are for a local server only.');
  const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_CUSTOMER_EMAIL, SEED_CUSTOMER_PASSWORD } = process.env;
  const owner = new Client();
  const customer = new Client();
  ok(await owner.signIn(SEED_ADMIN_EMAIL!, SEED_ADMIN_PASSWORD!), 'admin sign-in');
  ok(await customer.signIn(SEED_CUSTOMER_EMAIL!, SEED_CUSTOMER_PASSWORD!), 'customer sign-in');

  // run twice = no double data. --force adds another batch
  const have = ok(await customer.request('/api/v1/orders'), 'orders');
  if (have.total > 0 && !process.argv.includes('--force')) {
    console.log(`Customer already has ${have.total} job(s). Nothing added. Use --force to add another batch.`);
    return;
  }
  const cart = ok(await customer.request('/api/v1/cart'), 'cart');
  if (cart.items.length > 0) throw new Error('The customer cart is not empty. Empty it first, so the demo does not pay for your items.');

  for (const lines of ORDERS) {
    for (const line of lines) {
      const product = ok(await customer.request(`/api/v1/products/${line.product}`), line.product);
      const [template] = ok(await customer.request(`/api/v1/products/${line.product}/templates`), `${line.product} templates`).templates;
      const selection = defaultSelection(product.pricing);
      // design must be the template's own size: take that preset, or that free size
      const sizing = product.pricing.sizing;
      if (sizing.mode === 'preset') {
        const match = sizing.presets.find((p: Json) => p.widthMm === template.widthMm && p.heightMm === template.heightMm);
        selection.size = { preset: template.sizePresetCode ?? match?.code };
      } else if (sizing.mode === 'free') selection.size = { widthMm: template.widthMm, heightMm: template.heightMm };
      const design = ok(
        await customer.post('/api/v1/designs', {
          product: line.product,
          templateId: template.id,
          name: template.name,
          scene: template.scene,
          selection: { ...selection, ...(line.qty ? { qty: line.qty } : {}) },
        }),
        `${line.product} design`,
      );
      ok(await customer.post('/api/v1/cart/items', { designId: design.id }), `${line.product} cart`);
    }

    const total = ok(await customer.request('/api/v1/cart'), 'cart').totalPaise;
    const started = ok(await customer.post('/api/v1/checkout', { delivery: ADDRESS, expectedTotalPaise: total }), 'checkout');
    const sim = ok(await customer.post('/api/v1/checkout/simulate', { razorpayOrderId: started.gateway.orderId, outcome: 'success' }), 'pay');
    const paid = ok(
      await customer.post('/api/v1/checkout/verify', {
        razorpayOrderId: started.gateway.orderId,
        razorpayPaymentId: sim.paymentId,
        signature: sim.signature,
      }),
      'verify',
    );
    const order = ok(await customer.request(`/api/v1/orders/${paid.number}`), 'order');

    for (const item of order.items) {
      // order lines come back in no promised order, so match by product name
      const slugName = async (slug: string) => ok(await customer.request(`/api/v1/products/${slug}`), slug).name;
      let line = lines[0];
      for (const l of lines) if ((await slugName(l.product)) === item.product) line = l;

      const jobNumber = item.jobNumber as string;
      const staffId = ok(await owner.request(`/api/v1/admin/jobs?q=${jobNumber}`), 'job list').jobs.find((j: Json) => j.jobNumber === jobNumber).id;
      const decide = (body: Json) => customer.post(`/api/v1/jobs/${jobNumber}/proofs/1/decision`, body);

      if (line.then === 'changes') ok(await decide({ decision: 'changes_requested', message: 'Please make the name larger.' }), 'changes');
      if (line.then === 'production' || line.then === 'completed') ok(await decide({ decision: 'approved' }), 'approve');
      if (line.then === 'completed') ok(await owner.post(`/api/v1/admin/jobs/${staffId}/stage`, { to: 'completed' }), 'complete');
      if (line.then === 'hold') ok(await owner.post(`/api/v1/admin/jobs/${staffId}/flag`, { flag: 'on_hold', reason: 'Waiting for the bottle size.' }), 'hold');
      if (line.then === 'cancel')
        ok(await owner.post(`/api/v1/admin/jobs/${staffId}/flag`, { flag: 'cancelled', reason: 'Customer ordered it twice.' }), 'cancel');
      console.log(`${paid.number}  ${jobNumber}  ${item.product}: ${line.then}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
