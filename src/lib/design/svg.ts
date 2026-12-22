import { fontKey, type FontSet } from './font-loader';
import { isLowResolution } from './geometry';
import type { ImageElement, Scene, SceneElement, ShapeElement, TextElement } from './scene';
import { drawText } from './text';

/**
 * The one renderer (D44). It turns a scene into a small tree of SVG nodes; the browser draws that
 * tree as React elements and the print engine writes it out as an SVG string, so preview and
 * print come from the same code and cannot drift apart.
 */
export type SvgNode = { tag: string; attrs: Record<string, string | number>; children?: (SvgNode | string)[] };

export type RenderOptions = {
  /** `print` includes the bleed and no guides; `preview` is for screens */
  mode: 'preview' | 'print';
  fonts: FontSet;
  /** where to load an image from; null leaves it out */
  imageHref: (fileId: string) => string | null;
  /** fills text that has a CSV column, for one row of a merge */
  csvRow?: Record<string, string>;
  /** draw cut line, safe area and bleed (preview only) */
  guides?: boolean;
  productDpi?: number;
  /** added to clip-path ids, so several drawings can sit on one page (template thumbnails) */
  idSuffix?: string;
};

export type ElementReport = { id: string; sizePt?: number; trackingEm?: number; overflow?: boolean; missing?: string[]; lowResolution?: boolean; skipped?: string };
export type Rendered = { node: SvgNode; report: Record<string, ElementReport> };

const el = (tag: string, attrs: SvgNode['attrs'], children?: SvgNode['children']): SvgNode => ({ tag, attrs, ...(children && { children }) });
const r = (v: number) => Math.round(v * 1000) / 1000;

/** The trim outline, drawn as a path so rounded and oval shapes follow the same rules everywhere. */
function trimPath(scene: Pick<Scene, 'widthMm' | 'heightMm' | 'shape' | 'cornerMm'>, inset = 0): string {
  const x = inset;
  const y = inset;
  const w = scene.widthMm - 2 * inset;
  const h = scene.heightMm - 2 * inset;
  if (w <= 0 || h <= 0) return '';
  if (scene.shape === 'round' || scene.shape === 'oval') {
    const rx = w / 2;
    const ry = h / 2;
    return `M${r(x)} ${r(y + ry)}A${r(rx)} ${r(ry)} 0 1 1 ${r(x + w)} ${r(y + ry)}A${r(rx)} ${r(ry)} 0 1 1 ${r(x)} ${r(y + ry)}Z`;
  }
  const c = Math.max(0, Math.min(scene.cornerMm - inset, w / 2, h / 2));
  if (c <= 0) return `M${r(x)} ${r(y)}H${r(x + w)}V${r(y + h)}H${r(x)}Z`;
  return `M${r(x + c)} ${r(y)}H${r(x + w - c)}A${r(c)} ${r(c)} 0 0 1 ${r(x + w)} ${r(y + c)}V${r(y + h - c)}A${r(c)} ${r(c)} 0 0 1 ${r(x + w - c)} ${r(y + h)}H${r(x + c)}A${r(c)} ${r(c)} 0 0 1 ${r(x)} ${r(y + h - c)}V${r(y + c)}A${r(c)} ${r(c)} 0 0 1 ${r(x + c)} ${r(y)}Z`;
}

const place = (e: SceneElement) => `translate(${r(e.xMm)} ${r(e.yMm)})${e.rotationDeg ? ` rotate(${r(e.rotationDeg)} ${r(e.widthMm / 2)} ${r(e.heightMm / 2)})` : ''}`;
const hit = (e: SceneElement) => el('rect', { width: r(e.widthMm), height: r(e.heightMm), fill: 'transparent', 'data-hit': 1 });

function renderText(e: TextElement, o: RenderOptions, report: Record<string, ElementReport>): SvgNode | null {
  const font = o.fonts.get(fontKey(e.font, e.weight));
  if (!font) {
    report[e.id] = { id: e.id, skipped: 'font not loaded' };
    return null;
  }
  // a CSV column replaces the typed text for this row
  const text = e.csvColumn && o.csvRow && e.csvColumn in o.csvRow ? o.csvRow[e.csvColumn] : e.text;
  const drawn = drawText(font, text, { sizePt: e.sizePt, minPt: e.minPt, trackingEm: e.trackingEm, fit: e.fit, widthMm: e.widthMm, heightMm: e.heightMm, align: e.align });
  report[e.id] = { id: e.id, sizePt: drawn.sizePt, trackingEm: drawn.trackingEm, overflow: drawn.overflow, missing: drawn.missing };
  return el('g', { 'data-element-id': e.id, transform: place(e) }, [...(o.mode === 'preview' ? [hit(e)] : []), ...(drawn.d ? [el('path', { d: drawn.d, fill: e.colour })] : [])]);
}

function renderImage(e: ImageElement, o: RenderOptions, report: Record<string, ElementReport>): SvgNode | null {
  const href = e.fileId ? o.imageHref(e.fileId) : null;
  report[e.id] = { id: e.id, lowResolution: Boolean(e.fileId && o.productDpi && isLowResolution(e, o.productDpi)) };
  if (!href) {
    // an empty slot shows a dashed frame while editing and prints nothing
    if (o.mode === 'print') return null;
    return el('g', { 'data-element-id': e.id, transform: place(e) }, [
      hit(e),
      el('rect', { width: r(e.widthMm), height: r(e.heightMm), fill: 'none', stroke: '#8B93A5', 'stroke-width': 0.4, 'stroke-dasharray': '2 1.5' }),
    ]);
  }
  return el('g', { 'data-element-id': e.id, transform: place(e) }, [
    ...(o.mode === 'preview' ? [hit(e)] : []),
    el('image', { href, width: r(e.widthMm), height: r(e.heightMm), preserveAspectRatio: 'xMidYMid meet' }),
  ]);
}

function renderShape(e: ShapeElement, o: RenderOptions): SvgNode {
  const paint = { fill: e.fill ?? 'none', stroke: e.stroke ?? 'none', 'stroke-width': r(e.strokeMm) };
  const w = r(e.widthMm);
  const h = r(e.heightMm);
  const shape =
    e.form === 'ellipse'
      ? el('ellipse', { cx: r(e.widthMm / 2), cy: r(e.heightMm / 2), rx: r(e.widthMm / 2), ry: r(e.heightMm / 2), ...paint })
      : e.form === 'line'
        ? el('line', { x1: 0, y1: r(e.heightMm / 2), x2: w, y2: r(e.heightMm / 2), ...paint, stroke: e.stroke ?? e.fill ?? 'none' })
        : el('rect', { width: w, height: h, ...paint });
  return el('g', { 'data-element-id': e.id, transform: place(e) }, [...(o.mode === 'preview' ? [hit(e)] : []), shape]);
}

/** Cut line, safe area and bleed, drawn over the artwork while editing. */
function guides(scene: Scene): SvgNode {
  const line = { fill: 'none', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' } as const;
  return el('g', { 'data-guides': 1, 'pointer-events': 'none' }, [
    el('rect', { x: -scene.bleedMm, y: -scene.bleedMm, width: r(scene.widthMm + 2 * scene.bleedMm), height: r(scene.heightMm + 2 * scene.bleedMm), ...line, stroke: '#8B93A5', 'stroke-width': 1, 'stroke-dasharray': '4 3' }),
    el('path', { d: trimPath(scene), ...line, stroke: '#C40F5E', 'stroke-width': 1.5 }),
    el('path', { d: trimPath(scene, scene.safeMm), ...line, stroke: '#007FA8', 'stroke-width': 1, 'stroke-dasharray': '5 3' }),
  ]);
}

export function buildSvg(scene: Scene, o: RenderOptions): Rendered {
  const report: Record<string, ElementReport> = {};
  const b = scene.bleedMm;
  const viewBox = `${-b} ${-b} ${r(scene.widthMm + 2 * b)} ${r(scene.heightMm + 2 * b)}`;
  const sizeAttrs: Record<string, string> = o.mode === 'print' ? { width: `${r(scene.widthMm + 2 * b)}mm`, height: `${r(scene.heightMm + 2 * b)}mm` } : {};

  const sfx = o.idSuffix ?? '';
  const drawn: SvgNode[] = [];
  for (const e of scene.elements) {
    const node = e.kind === 'text' ? renderText(e, o, report) : e.kind === 'image' ? renderImage(e, o, report) : renderShape(e, o);
    if (node) drawn.push(node);
  }

  // print files keep the bleed; on screen the artwork is cut to the final shape unless guides are on
  const clip = o.mode === 'print' || o.guides ? 'bleed' : 'trim';
  const bg = 'colour' in scene.background ? scene.background.colour : null;
  const bgHref = 'fileId' in scene.background ? o.imageHref(scene.background.fileId) : null;
  const background: SvgNode[] = [
    ...(bg ? [el('rect', { x: -b, y: -b, width: r(scene.widthMm + 2 * b), height: r(scene.heightMm + 2 * b), fill: bg })] : []),
    ...(bgHref ? [el('image', { href: bgHref, x: -b, y: -b, width: r(scene.widthMm + 2 * b), height: r(scene.heightMm + 2 * b), preserveAspectRatio: 'xMidYMid slice' })] : []),
  ];

  const node = el('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox, ...sizeAttrs }, [
    el('defs', {}, [
      el('clipPath', { id: `clip-trim${sfx}` }, [el('path', { d: trimPath(scene) })]),
      el('clipPath', { id: `clip-bleed${sfx}` }, [el('rect', { x: -b, y: -b, width: r(scene.widthMm + 2 * b), height: r(scene.heightMm + 2 * b) })]),
    ]),
    el('g', { 'clip-path': `url(#clip-${clip}${sfx})` }, [...background, ...drawn]),
    ...(o.mode === 'preview' && o.guides ? [guides(scene)] : []),
  ]);
  return { node, report };
}

/* ---------- writing a tree out as text (print engine, tests) ---------- */

const esc = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function serializeSvg(node: SvgNode | string): string {
  if (typeof node === 'string') return esc(node);
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
  if (!node.children?.length) return `<${node.tag}${attrs}/>`;
  return `<${node.tag}${attrs}>${node.children.map(serializeSvg).join('')}</${node.tag}>`;
}
