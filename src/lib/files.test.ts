import { describe, expect, it } from 'vitest';
import { checkUpload, extensionOf, FILE_POLICY, slugifyName, UPLOADABLE_PURPOSES } from './files';

describe('slugifyName', () => {
  it.each([
    ['Café Logo (final).PNG', 'cafe-logo-final'],
    ['  My   Race__Numbers 2027 .pdf', 'my-race-numbers-2027'],
    ['ÅÄÖ-ñ.svg', 'aao-n'],
    ['.hidden', 'hidden'],
    ['日本語.png', 'file'],
    ['a.b.c.csv', 'a-b-c'],
  ])('%s -> %s', (name, slug) => expect(slugifyName(name)).toBe(slug));

  it('caps length and never ends with a dash', () => {
    const slug = slugifyName(`${'a'.repeat(59)} bbbb.png`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('extensionOf', () => {
  it('lowercases and treats jpeg as jpg', () => {
    expect(extensionOf('A.JPEG')).toBe('jpg');
    expect(extensionOf('a.Pdf')).toBe('pdf');
  });
  it('rejects unknown or missing extensions', () => {
    expect(extensionOf('virus.exe')).toBeNull();
    expect(extensionOf('noextension')).toBeNull();
    expect(extensionOf('archive.tar.gz')).toBeNull();
  });
});

describe('checkUpload', () => {
  it('accepts a normal PNG logo and picks the server-side content type', () => {
    expect(checkUpload('logo', 'club.PNG', 'image/png', 1000)).toEqual({ ok: true, ext: 'png', mime: 'image/png' });
  });
  it('accepts the odd types browsers send for .ai and .csv', () => {
    expect(checkUpload('artwork', 'x.ai', 'application/postscript', 10).ok).toBe(true);
    expect(checkUpload('artwork', 'x.ai', '', 10).ok).toBe(true);
    expect(checkUpload('csv', 'x.csv', 'application/vnd.ms-excel', 10).ok).toBe(true);
  });
  it('rejects a type the purpose does not take', () => {
    const result = checkUpload('avatar', 'x.pdf', 'application/pdf', 10);
    expect(result).toMatchObject({ ok: false });
  });
  it('rejects a name and type that disagree', () => {
    expect(checkUpload('logo', 'x.png', 'application/pdf', 10).ok).toBe(false);
  });
  it('enforces size limits per purpose, and the lower SVG cap', () => {
    expect(checkUpload('avatar', 'a.png', 'image/png', FILE_POLICY.avatar.maxBytes).ok).toBe(true);
    expect(checkUpload('avatar', 'a.png', 'image/png', FILE_POLICY.avatar.maxBytes + 1).ok).toBe(false);
    expect(checkUpload('artwork', 'a.svg', 'image/svg+xml', 11 * 1024 * 1024).ok).toBe(false);
    expect(checkUpload('artwork', 'a.pdf', 'application/pdf', 11 * 1024 * 1024).ok).toBe(true);
  });
  it('rejects empty and fractional sizes', () => {
    expect(checkUpload('logo', 'a.png', 'image/png', 0).ok).toBe(false);
    expect(checkUpload('logo', 'a.png', 'image/png', 1.5).ok).toBe(false);
  });
});

describe('policy', () => {
  it('never lets a browser start an upload for system-made files', () => {
    for (const purpose of ['invoice', 'output'] as const) expect(UPLOADABLE_PURPOSES).not.toContain(purpose);
  });
  it('lets only staff upload proofs, and then the customer may fetch them', () => {
    expect(FILE_POLICY.proof).toMatchObject({ upload: 'admin', download: 'owner' });
  });
  it('keeps production files admin-only', () => {
    expect(FILE_POLICY.output.download).toBe('admin');
  });
});
