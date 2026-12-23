import sharp from 'sharp';
import { getShowcase } from '@/server/services/showcase';

const size = { width: 1200, height: 630 };

/**
 * The share card of a product: its sample drawing on the product, centred on the page colour.
 * A plain route, not the `opengraph-image` file, so the address is fixed and structured data can name it.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const work = (await getShowcase()).find((s) => s.product.slug === slug);
  if (!work) return new Response(null, { status: 404 });
  const art = await sharp(Buffer.from(work.mockup), { density: 200 }).resize({ width: 1080, height: 550, fit: 'inside' }).png().toBuffer();
  const png = await sharp({ create: { ...size, channels: 4, background: '#f3f4f6' } })
    .composite([{ input: art, gravity: 'centre' }])
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600, s-maxage=86400' } });
}
