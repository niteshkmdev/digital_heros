import { describe, expect, it } from 'vitest';
import { CheckoutSchema, DeliverySchema, finalJobNumbers, plainMoney, provisionalJobNumber } from './checkout';

const good = { name: 'Asha Rao', phone: '+91 98765-43210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pin: '411001' };

describe('delivery', () => {
  it('accepts a normal address and keeps ten digits of the phone', () => {
    expect(DeliverySchema.parse(good).phone).toBe('9876543210');
    expect(DeliverySchema.parse({ ...good, phone: '09876543210' }).phone).toBe('9876543210');
  });
  it('rejects bad phone numbers and PIN codes with a message', () => {
    for (const phone of ['12345', '5876543210', 'abcdefghij']) expect(DeliverySchema.safeParse({ ...good, phone }).success).toBe(false);
    for (const pin of ['01234', '12345', '1234567', 'abcdef']) expect(DeliverySchema.safeParse({ ...good, pin }).success).toBe(false);
    expect(DeliverySchema.safeParse({ ...good, name: ' ' }).error?.issues[0].message).toBe('Enter the name.');
  });
});

describe('checkout input', () => {
  const base = { delivery: good, expectedTotalPaise: 1000 };
  it('treats an empty or missing GSTIN as none and checks the format otherwise', () => {
    expect(CheckoutSchema.parse({ ...base, gstin: '' }).gstin).toBeNull();
    expect(CheckoutSchema.parse(base).gstin).toBeNull();
    expect(CheckoutSchema.parse({ ...base, gstin: '27aabcu9603r1zm' }).gstin).toBe('27AABCU9603R1ZM');
    expect(CheckoutSchema.safeParse({ ...base, gstin: '123' }).success).toBe(false);
  });
  it('wants the total as whole paise', () => {
    expect(CheckoutSchema.safeParse({ ...base, expectedTotalPaise: 10.5 }).success).toBe(false);
    expect(CheckoutSchema.safeParse({ ...base, expectedTotalPaise: -1 }).success).toBe(false);
  });
});

describe('job numbers and money text', () => {
  it('one item keeps the order number, several are numbered (D21)', () => {
    expect(finalJobNumbers('PH-2041', 1)).toEqual(['PH-2041']);
    expect(finalJobNumbers('PH-2040', 3)).toEqual(['PH-2040-1', 'PH-2040-2', 'PH-2040-3']);
    expect(provisionalJobNumber('PH-2041', 2)).toBe('PH-2041-q2');
  });
  it('writes rupees in lakh grouping without the rupee sign', () => {
    expect(plainMoney(0)).toBe('INR 0.00');
    expect(plainMoney(720)).toBe('INR 7.20');
    expect(plainMoney(123456789)).toBe('INR 12,34,567.89');
    expect(plainMoney(-5)).toBe('-INR 0.05');
  });
});
