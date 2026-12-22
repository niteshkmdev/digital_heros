import type { FileExtension } from '@/lib/files';

/**
 * Checks that a file's content matches the type its name claims (D34, D36).
 * The browser's content type and the extension are only claims; the first bytes are evidence.
 * This is not a virus scanner: it stops a renamed executable or script posing as artwork.
 */
export const HEAD_BYTES = 4096;

export type SniffResult = { ok: true } | { ok: false; reason: string };
const ok: SniffResult = { ok: true };
const bad = (reason: string): SniffResult => ({ ok: false, reason });

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((b, i) => bytes[at + i] === b);
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));

/** Raster images, PDF, AI and CSV from the first bytes. SVG needs the whole file: see `checkSvg`. */
export function sniffHead(ext: Exclude<FileExtension, 'svg'>, head: Uint8Array): SniffResult {
  switch (ext) {
    case 'png':
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? ok : bad('This is not a PNG image.');
    case 'jpg':
      return startsWith(head, [0xff, 0xd8, 0xff]) ? ok : bad('This is not a JPEG image.');
    case 'webp':
      return ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP' ? ok : bad('This is not a WebP image.');
    case 'pdf':
      // the spec allows a little junk before the header, so look in the first KB
      return ascii(head, 0, 1024).includes('%PDF-') ? ok : bad('This is not a PDF.');
    case 'ai': {
      // modern .ai files are PDF-compatible; older ones are PostScript
      const text = ascii(head, 0, 1024);
      return text.includes('%PDF-') || text.startsWith('%!PS-Adobe') ? ok : bad('This is not an Illustrator file.');
    }
    case 'csv': {
      // text only: a NUL byte means binary. A cut-off multi-byte character at the end of the
      // sample is fine, so decode leniently and only look for NULs and replacement runs.
      if (head.includes(0)) return bad('This is not a text file.');
      const text = new TextDecoder('utf-8').decode(head);
      return (text.match(/\uFFFD/g)?.length ?? 0) > 2 ? bad('This file is not UTF-8 text. Save it as CSV (UTF-8).') : ok;
    }
  }
}

/**
 * SVG is XML that can carry script, so it is read whole and refused if it could run anything
 * or reach out to another server (the print engine renders it on the server). Logos and
 * artwork need only shapes, text and embedded images, so nothing legitimate is lost.
 */
export function checkSvg(bytes: Uint8Array): SniffResult {
  const text = new TextDecoder('utf-8').decode(bytes);
  if (!/<svg[\s>]/i.test(text)) return bad('This is not an SVG image.');
  if (/<script/i.test(text)) return bad('SVG files with scripts are not allowed.');
  if (/<foreignObject/i.test(text)) return bad('SVG files with embedded web content are not allowed.');
  if (/<!ENTITY/i.test(text)) return bad('SVG files with custom entities are not allowed.');
  if (/\son[a-z]+\s*=/i.test(text)) return bad('SVG files with event handlers are not allowed.');
  if (/javascript:/i.test(text)) return bad('SVG files with scripts are not allowed.');
  // links must stay inside the file: "#id" references and embedded data: images only
  for (const match of text.matchAll(/(?:href|src)\s*=\s*["']\s*([^"']*)["']/gi)) {
    const target = (match[1] ?? '').trim().toLowerCase();
    if (target && !target.startsWith('#') && !target.startsWith('data:image/'))
      return bad('SVG files that load other files are not allowed. Embed the image instead.');
  }
  // url(#gradient) is fine; url(http://...) is not. The quote is optional, so it sits inside the lookahead.
  if (/@import/i.test(text) || /url\(\s*(?!["']?\s*(?:#|data:))/i.test(text))
    return bad('SVG files that load other files are not allowed. Embed the image instead.');
  return ok;
}
