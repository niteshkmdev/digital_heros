import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { badRequest } from '@/server/api/errors';
import { env } from '@/server/env';

/**
 * The payment gateway (D62). With Razorpay keys set it talks to Razorpay. With all three blank,
 * outside production, a local stand-in plays the part with the same signature rules, so the whole
 * purchase can be run and tested offline. In production blank keys are an error: the stand-in can
 * never take a real order.
 */
export type GatewayOrder = { id: string };
export type Gateway = {
  mode: 'razorpay' | 'simulated';
  keyId: string;
  /** signs and checks the payment the browser returns */
  paymentSecret: string;
  webhookSecret: string;
  createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<GatewayOrder>;
};

const SIM = { keyId: 'rzp_sim_local', paymentSecret: 'simulated-payment-secret', webhookSecret: 'simulated-webhook-secret' } as const;

export function getGateway(source: Record<string, string | undefined> = process.env): Gateway {
  const keys = env(['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'], source);
  const set = [keys.RAZORPAY_KEY_ID, keys.RAZORPAY_KEY_SECRET, keys.RAZORPAY_WEBHOOK_SECRET].filter(Boolean).length;
  if (set === 3) {
    const client = new Razorpay({ key_id: keys.RAZORPAY_KEY_ID, key_secret: keys.RAZORPAY_KEY_SECRET });
    return {
      mode: 'razorpay',
      keyId: keys.RAZORPAY_KEY_ID,
      paymentSecret: keys.RAZORPAY_KEY_SECRET,
      webhookSecret: keys.RAZORPAY_WEBHOOK_SECRET,
      createOrder: async ({ amountPaise, receipt, notes }) => {
        const order = await client.orders.create({ amount: amountPaise, currency: 'INR', receipt, notes });
        return { id: order.id };
      },
    };
  }
  if (set > 0) throw new Error('Razorpay is half set up: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET must all be set, or all blank.');
  if (source.NODE_ENV === 'production')
    throw new Error('Payments are not set up: add the Razorpay keys. The local stand-in gateway is not allowed in production.');
  return { mode: 'simulated', ...SIM, createOrder: async () => ({ id: `order_sim_${randomBytes(9).toString('hex')}` }) };
}

/* ---------- signatures (pure, tested) ---------- */

const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** What Razorpay sends back to the browser: HMAC-SHA256 of `order_id|payment_id` with the key secret. */
export const signPayment = (orderId: string, paymentId: string, secret: string) => hmac(secret, `${orderId}|${paymentId}`);
export const verifyPayment = (orderId: string, paymentId: string, signature: string, secret: string) =>
  same(signPayment(orderId, paymentId, secret), signature);

/** The webhook signature covers the exact raw body, so it must be checked before parsing. */
export const signWebhook = (rawBody: string, secret: string) => hmac(secret, rawBody);
export const verifyWebhook = (rawBody: string, signature: string | null, secret: string) =>
  Boolean(signature) && same(signWebhook(rawBody, secret), signature!);

/** Only the stand-in can make payments on request. */
export function requireSimulated(): Gateway {
  const g = getGateway();
  if (g.mode !== 'simulated') throw badRequest('The stand-in gateway is switched off.', 'not_available');
  return g;
}
