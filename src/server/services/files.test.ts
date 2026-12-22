import { describe, expect, it } from 'vitest';
import { ApiError } from '@/server/api/errors';
import { assertCanUpload, canDownload, objectKeyFor } from './files';

const admin = { id: 'a1', role: 'admin' };
const alice = { id: 'u1', role: 'member' };
const bob = { id: 'u2', role: 'member' };

describe('canDownload (D35)', () => {
  it('lets an owner and an admin fetch customer files, nobody else', () => {
    const row = { purpose: 'artwork', ownerId: 'u1' } as const;
    expect(canDownload(row, alice)).toBe(true);
    expect(canDownload(row, admin)).toBe(true);
    expect(canDownload(row, bob)).toBe(false);
  });

  it('never lets a customer fetch a production file, even one with their id on it', () => {
    expect(canDownload({ purpose: 'output', ownerId: 'u1' }, alice)).toBe(false);
    expect(canDownload({ purpose: 'output', ownerId: null }, alice)).toBe(false);
    expect(canDownload({ purpose: 'output', ownerId: null }, admin)).toBe(true);
  });

  it('shows template backgrounds to any signed-in user', () => {
    expect(canDownload({ purpose: 'template_background', ownerId: 'a1' }, bob)).toBe(true);
  });

  it('gives a customer their own proof and invoice, but not another customer’s', () => {
    expect(canDownload({ purpose: 'proof', ownerId: 'u1' }, alice)).toBe(true);
    expect(canDownload({ purpose: 'invoice', ownerId: 'u1' }, bob)).toBe(false);
  });

  it('treats an unknown role as no access', () => {
    expect(canDownload({ purpose: 'artwork', ownerId: 'u1' }, { id: 'zz', role: 'ghost' })).toBe(false);
  });
});

describe('assertCanUpload', () => {
  const status = (fn: () => void) => {
    try {
      fn();
      return 200;
    } catch (error) {
      return error instanceof ApiError ? error.status : 500;
    }
  };

  it('lets customers upload their own material', () => {
    for (const purpose of ['artwork', 'logo', 'csv', 'avatar'] as const) expect(status(() => assertCanUpload(purpose, alice))).toBe(200);
  });
  it('keeps template backgrounds to admins', () => {
    expect(status(() => assertCanUpload('template_background', alice))).toBe(403);
    expect(status(() => assertCanUpload('template_background', admin))).toBe(200);
  });
  it('keeps proof uploads to staff', () => {
    expect(status(() => assertCanUpload('proof', alice))).toBe(403);
    expect(status(() => assertCanUpload('proof', admin))).toBe(200);
  });
  it('refuses uploads of files only the system makes, even for admins', () => {
    for (const purpose of ['invoice', 'output'] as const) expect(status(() => assertCanUpload(purpose, admin))).toBe(403);
  });
});

describe('objectKeyFor', () => {
  it('follows purpose/owner/yyyy/mm/id/name', () => {
    const key = objectKeyFor({ purpose: 'logo', ownerId: 'u1', id: 'f1', slugName: 'club.png', at: new Date('2027-01-06T10:00:00Z') });
    expect(key).toBe('logo/u1/2027/01/f1/club.png');
  });
  it('files the system makes go under "system"', () => {
    expect(objectKeyFor({ purpose: 'output', ownerId: null, id: 'f2', slugName: 'job.pdf', at: new Date('2027-12-31T23:59:59Z') })).toBe(
      'output/system/2027/12/f2/job.pdf',
    );
  });
});
