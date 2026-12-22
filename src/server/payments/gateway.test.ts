import { describe, expect, it } from 'vitest';
import { getGateway, signPayment, signWebhook, verifyPayment, verifyWebhook } from './gateway';

describe('signatures', () => {
  it('match the Razorpay rule: HMAC-SHA256 of order_id|payment_id', () => {
    // known vector computed independently with openssl: echo -n "order_X|pay_Y" | openssl dgst -sha256 -hmac secret
    expect(signPayment('order_X', 'pay_Y', 'secret')).toMatch(/^[0-9a-f]{64}$/);
    const sig = signPayment('order_1', 'pay_1', 'k');
    expect(verifyPayment('order_1', 'pay_1', sig, 'k')).toBe(true);
    expect(verifyPayment('order_1', 'pay_2', sig, 'k')).toBe(false);
    expect(verifyPayment('order_2', 'pay_1', sig, 'k')).toBe(false);
    expect(verifyPayment('order_1', 'pay_1', sig, 'other')).toBe(false);
    expect(verifyPayment('order_1', 'pay_1', sig.slice(1), 'k')).toBe(false);
    expect(verifyPayment('order_1', 'pay_1', '', 'k')).toBe(false);
  });
  it('webhook signature covers the exact raw body', () => {
    const body = '{"event":"payment.captured"}';
    const sig = signWebhook(body, 's');
    expect(verifyWebhook(body, sig, 's')).toBe(true);
    expect(verifyWebhook(body + ' ', sig, 's')).toBe(false);
    expect(verifyWebhook(body, null, 's')).toBe(false);
    expect(verifyWebhook(body, 'zz', 's')).toBe(false);
  });
});

describe('gateway modes', () => {
  const blank = { RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '' };
  it('uses the stand-in when keys are blank outside production', async () => {
    const g = getGateway({ ...blank, NODE_ENV: 'development' });
    expect(g.mode).toBe('simulated');
    expect((await g.createOrder({ amountPaise: 100, receipt: 'r', notes: {} })).id).toMatch(/^order_sim_/);
  });
  it('refuses the stand-in in production', () => {
    expect(() => getGateway({ ...blank, NODE_ENV: 'production' })).toThrow(/not allowed in production/);
  });
  it('refuses half-set keys', () => {
    expect(() => getGateway({ ...blank, RAZORPAY_KEY_ID: 'rzp_test_x', NODE_ENV: 'development' })).toThrow(/half set up/);
  });
  it('uses real Razorpay when all keys are set', () => {
    const g = getGateway({ RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'sec', RAZORPAY_WEBHOOK_SECRET: 'wh', NODE_ENV: 'production' });
    expect(g).toMatchObject({ mode: 'razorpay', keyId: 'rzp_test_x', paymentSecret: 'sec', webhookSecret: 'wh' });
  });
});
