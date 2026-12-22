import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setFontSource } from '@/lib/design/font-loader';

/** Tests and the print engine read the same font files the browser downloads, straight from public/. */
export function useDiskFonts() {
  setFontSource(async (url) => {
    const buf = await readFile(path.join(process.cwd(), 'public', url));
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  });
}
