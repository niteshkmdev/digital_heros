import { createElement, type ReactNode } from 'react';
import type { SvgNode } from '@/lib/design/svg';

/**
 * Draws the renderer's node tree (D44) as React elements. The print engine writes the same
 * tree out as text, so this is the only place that turns it into something on a screen.
 */
export function SvgTree({ node, keyPrefix = '' }: { node: SvgNode | string; keyPrefix?: string }): ReactNode {
  if (typeof node === 'string') return node;
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(node.attrs)) {
    // React wants camelCase for these SVG attributes
    props[name === 'clip-path' ? 'clipPath' : name === 'stroke-width' ? 'strokeWidth' : name === 'stroke-dasharray' ? 'strokeDasharray' : name === 'pointer-events' ? 'pointerEvents' : name === 'vector-effect' ? 'vectorEffect' : name] = value;
  }
  const kids = node.children?.map((child, i) => (typeof child === 'string' ? child : <SvgTree key={`${keyPrefix}${i}`} node={child} keyPrefix={`${keyPrefix}${i}.`} />));
  return createElement(node.tag, props, ...(kids ?? []));
}
