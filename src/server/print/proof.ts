import 'server-only';
import sharp from 'sharp';
import type { FontSet } from '@/lib/design/font-loader';
import { fontKey } from '@/lib/design/font-loader';
import type { Scene } from '@/lib/design/scene';
import { buildSvg, serializeSvg, type SvgNode } from '@/lib/design/svg';
import { drawText } from '@/lib/design/text';

/**
 * The automatic proof (D68): one PNG sheet with a heading and the artwork cut to its final shape.
 * A list job shows several sample rows, each labelled. Text is drawn as outlines like everywhere
 * else, so the server needs no installed fonts and the sheet matches the print file.
 */
export type ProofSample = { label: string; row?: Record<string, string> };
export type ProofInput = {
  scene: Scene;
  fonts: FontSet;
  pictures: Map<string, string>;
  heading: string;
  samples: ProofSample[];
  productDpi: number;
};

const INK = '#171E2F';
const SHEET = '#F3F4F6';
const PAD = 8; // mm
const HEADING_H = 9;
const LABEL_H = 5;
const GAP = 6;
const TARGET_PX = 1800;

const g = (x: number, y: number, children: SvgNode[]): SvgNode => ({ tag: 'g', attrs: { transform: `translate(${x} ${y})` }, children });

/** A line of text as a filled outline inside a box of the given size. */
function label(fonts: FontSet, text: string, widthMm: number, heightMm: number, sizePt: number, align: 'left' | 'center'): SvgNode | null {
  const font = fonts.get(fontKey('Jost', 600));
  if (!font || !text) return null;
  const d = drawText(font, text, { sizePt, minPt: 3, trackingEm: 0, fit: 'shrink', widthMm, heightMm, align }).d;
  return d ? { tag: 'path', attrs: { d, fill: INK } } : null;
}

export async function renderProofSheet(input: ProofInput): Promise<Uint8Array> {
  const { scene, samples } = input;
  const cols = samples.length > 1 ? 2 : 1;
  const rows = Math.ceil(samples.length / cols);
  const cellW = scene.widthMm;
  const cellH = scene.heightMm + LABEL_H + 1;
  // a narrow artwork would make an unreadable heading, so the sheet is at least 90 mm wide
  const width = Math.max(90, 2 * PAD + cols * cellW + (cols - 1) * GAP);
  const height = 2 * PAD + HEADING_H + rows * cellH + (rows - 1) * GAP;
  const left = (width - (cols * cellW + (cols - 1) * GAP)) / 2;

  const children: SvgNode[] = [{ tag: 'rect', attrs: { width, height, fill: SHEET } }];
  const heading = label(input.fonts, input.heading, width - 2 * PAD, HEADING_H - 2, 12, 'left');
  if (heading) children.push(g(PAD, PAD - 2, [heading]));

  samples.forEach((sample, i) => {
    const x = left + (i % cols) * (cellW + GAP);
    const y = PAD + HEADING_H + Math.floor(i / cols) * (cellH + GAP);
    const { node } = buildSvg(scene, {
      mode: 'preview',
      fonts: input.fonts,
      imageHref: (id) => input.pictures.get(id) ?? null,
      csvRow: sample.row,
      guides: false,
      productDpi: input.productDpi,
      idSuffix: `-s${i}`,
    });
    const b = scene.bleedMm;
    // the artwork's own drawing includes the bleed margin around the cut shape; place it so the cut shape lands on (x, y+label)
    const art: SvgNode = { ...node, attrs: { ...node.attrs, x: -b, y: -b, width: cellW + 2 * b, height: scene.heightMm + 2 * b } };
    const lab = label(input.fonts, sample.label, cellW, LABEL_H, 8, 'left');
    children.push(
      g(x, y, [
        ...(lab ? [lab] : []),
        // a white sheet behind square artwork; round and oval shapes show the sheet colour outside their edge
        g(0, LABEL_H + 1, [...(scene.shape === 'rect' ? [{ tag: 'rect', attrs: { width: cellW, height: scene.heightMm, fill: '#FFFFFF' } }] : []), art]),
      ]),
    );
  });

  const pxPerMm = Math.min(10, Math.max(3, TARGET_PX / width));
  const root: SvgNode = {
    tag: 'svg',
    attrs: { xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${width} ${height}`, width: Math.round(width * pxPerMm), height: Math.round(height * pxPerMm) },
    children,
  };
  const png = await sharp(Buffer.from(serializeSvg(root)), { density: 72 })
    .png()
    .toBuffer();
  return new Uint8Array(png);
}
