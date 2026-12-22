import { describe, expect, it } from 'vitest';
import { noticeEmail, type NoticeData, type NoticeKind } from './email-templates';

const base: NoticeData = {
  name: 'Ananya',
  orderNumber: 'PH-2040',
  jobNumber: 'PH-2040-1',
  product: 'Race and event numbers',
  qty: 100,
  total: '₹1,870.30',
  jobs: [
    { jobNumber: 'PH-2040-1', product: 'Race and event numbers', qty: 100 },
    { jobNumber: 'PH-2040-2', product: 'Stamps', qty: 2 },
  ],
  version: 2,
  reason: 'Waiting for your logo',
  message: 'Make it bigger',
  customer: 'Ananya',
  url: 'http://localhost:3000/orders/PH-2040?a=1&b=2',
};

const KINDS: NoticeKind[] = [
  'order_paid',
  'proof_ready',
  'job_production',
  'job_completed',
  'job_on_hold',
  'job_cancelled',
  'staff_new_order',
  'staff_approved',
  'staff_changes',
];

describe('noticeEmail', () => {
  it.each(KINDS)('%s has a subject, the link in html and text, and the job or order number', (kind) => {
    const mail = noticeEmail(kind, base);
    expect(mail.subject).toMatch(/PH-2040/);
    expect(mail.html).toContain('a=1&amp;b=2');
    expect(mail.text).toContain(base.url);
  });

  it('lists every job in the order confirmation', () => {
    const mail = noticeEmail('order_paid', base);
    expect(mail.text).toContain('PH-2040-1: Race and event numbers × 100');
    expect(mail.text).toContain('PH-2040-2: Stamps × 2');
    expect(mail.text).toContain('₹1,870.30');
  });

  it('names the version only when it is not the first', () => {
    expect(noticeEmail('proof_ready', base).text).toContain('version 2');
    expect(noticeEmail('proof_ready', { ...base, version: 1 }).text).not.toContain('version');
  });

  it('gives the staff reason on hold and cancel, and leaves it out when there is none', () => {
    expect(noticeEmail('job_on_hold', base).text).toContain('Reason: Waiting for your logo');
    expect(noticeEmail('job_cancelled', { ...base, reason: null }).text).not.toContain('Reason');
  });

  it('carries the customer message to staff', () => {
    expect(noticeEmail('staff_changes', base).text).toContain('Make it bigger');
  });

  it('escapes names and reasons that contain markup', () => {
    const mail = noticeEmail('job_on_hold', { ...base, name: '<b>x</b>', reason: '<script>alert(1)</script>' });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toContain('<b>x</b>');
  });
});
