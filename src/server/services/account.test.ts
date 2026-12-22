import { describe, expect, it } from 'vitest';
import { OrdersQuery, ProfileSchema } from './account';

const ADDRESS = { name: 'Asha Rao', phone: '9876543210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pin: '411001' };

describe('ProfileSchema', () => {
  it('cleans a phone number typed with +91 and dashes', () => {
    expect(ProfileSchema.parse({ name: 'Asha Rao', phone: '+91 98765-43210' }).phone).toBe('9876543210');
  });
  it('allows no phone, no address and no GSTIN', () => {
    expect(ProfileSchema.parse({ name: 'Asha Rao' })).toEqual({ name: 'Asha Rao', phone: '', delivery: null, gstin: null });
    expect(ProfileSchema.parse({ name: 'Asha Rao', gstin: '' }).gstin).toBeNull();
  });
  it('upper-cases a GSTIN and refuses a bad one', () => {
    expect(ProfileSchema.parse({ name: 'Asha Rao', gstin: '27abcde1234f1z5' }).gstin).toBe('27ABCDE1234F1Z5');
    expect(ProfileSchema.safeParse({ name: 'Asha Rao', gstin: 'nope' }).success).toBe(false);
  });
  it('checks the saved address like checkout does', () => {
    expect(ProfileSchema.safeParse({ name: 'Asha Rao', delivery: ADDRESS }).success).toBe(true);
    expect(ProfileSchema.safeParse({ name: 'Asha Rao', delivery: { ...ADDRESS, pin: '12' } }).success).toBe(false);
  });
  it('needs a real name and a 10 digit phone when one is given', () => {
    expect(ProfileSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(ProfileSchema.safeParse({ name: 'Asha Rao', phone: '123' }).success).toBe(false);
  });
});

describe('OrdersQuery', () => {
  it('defaults to all, page 1', () => {
    expect(OrdersQuery.parse({})).toEqual({ view: 'all', page: 1 });
  });
  it('reads the page from a query string and refuses nonsense', () => {
    expect(OrdersQuery.parse({ view: 'open', page: '3' })).toEqual({ view: 'open', page: 3 });
    expect(OrdersQuery.safeParse({ view: 'nope' }).success).toBe(false);
    expect(OrdersQuery.safeParse({ page: '0' }).success).toBe(false);
  });
});
