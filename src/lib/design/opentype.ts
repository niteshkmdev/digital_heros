import * as ns from 'opentype.js';
import type { Font } from 'opentype.js';

/**
 * opentype.js ships as a UMD build for Node and an ES module for bundlers; depending on who
 * imports it, `parse` is either a named export or sits under `default`. One place sorts that out.
 */
type Api = { parse(buffer: ArrayBuffer): Font };
const api: Api = (ns as unknown as Api).parse ? (ns as unknown as Api) : (ns as unknown as { default: Api }).default;

export const parseFont = (buffer: ArrayBuffer): Font => api.parse(buffer);
export type { Font, Glyph, PathCommand } from 'opentype.js';
