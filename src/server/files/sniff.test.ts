import { describe, expect, it } from 'vitest';
import { checkSvg, sniffHead } from './sniff';

const bytes = (...parts: (number[] | string)[]) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const svg = (inner: string, attrs = '') => new TextEncoder().encode(`<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`);

describe('sniffHead', () => {
  it('accepts real signatures', () => {
    expect(sniffHead('png', bytes(PNG, 'rest')).ok).toBe(true);
    expect(sniffHead('jpg', bytes([0xff, 0xd8, 0xff, 0xe0])).ok).toBe(true);
    expect(sniffHead('webp', bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 ')).ok).toBe(true);
    expect(sniffHead('pdf', bytes('%PDF-1.7\n')).ok).toBe(true);
    expect(sniffHead('ai', bytes('%!PS-Adobe-3.0')).ok).toBe(true);
    expect(sniffHead('ai', bytes('%PDF-1.5')).ok).toBe(true);
  });

  it('refuses a renamed file', () => {
    // a Windows executable renamed to .png, and a PNG renamed to .pdf
    expect(sniffHead('png', bytes('MZ', [0x90, 0, 3, 0])).ok).toBe(false);
    expect(sniffHead('pdf', bytes(PNG)).ok).toBe(false);
    expect(sniffHead('jpg', bytes(PNG)).ok).toBe(false);
    expect(sniffHead('webp', bytes('RIFF', [1, 2, 3, 4], 'WAVEfmt ')).ok).toBe(false);
  });

  it('checks CSV is text', () => {
    expect(sniffHead('csv', bytes('name,number\nAsha,12\n')).ok).toBe(true);
    expect(sniffHead('csv', new TextEncoder().encode('नाम,संख्या\nआशा,१२\n')).ok).toBe(true);
    expect(sniffHead('csv', bytes('a,b', [0, 1, 2])).ok).toBe(false);
    expect(sniffHead('csv', bytes([0xff, 0xfe, 0xfd, 0xfc, 0xfb])).ok).toBe(false);
  });
});

describe('checkSvg', () => {
  it('accepts plain shapes, text, gradients and embedded images', () => {
    expect(checkSvg(svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="5" height="5"/><text>#12</text>')).ok).toBe(true);
    expect(checkSvg(svg(`<rect fill="url('#g')"/>`)).ok).toBe(true);
    expect(checkSvg(svg('<image href="data:image/png;base64,AAAA"/><use xlink:href="#a"/>')).ok).toBe(true);
  });

  it.each([
    ['script tag', '<script>alert(1)</script>'],
    ['event handler', '<rect onload="x()"/>'],
    ['javascript link', '<a href="javascript:alert(1)"><rect/></a>'],
    ['foreign object', '<foreignObject><div/></foreignObject>'],
    ['external image', '<image href="http://evil.example/x.png"/>'],
    ['external xlink', '<image xlink:href="https://evil.example/x.png"/>'],
    ['file image', '<image href="file:///etc/passwd"/>'],
    ['external css url', '<rect style="fill:url(http://evil.example/a)"/>'],
    ['css import', '<style>@import "http://evil.example/a.css";</style>'],
    ['entity', '<!ENTITY x SYSTEM "file:///etc/passwd">'],
    ['data html in href', '<a href="data:text/html;base64,AAAA"/>'],
  ])('refuses %s', (_name, inner) => expect(checkSvg(svg(inner)).ok).toBe(false));

  it('refuses something that is not an SVG', () => {
    expect(checkSvg(new TextEncoder().encode('<html><body>hi</body></html>')).ok).toBe(false);
  });
});
