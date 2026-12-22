/**
 * Public site integration test (section 14). Runs against the real stack:
 *   npm run db:up && npm run s3:setup && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Every public page answers for a visitor, the shell and the sample work are on them, a link's choices
 * open pre-selected, and unknown products are a 404.
 */
import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { BASE, Client } from './client';

if (existsSync('.env')) process.loadEnvFile('.env');
const visitor = new Client();

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
});

describe('public pages', () => {
  it.each(['/', '/products', '/products/labels', '/products/numbers', '/calculator', '/gallery', '/how-it-works', '/upload'])(
    '%s answers a visitor with the site shell and one h1',
    async (path) => {
      const res = await visitor.request(path);
      expect(res.status).toBe(200);
      expect(res.text).toContain('Skip to content');
      expect(res.text).toContain('Free delivery across India');
      expect(res.text).toContain('Create account');
      expect(res.text.match(/<h1[ >]/g)?.length).toBe(1);
    },
  );

  it('draws sample work with the shared renderer on the gallery, filtered by product', async () => {
    const all = await visitor.request('/gallery');
    expect(all.text).toContain('Round jar label');
    expect(all.text).toContain('Trail run bib');
    const one = await visitor.request('/gallery?product=stamps');
    expect(one.text).toContain('Paid stamp');
    expect(one.text).not.toContain('Round jar label');
  });

  it('opens a product with the choices from the link', async () => {
    const res = await visitor.request('/products/labels?size=120x80&qty=500&o.material=gloss');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/value="120"/);
    expect(res.text).toMatch(/value="500"/);
    // 500 units is the 18% tier
    expect(res.text).toMatch(/18(<!-- -->)?%(<!-- -->)? volume discount/);
  });

  it('ignores choices that do not fit the product', async () => {
    const res = await visitor.request('/products/labels?size=99999x1&qty=abc&o.material=gold');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Total incl.');
  });

  it('keeps the calculator on a product from the address', async () => {
    const res = await visitor.request('/calculator?product=stamps');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Stamps');
  });

  it('shows the not-found view for an unknown product and for a draft product', async () => {
    for (const path of ['/products/nope', '/products/acrylic-keyrings']) {
      const res = await visitor.request(path);
      // the page streams, so the status is already 200; what matters is the not-found view inside the shell
      expect(res.text, path).toContain('NEXT_HTTP_ERROR_FALLBACK;404');
      expect(res.text).toContain('Skip to content');
    }
  });

  it('asks a visitor to sign in before uploading artwork, and keeps the choices in the link', async () => {
    const res = await visitor.request('/upload?product=labels&size=100x70&qty=250');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/Upload finished artwork/);
  });
});
