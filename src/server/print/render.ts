import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import SVGtoPDF from 'svg-to-pdfkit';
import { setFontSource } from '@/lib/design/font-loader';
import type { SvgNode } from '@/lib/design/svg';
import { serializeSvg } from '@/lib/design/svg';
import { badRequest } from '@/server/api/errors';

/**
 * The two print formats (D52). Both start from the one print SVG that `buildSvg()` makes, the
 * same tree the designer previews (D44), so a file cannot differ from what the customer approved.
 */
const PT_PER_MM = 72 / 25.4;
export const MAX_PNG_SIDE_PX = 12_000;

let fontsReady = false;
/** The server reads the font files from `public/fonts/` (the browser downloads the same files). */
export function registerServerFonts() {
  if (fontsReady) return;
  setFontSource(async (url) => {
    const bytes = await readFile(path.join(process.cwd(), 'public', url));
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  });
  fontsReady = true;
}

export type PageSize = { widthMm: number; heightMm: number; bleedMm: number };

/** Vector PDF: one page, trim plus bleed, with the TrimBox and BleedBox printers use to find the cut. */
export function renderPdf(node: SvgNode, page: PageSize, title: string): Promise<Uint8Array> {
  const w = (page.widthMm + 2 * page.bleedMm) * PT_PER_MM;
  const h = (page.heightMm + 2 * page.bleedMm) * PT_PER_MM;
  const doc = new PDFDocument({ size: [w, h], margin: 0, info: { Title: title, Producer: 'PressHouse' } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const finished = new Promise<Uint8Array>((resolve, reject) => {
    doc.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on('error', reject);
  });
  // the file's own box is the bleed box; the trim box is the same page pulled in by the bleed
  const b = page.bleedMm * PT_PER_MM;
  const dict = (doc.page as unknown as { dictionary: { data: Record<string, unknown> } }).dictionary.data;
  dict.BleedBox = [0, 0, w, h];
  dict.TrimBox = [b, b, w - b, h - b];
  SVGtoPDF(doc, serializeSvg(node), 0, 0, { width: w, height: h, assumePt: false });
  doc.end();
  return finished;
}

/** PNG at the product's dpi, trim plus bleed, with the dpi written into the file. */
export async function renderPng(node: SvgNode, page: PageSize, dpi: number): Promise<Uint8Array> {
  const widthPx = Math.round(((page.widthMm + 2 * page.bleedMm) / 25.4) * dpi);
  const heightPx = Math.round(((page.heightMm + 2 * page.bleedMm) / 25.4) * dpi);
  if (widthPx > MAX_PNG_SIDE_PX || heightPx > MAX_PNG_SIDE_PX)
    throw badRequest(`A PNG at ${dpi} dpi would be ${widthPx} × ${heightPx} px; the limit is ${MAX_PNG_SIDE_PX} px a side. Make the PDF instead.`);
  // pixel sizes without units, so the renderer draws exactly this many pixels
  const sized: SvgNode = { ...node, attrs: { ...node.attrs, width: widthPx, height: heightPx } };
  const png = await sharp(Buffer.from(serializeSvg(sized)), { density: 72 })
    .png()
    .withMetadata({ density: dpi })
    .toBuffer();
  return new Uint8Array(png);
}

/** A picture as a data link. Vector logos become pictures at the output resolution (D53). */
export async function pictureHref(bytes: Uint8Array, ext: string, widthMm: number, dpi: number): Promise<string> {
  if (ext === 'svg') {
    const px = Math.min(MAX_PNG_SIDE_PX, Math.max(64, Math.round((widthMm / 25.4) * dpi)));
    const png = await sharp(Buffer.from(bytes), { density: 300 }).resize({ width: px }).png().toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  }
  const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  // pdfkit reads PNG and JPEG only; WebP is converted
  if (ext === 'webp') return `data:image/png;base64,${(await sharp(Buffer.from(bytes)).png().toBuffer()).toString('base64')}`;
  return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
}
