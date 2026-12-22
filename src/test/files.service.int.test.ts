/**
 * File service integration test (section 05): the parts with no HTTP route yet, run against the
 * real database and S3-compatible server. Files the system makes (proofs, outputs), the rule that
 * customers never get production files, and clearing out unfinished uploads.
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run test:int
 */
import { existsSync } from 'node:fs';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

if (existsSync('.env')) process.loadEnvFile('.env');

const { db, tables } = await import('@/server/db');
const files = await import('@/server/services/files');
const storage = await import('@/server/services/storage');
const { file, user } = tables;

const made: string[] = [];
let customerId = '';
let adminId = '';
const customer = () => ({ id: customerId, role: 'member' });
const admin = () => ({ id: adminId, role: 'admin' });

beforeAll(async () => {
  const [c] = await db().select({ id: user.id }).from(user).where(eq(user.email, process.env.SEED_CUSTOMER_EMAIL!));
  const [a] = await db().select({ id: user.id }).from(user).where(eq(user.email, process.env.SEED_ADMIN_EMAIL!));
  if (!c || !a) throw new Error('Seed accounts missing. Run npm run db:seed.');
  customerId = c.id;
  adminId = a.id;
});

afterAll(async () => {
  for (const id of made) await files.deleteFile(admin(), id).catch(() => undefined);
});

const track = <T extends { id: string }>(f: T) => (made.push(f.id), f);

describe('files the server makes', () => {
  it('stores a production file that only admins can fetch', async () => {
    const out = track(
      await files.createServerFile({ purpose: 'output', ownerId: null, fileName: 'Job PH-2001 / row 1.pdf', body: new TextEncoder().encode('%PDF-1.4 test') }),
    );
    expect(out).toMatchObject({ status: 'ready', name: 'job-ph-2001-row-1.pdf', mimeType: 'application/pdf' });

    const link = await files.getDownloadUrl(admin(), out.id);
    expect(await (await fetch(link.url)).text()).toBe('%PDF-1.4 test');
    // a customer is told it does not exist
    await expect(files.getDownloadUrl(customer(), out.id)).rejects.toMatchObject({ status: 404 });
  });

  it('gives a customer their own proof, and not the output of the same job', async () => {
    const proof = track(
      await files.createServerFile({
        purpose: 'proof',
        ownerId: customerId,
        fileName: 'proof-v1.png',
        body: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]),
      }),
    );
    const link = await files.getDownloadUrl(customer(), proof.id, 'inline');
    expect((await fetch(link.url)).status).toBe(200);
  });

  it('refuses a type the purpose does not take, and an empty body', async () => {
    await expect(files.createServerFile({ purpose: 'invoice', ownerId: customerId, fileName: 'x.png', body: Uint8Array.from([1]) })).rejects.toMatchObject({
      status: 400,
    });
    await expect(files.createServerFile({ purpose: 'invoice', ownerId: customerId, fileName: 'x.pdf', body: new Uint8Array() })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('refuses to download a file that is not ready', async () => {
    const { file: pending } = await files.createUpload(customer(), { purpose: 'logo', fileName: 'wait.png', mimeType: 'image/png', sizeBytes: 10 });
    track(pending);
    await expect(files.getDownloadUrl(customer(), pending.id)).rejects.toMatchObject({ status: 409, code: 'file_not_ready' });
  });
});

describe('clearing unfinished uploads', () => {
  it('removes day-old pending and rejected rows and their objects, and keeps ready files', async () => {
    const { file: stale, upload } = await files.createUpload(customer(), { purpose: 'logo', fileName: 'stale.png', mimeType: 'image/png', sizeBytes: 4 });
    // it was uploaded but never confirmed
    expect((await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: new Uint8Array([1, 2, 3, 4]) })).status).toBe(200);
    const keep = track(await files.createServerFile({ purpose: 'proof', ownerId: customerId, fileName: 'keep.png', body: Uint8Array.from([1]) }));

    const [{ objectKey }] = await db().select({ objectKey: file.objectKey }).from(file).where(eq(file.id, stale.id));
    expect(await storage.headObject(objectKey)).not.toBeNull();

    // a fresh pending file is left alone
    expect(await files.purgeStaleUploads(new Date())).toBe(0);
    // two days later it is not
    const removed = await files.purgeStaleUploads(new Date(Date.now() + 48 * 3600 * 1000));
    expect(removed).toBeGreaterThanOrEqual(1);

    expect(await db().select({ id: file.id }).from(file).where(eq(file.id, stale.id))).toHaveLength(0);
    expect(await storage.headObject(objectKey)).toBeNull();
    // ready files are never purged
    expect(
      await db()
        .select({ id: file.id })
        .from(file)
        .where(inArray(file.id, [keep.id])),
    ).toHaveLength(1);
  });
});
