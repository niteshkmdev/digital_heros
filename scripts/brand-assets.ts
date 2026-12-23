/**
 * Makes the favicon, app icons and the default share image from the brand mark (three
 * process-colour dots). Run `node --import tsx scripts/brand-assets.ts` after changing the mark.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const dots = `<circle cx="11" cy="11" r="8" fill="#007fa8"/>
<circle cx="17" cy="11" r="8" fill="#c40f5e" style="mix-blend-mode:multiply"/>
<circle cx="14" cy="17" r="8" fill="#f5c400" style="mix-blend-mode:multiply"/>`;

/** `pad` is the empty border, in the mark's 28-unit grid; a background makes the icon opaque. */
const mark = (px: number, pad = 0, background?: string) => {
  const side = 28 + 2 * pad;
  const bg = background ? `<rect x="${-pad}" y="${-pad}" width="${side}" height="${side}" fill="${background}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${-pad} ${-pad} ${side} ${side}">${bg}<g style="isolation:isolate">${dots}</g></svg>`;
};
const png = (svg: string) => sharp(Buffer.from(svg)).png().toBuffer();

/** An .ico file is a small directory followed by PNG images. */
function ico(images: { px: number; data: Buffer }[]) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ px, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(px, at);
    head.writeUInt8(px, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const share = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#f3f4f6"/>
<g transform="translate(96 96) scale(5)" style="isolation:isolate">${dots}</g>
<g font-family="Arial, Helvetica, sans-serif" fill="#171e2f">
<text x="96" y="390" font-size="104" font-weight="bold">PressHouse</text>
<text x="100" y="465" font-size="40">Labels, race numbers, stamps, trophies and laser-cut work.</text>
<text x="100" y="525" font-size="40" fill="#4a5368">Live prices. You approve a proof before we print.</text>
</g>
<rect y="610" width="400" height="20" fill="#007fa8"/><rect x="400" y="610" width="400" height="20" fill="#c40f5e"/><rect x="800" y="610" width="400" height="20" fill="#f5c400"/>
</svg>`;

async function main() {
  mkdirSync('public/icons', { recursive: true });
  writeFileSync('src/app/icon.svg', mark(28));
  const sizes = [16, 32, 48];
  writeFileSync('src/app/favicon.ico', ico(await Promise.all(sizes.map(async (px) => ({ px, data: await png(mark(px)) })))));
  writeFileSync('src/app/apple-icon.png', await png(mark(180, 4, '#ffffff')));
  writeFileSync('public/icons/icon-192.png', await png(mark(192, 2)));
  writeFileSync('public/icons/icon-512.png', await png(mark(512, 2)));
  // maskable icons are cropped to a circle by some systems, so the mark sits well inside
  writeFileSync('public/icons/maskable-512.png', await png(mark(512, 8, '#ffffff')));
  writeFileSync('src/app/opengraph-image.png', await png(share));
  writeFileSync('src/app/opengraph-image.alt.txt', 'PressHouse: custom printing, priced live, proof before print');
}

void main();
