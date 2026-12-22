'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Scene, SceneElement } from '@/lib/design/scene';
import { isEditable, updateElement } from '@/lib/design/scene-ops';
import type { Rendered } from '@/lib/design/svg';
import { SvgTree } from './SvgTree';
import styles from '@/styles/modules/components/designer.module.css';

/**
 * The drawing area. It shows what the renderer made and turns pointer and touch gestures into
 * scene changes: move, resize from a corner, rotate from the knob. Every change is held inside
 * the safe area (D45); the server checks the same rule again.
 */
type Gesture =
  | { kind: 'move'; id: string; startX: number; startY: number; origin: SceneElement }
  | { kind: 'resize'; id: string; corner: [number, number]; origin: SceneElement }
  | { kind: 'rotate'; id: string; origin: SceneElement };

const MIN_MM = 2;
const HANDLE_PX = 9; // visible handle radius
const TOUCH_PX = 22; // invisible hit radius, so a thumb can grab it
const KNOB_PX = 34; // rotate knob distance above the box

type Props = {
  scene: Scene;
  rendered: Rendered;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onBegin: () => void;
  onLive: (scene: Scene) => void;
  onEnd: () => void;
  label: string;
};

export function Canvas({ scene, rendered, selectedId, onSelect, onBegin, onLive, onEnd, label }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const selected = scene.elements.find((e) => e.id === selectedId);

  const b = scene.bleedMm;
  const vbW = scene.widthMm + 2 * b;
  const vbH = scene.heightMm + 2 * b;

  /** Pointer position in millimetres on the artboard. */
  const toMm = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  // Millimetres per screen pixel, so handles keep one size however the artboard is scaled.
  const [px, setPx] = useState(0.2);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => svg.clientWidth && setPx(vbW / svg.clientWidth);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(svg);
    return () => watcher.disconnect();
  }, [vbW]);

  const start = (g: Gesture, e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    gesture.current = g;
    svgRef.current?.setPointerCapture(e.pointerId);
    onBegin();
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const hit = (e.target as Element).closest('[data-element-id]');
    const id = hit?.getAttribute('data-element-id') ?? null;
    onSelect(id);
    const el = scene.elements.find((x) => x.id === id);
    if (el && isEditable(el)) {
      const p = toMm(e);
      start({ kind: 'move', id: el.id, startX: p.x, startY: p.y, origin: el }, e);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g) return;
    const p = toMm(e);
    const o = g.origin;
    if (g.kind === 'move') {
      onLive(updateElement(scene, g.id, { xMm: o.xMm + p.x - g.startX, yMm: o.yMm + p.y - g.startY }));
      return;
    }
    const cx = o.xMm + o.widthMm / 2;
    const cy = o.yMm + o.heightMm / 2;
    if (g.kind === 'rotate') {
      let deg = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
      // snap to 15 degrees; hold Alt for a free angle
      if (!e.altKey) deg = Math.round(deg / 15) * 15;
      deg = ((((deg + 180) % 360) + 360) % 360) - 180;
      onLive(updateElement(scene, g.id, { rotationDeg: deg }));
      return;
    }
    // resize: work in the element's own (un-rotated) frame, keeping the opposite corner still
    const a = (o.rotationDeg * Math.PI) / 180;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const lx = dx * Math.cos(-a) - dy * Math.sin(-a);
    const ly = dx * Math.sin(-a) + dy * Math.cos(-a);
    const [sx, sy] = g.corner;
    const anchorX = (-sx * o.widthMm) / 2;
    const anchorY = (-sy * o.heightMm) / 2;
    let w = Math.max(MIN_MM, sx * (lx - anchorX));
    let h = Math.max(MIN_MM, sy * (ly - anchorY));
    if (o.kind === 'image') {
      // pictures keep their proportions
      const ratio = o.widthMm / o.heightMm;
      if (w / ratio > h) h = w / ratio;
      else w = h * ratio;
    }
    const ncx = anchorX + (sx * w) / 2;
    const ncy = anchorY + (sy * h) / 2;
    const wx = cx + ncx * Math.cos(a) - ncy * Math.sin(a);
    const wy = cy + ncx * Math.sin(a) + ncy * Math.cos(a);
    onLive(updateElement(scene, g.id, { xMm: wx - w / 2, yMm: wy - h / 2, widthMm: w, heightMm: h }));
  };

  const finish = () => {
    if (!gesture.current) return;
    gesture.current = null;
    onEnd();
  };

  const handles = useMemo(() => {
    if (!selected || !isEditable(selected)) return null;
    return selected;
  }, [selected]);

  return (
    <svg
      ref={svgRef}
      className={styles.canvas}
      viewBox={`${-b} ${-b} ${vbW} ${vbH}`}
      role="img"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <SvgTree node={{ ...rendered.node, tag: 'g', attrs: {} }} />
      {handles && (
        <g
          data-handles
          transform={`translate(${handles.xMm + handles.widthMm / 2} ${handles.yMm + handles.heightMm / 2}) rotate(${handles.rotationDeg})`}
        >
          <rect className={styles.selection} x={-handles.widthMm / 2} y={-handles.heightMm / 2} width={handles.widthMm} height={handles.heightMm} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          {(
            [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ] as [number, number][]
          ).map(([sx, sy]) => (
            <g key={`${sx}${sy}`} transform={`translate(${(sx * handles.widthMm) / 2} ${(sy * handles.heightMm) / 2})`} className={styles.handle} onPointerDown={(e) => start({ kind: 'resize', id: handles.id, corner: [sx, sy], origin: handles }, e)}>
              <circle r={TOUCH_PX * px} fill="transparent" />
              <circle r={HANDLE_PX * px} className={styles.handleDot} />
            </g>
          ))}
          <line className={styles.selection} x1={0} y1={-handles.heightMm / 2} x2={0} y2={-handles.heightMm / 2 - KNOB_PX * px} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <g transform={`translate(0 ${-handles.heightMm / 2 - KNOB_PX * px})`} className={styles.handle} onPointerDown={(e) => start({ kind: 'rotate', id: handles.id, origin: handles }, e)}>
            <circle r={TOUCH_PX * px} fill="transparent" />
            <circle r={HANDLE_PX * px} className={styles.handleDot} />
          </g>
        </g>
      )}
    </svg>
  );
}
