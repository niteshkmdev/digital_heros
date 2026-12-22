import { beforeAll, describe, expect, it } from 'vitest';
import { useDiskFonts } from '@/test/fonts';
import { loadFontsFor } from './font-loader';
import { bounds, constrainToSafe, corners, effectiveDpi, insideSafe, isLowResolution, scaleScene } from './geometry';
import { parseCsv } from './csv';
import { SceneSchema, type Scene, type TextElement } from './scene';
import { buildSvg, serializeSvg } from './svg';
import { templateToScene, TemplateDocumentSchema } from './template';
import { checkScene } from './validate';

const text = (over: Partial<TextElement> = {}): TextElement => ({
  id: 't1',
  kind: 'text',
  key: null,
  xMm: 20,
  yMm: 20,
  widthMm: 60,
  heightMm: 12,
  rotationDeg: 0,
  locked: false,
  text: 'Asha',
  font: 'Jost',
  weight: 600,
  sizePt: 16,
  minPt: 6,
  maxPt: 40,
  trackingEm: 0,
  align: 'center',
  colour: '#171E2F',
  fit: 'shrink',
  csvColumn: null,
  ...over,
});
const scene = (over: Partial<Scene> = {}): Scene => ({ v: 1, widthMm: 100, heightMm: 70, shape: 'rect', cornerMm: 0, bleedMm: 3, safeMm: 5, background: { colour: '#FFFFFF' }, elements: [text()], ...over });
const uuid = '0b8f6c8e-5a1d-4a54-9a1e-0d9d2f6a7c11';

beforeAll(() => useDiskFonts());

describe('geometry', () => {
  it('rotates a box about its centre', () => {
    const c = corners({ xMm: 0, yMm: 0, widthMm: 20, heightMm: 10, rotationDeg: 90 });
    const xs = c.map((p) => p.x);
    const ys = c.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(5);
    expect(Math.max(...xs)).toBeCloseTo(15);
    expect(Math.min(...ys)).toBeCloseTo(-5);
    expect(Math.max(...ys)).toBeCloseTo(15);
    expect(bounds({ xMm: 0, yMm: 0, widthMm: 20, heightMm: 10, rotationDeg: 0 })).toEqual({ x1: 0, y1: 0, x2: 20, y2: 10 });
  });

  it('knows the safe area of a rectangle', () => {
    const s = scene();
    expect(insideSafe(s, text({ xMm: 5, yMm: 5, widthMm: 90, heightMm: 60 }))).toBe(true);
    expect(insideSafe(s, text({ xMm: 4, yMm: 5, widthMm: 90, heightMm: 60 }))).toBe(false);
    // turned on its side, a long box pokes out even though its unrotated box is inside
    expect(insideSafe(s, text({ xMm: 10, yMm: 30, widthMm: 80, heightMm: 10, rotationDeg: 90 }))).toBe(false);
  });

  it('uses the inset ellipse for round and oval templates', () => {
    const round = scene({ widthMm: 100, heightMm: 100, shape: 'round' });
    expect(insideSafe(round, text({ xMm: 30, yMm: 40, widthMm: 40, heightMm: 20 }))).toBe(true);
    // a box whose corner sits in the corner of the square is outside the circle
    expect(insideSafe(round, text({ xMm: 5, yMm: 5, widthMm: 90, heightMm: 90 }))).toBe(false);
  });

  it('pulls an element back inside, and shrinks one that is too big', () => {
    const s = scene();
    const moved = constrainToSafe(s, text({ xMm: 90, yMm: -10 }));
    expect(insideSafe(s, moved)).toBe(true);
    expect(moved.widthMm).toBe(60);
    const huge = constrainToSafe(s, text({ xMm: 0, yMm: 0, widthMm: 200, heightMm: 12 }));
    expect(insideSafe(s, huge)).toBe(true);
    expect(huge.widthMm).toBeLessThan(200);
    const round = scene({ widthMm: 100, heightMm: 100, shape: 'round' });
    expect(insideSafe(round, constrainToSafe(round, text({ xMm: 80, yMm: 80 })))).toBe(true);
    expect(insideSafe(round, constrainToSafe(round, text({ xMm: 0, yMm: 0, widthMm: 99, heightMm: 99 })))).toBe(true);
  });

  it('scales a layout with a resized template (D48)', () => {
    const s = scaleScene(scene({ elements: [text({ xMm: 10, yMm: 10, widthMm: 40, heightMm: 10, sizePt: 20, minPt: 10, maxPt: 40 })] }), 200, 105);
    const e = s.elements[0] as TextElement;
    expect([s.widthMm, s.heightMm]).toEqual([200, 105]);
    expect([e.xMm, e.yMm, e.widthMm, e.heightMm]).toEqual([20, 15, 80, 15]);
    // sizes follow the smaller ratio (1.5), not the wider one (2)
    expect([e.sizePt, e.minPt, e.maxPt]).toEqual([30, 15, 60]);
  });

  it('measures image resolution and warns below half the product dpi (D50)', () => {
    const img = { srcWidthPx: 1000, srcHeightPx: 500, widthMm: 50.8, heightMm: 25.4 };
    expect(effectiveDpi(img)).toBeCloseTo(500, 0);
    expect(isLowResolution(img, 300)).toBe(false);
    expect(isLowResolution({ ...img, srcWidthPx: 200, srcHeightPx: 100 }, 300)).toBe(true);
    expect(effectiveDpi({ ...img, srcWidthPx: 0, srcHeightPx: 0 })).toBeNull();
    expect(isLowResolution({ ...img, srcWidthPx: 0, srcHeightPx: 0 }, 300)).toBe(false);
  });
});

describe('scene schema and rules (D45)', () => {
  it('accepts a well-formed scene and fills defaults', () => {
    const parsed = SceneSchema.parse({ ...scene(), elements: [{ ...text(), rotationDeg: undefined, trackingEm: undefined }] });
    expect(parsed.elements[0]).toMatchObject({ rotationDeg: 0, trackingEm: 0 });
  });
  it('rejects bad shapes of data', () => {
    expect(SceneSchema.safeParse({ ...scene(), v: 2 }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...scene(), elements: [text({ colour: 'red' })] }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...scene(), elements: [text({ font: 'Comic Sans' as never })] }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...scene(), elements: [text({ xMm: Number.NaN })] }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...scene(), elements: Array.from({ length: 101 }, (_, i) => text({ id: `t${i}` })) }).success).toBe(false);
  });

  const expected = { widthMm: 100, heightMm: 70, bleedMm: 3, safeMm: 5 };
  it('passes a scene that follows the rules', () => expect(checkScene(scene(), expected)).toEqual([]));
  it('names the element that leaves the safe area', () => {
    const issues = checkScene(scene({ elements: [text({ id: 'bad', label: 'Rider name', xMm: 0 })] }), expected);
    expect(issues).toEqual([{ elementId: 'bad', message: expect.stringContaining('Rider name reaches outside the safe area') }]);
  });
  it('refuses a design for the wrong size, bleed or safe margin', () => {
    expect(checkScene(scene({ widthMm: 120 }), expected).some((i) => i.elementId === null && /product is 100 × 70/.test(i.message))).toBe(true);
    expect(checkScene(scene({ safeMm: 1 }), expected).some((i) => /safe margin/.test(i.message))).toBe(true);
  });
  it('refuses fonts that are not ours, odd sizes and duplicate ids', () => {
    const bad = text({ id: 'a', font: 'Jost', weight: 700 });
    expect(checkScene(scene({ elements: [bad] }), expected).some((i) => /not one of our fonts/.test(i.message))).toBe(true);
    expect(checkScene(scene({ elements: [text({ sizePt: 50 })] }), expected).some((i) => /between its smallest and largest/.test(i.message))).toBe(true);
    expect(checkScene(scene({ elements: [text(), text()] }), expected).some((i) => /share the id/.test(i.message))).toBe(true);
  });
  it('lets template shapes run into the bleed but not past it', () => {
    const bar = { id: 's', kind: 'shape' as const, form: 'rect' as const, xMm: -3, yMm: -3, widthMm: 106, heightMm: 10, rotationDeg: 0, locked: true, fill: '#C40F5E', stroke: null, strokeMm: 0 };
    expect(checkScene(scene({ elements: [bar] }), expected)).toEqual([]);
    expect(checkScene(scene({ elements: [{ ...bar, xMm: -6 }] }), expected)).toHaveLength(1);
  });
  it('counts elements by kind', () => {
    const many = Array.from({ length: 61 }, (_, i) => text({ id: `t${i}`, widthMm: 5, heightMm: 5 }));
    expect(checkScene(scene({ elements: many }), expected).some((i) => /up to 60 text/.test(i.message))).toBe(true);
  });
});

describe('templates become scenes', () => {
  const doc = TemplateDocumentSchema.parse({
    slug: 'bib',
    name: 'Bib',
    widthMm: 210,
    heightMm: 150,
    shapes: [{ id: 'bar', kind: 'shape', form: 'rect', xMm: 0, yMm: 0, widthMm: 210, heightMm: 30, locked: true, fill: '#C40F5E' }],
    placeholders: [
      { key: 'number', label: 'Race number', xMm: 20, yMm: 50, widthMm: 170, heightMm: 60, sizePt: 72, minPt: 20, maxPt: 110, fontFamily: 'Barlow Condensed', fontWeight: 800, csvColumn: 'number', defaultText: '1047' },
      { key: 'logo', label: 'Logo', kind: 'image', xMm: 20, yMm: 8, widthMm: 40, heightMm: 20 },
    ],
  });
  it('puts fixed art first, then placeholders, using the product print settings', () => {
    const s = templateToScene(doc, { bleedMm: 3, safeMm: 5 });
    expect(s).toMatchObject({ v: 1, widthMm: 210, heightMm: 150, bleedMm: 3, safeMm: 5, background: { colour: '#FFFFFF' } });
    expect(s.elements.map((e) => e.id)).toEqual(['bar', 'ph-number', 'ph-logo']);
    expect(s.elements[1]).toMatchObject({ kind: 'text', text: '1047', font: 'Barlow Condensed', weight: 800, csvColumn: 'number', key: 'number' });
    expect(s.elements[2]).toMatchObject({ kind: 'image', fileId: null });
    expect(SceneSchema.safeParse(s).success).toBe(true);
  });
  it('lets a template override bleed and safe margin, and use a background file', () => {
    const s = templateToScene({ ...doc, bleedMm: 5, safeMm: 8, backgroundFileId: uuid }, { bleedMm: 3, safeMm: 5 });
    expect(s).toMatchObject({ bleedMm: 5, safeMm: 8, background: { fileId: uuid } });
  });
});

describe('renderer (D44)', () => {
  const render = async (s: Scene, mode: 'preview' | 'print', extra: Partial<Parameters<typeof buildSvg>[1]> = {}) => {
    const fonts = await loadFontsFor(s.elements.filter((e): e is TextElement => e.kind === 'text'));
    return buildSvg(s, { mode, fonts, imageHref: (id) => (id === uuid ? 'https://files.test/logo.png' : null), ...extra });
  };

  it('writes print files with real size and bleed, and no guides', async () => {
    const svg = serializeSvg((await render(scene(), 'print', { guides: true })).node);
    expect(svg).toContain('width="106mm"');
    expect(svg).toContain('height="76mm"');
    expect(svg).toContain('viewBox="-3 -3 106 76"');
    expect(svg).not.toContain('data-guides');
    expect(svg).toContain('clip-path="url(#clip-bleed)"');
    expect(svg).toMatch(/<path d="M[^"]+" fill="#171E2F"\/>/);
  });

  it('draws guides on screen and clips to the trim shape otherwise', async () => {
    const on = serializeSvg((await render(scene(), 'preview', { guides: true })).node);
    expect(on).toContain('data-guides');
    const off = serializeSvg((await render(scene(), 'preview')).node);
    expect(off).not.toContain('data-guides');
    expect(off).toContain('clip-path="url(#clip-trim)"');
    expect(off).not.toContain('width="106mm"');
  });

  it('is deterministic, so a proof and a print file agree', async () => {
    const a = serializeSvg((await render(scene(), 'print')).node);
    const b = serializeSvg((await render(scene(), 'print')).node);
    expect(a).toBe(b);
  });

  it('fills text from a CSV row and reports the fit of each element', async () => {
    const s = scene({ elements: [text({ id: 'name', csvColumn: 'name', widthMm: 40 })] });
    const short = await render(s, 'print', { csvRow: { name: 'Li' } });
    const long = await render(s, 'print', { csvRow: { name: 'Venkatanarasimharaju K.' } });
    expect(short.report.name).toMatchObject({ overflow: false, sizePt: 16 });
    expect(long.report.name.sizePt).toBeLessThan(16);
    expect(serializeSvg(short.node)).not.toBe(serializeSvg(long.node));
    // a row with no value for the column leaves the typed text
    expect((await render(s, 'print', { csvRow: { other: 'x' } })).report.name.sizePt).toBe(16);
  });

  it('reports overflow and missing letters instead of hiding them', async () => {
    const s = scene({ elements: [text({ id: 'a', widthMm: 8, minPt: 12, text: 'Venkatanarasimharaju' }), text({ id: 'b', text: 'नमस्ते' })] });
    const { report } = await render(s, 'print');
    expect(report.a.overflow).toBe(true);
    expect(report.b.missing?.length).toBeGreaterThan(0);
  });

  it('rotates elements about their centre and tags them for selection', async () => {
    const svg = serializeSvg((await render(scene({ elements: [text({ rotationDeg: 30 })] }), 'preview')).node);
    expect(svg).toContain('data-element-id="t1"');
    expect(svg).toContain('rotate(30 30 6)');
    expect(svg).toContain('data-hit');
  });

  it('places images by file and leaves out ones it cannot find', async () => {
    const img = { id: 'i', kind: 'image' as const, key: null, fileId: uuid, srcWidthPx: 600, srcHeightPx: 300, xMm: 10, yMm: 10, widthMm: 30, heightMm: 15, rotationDeg: 0, locked: false };
    const withHref = serializeSvg((await render(scene({ elements: [img] }), 'print')).node);
    expect(withHref).toContain('<image href="https://files.test/logo.png"');
    const missing = await render(scene({ elements: [{ ...img, fileId: '1c9b3b7e-1d0e-4e32-8a52-0c3e3a5a4f10' }] }), 'print');
    expect(serializeSvg(missing.node)).not.toContain('<image');
    // an empty slot is a dashed frame on screen and nothing in print
    const empty = { ...img, fileId: null };
    expect(serializeSvg((await render(scene({ elements: [empty] }), 'preview')).node)).toContain('stroke-dasharray');
    expect(serializeSvg((await render(scene({ elements: [empty] }), 'print')).node)).not.toContain('stroke-dasharray');
  });

  it('escapes anything that could break out of an attribute', async () => {
    const svg = serializeSvg((await render(scene({ elements: [text({ id: 'x" onload="evil' })] }), 'preview')).node);
    expect(svg).not.toContain('onload="evil');
    expect(svg).toContain('&quot;');
  });

  it('draws round templates with an elliptical cut line', async () => {
    const svg = serializeSvg((await render(scene({ widthMm: 100, heightMm: 100, shape: 'round', elements: [] }), 'preview', { guides: true })).node);
    expect(svg).toMatch(/A50 50 0 1 1/);
  });
});

describe('CSV reader', () => {
  it('reads a plain file', () => {
    const c = parseCsv('number,name\n1047,Ananya R.\n1048,Joseph Mathew\n');
    expect(c.columns).toEqual(['number', 'name']);
    expect(c.rows).toEqual([{ number: '1047', name: 'Ananya R.' }, { number: '1048', name: 'Joseph Mathew' }]);
    expect(c).toMatchObject({ totalRows: 2, problems: [] });
  });
  it('handles quotes, commas and line breaks inside quotes, CRLF and a byte-order mark', () => {
    const c = parseCsv('\uFEFFnumber,name\r\n1,"Li, Na"\r\n2,"Say ""hi"""\r\n3,"two\nlines"\r\n');
    expect(c.columns).toEqual(['number', 'name']);
    expect(c.rows.map((r) => r.name)).toEqual(['Li, Na', 'Say "hi"', 'two\nlines']);
  });
  it('detects semicolons and tabs', () => {
    expect(parseCsv('a;b\n1;2').rows).toEqual([{ a: '1', b: '2' }]);
    expect(parseCsv('a\tb\n1\t2').rows).toEqual([{ a: '1', b: '2' }]);
  });
  it('keeps Devanagari and accents as they are', () => {
    expect(parseCsv('name\nŽeljko\nआशा').rows.map((r) => r.name)).toEqual(['Željko', 'आशा']);
  });
  it('skips blank lines and pads short rows', () => {
    const c = parseCsv('a,b,c\n\n1,2\n');
    expect(c.rows).toEqual([{ a: '1', b: '2', c: '' }]);
  });
  it('says what is wrong', () => {
    expect(parseCsv('').problems[0]).toMatch(/empty/);
    expect(parseCsv('a,b\n').problems.join()).toMatch(/no data rows/);
    expect(parseCsv('a,a\n1,2').problems.join()).toMatch(/Two columns are called "a"/);
    expect(parseCsv(',b\n1,2').problems.join()).toMatch(/needs a name/);
  });
  it('keeps at most 5000 rows and says so', () => {
    const big = `n\n${Array.from({ length: 5003 }, (_, i) => i).join('\n')}`;
    const c = parseCsv(big);
    expect(c.rows).toHaveLength(5000);
    expect(c.totalRows).toBe(5001);
    expect(c.problems.join()).toMatch(/first 5000/);
  });
});
