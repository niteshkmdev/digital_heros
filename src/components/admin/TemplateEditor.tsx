'use client';

import { Plus, Save, Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SvgTree } from '@/components/design/SvgTree';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { apiCall, ApiClientError } from '@/lib/api-client';
import type { ProductDocument } from '@/lib/catalogue/document';
import { loadFontsFor, type FontSet } from '@/lib/design/font-loader';
import { FONT_NAMES } from '@/lib/design/fonts';
import { buildSvg } from '@/lib/design/svg';
import { templateToScene, type Placeholder, type TemplateDocument } from '@/lib/design/template';
import { UploadError, fileLink, uploadFile } from '@/lib/upload';
import styles from '@/styles/modules/pages/admin.module.css';
import { CheckField, NumField, Select, TextField } from './editor/fields';
import { Skeleton } from '@/components/ui/Skeleton';

type Product = { id: string; name: string };
type Detail = { id: string; productId: string; status: 'draft' | 'live' | 'archived'; document: TemplateDocument; problems: string[] };
type Doc = TemplateDocument;
type Shape = Doc['shapes'][number];
type Edit = (change: (d: Doc) => void) => void;
type Errs = { fields: Record<string, string>; general: string[]; message: string };

const NONE = 'none';
const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const STARTER: Doc = {
  slug: '',
  name: '',
  sizePresetCode: null,
  widthMm: 100,
  heightMm: 70,
  shape: 'rect',
  cornerMm: 0,
  bleedMm: null,
  safeMm: null,
  backgroundFileId: null,
  backgroundColour: '#FFFFFF',
  shapes: [],
  placeholders: [],
  sort: 0,
};

const blankPlaceholder = (n: number, doc: Doc): Placeholder => ({
  key: `field-${n}`,
  label: `Field ${n}`,
  kind: 'text',
  defaultText: 'Text',
  xMm: Math.round(doc.widthMm * 0.1),
  yMm: Math.round(doc.heightMm * 0.4),
  widthMm: Math.round(doc.widthMm * 0.8),
  heightMm: Math.max(5, Math.round(doc.heightMm * 0.2)),
  rotationDeg: 0,
  fontFamily: 'Jost',
  fontWeight: 600,
  sizePt: 18,
  minPt: 8,
  maxPt: 48,
  trackingEm: 0,
  align: 'center',
  colour: '#171E2F',
  fit: 'shrink',
  csvColumn: null,
  locked: false,
});

const blankShape = (n: number, doc: Doc): Shape => ({
  id: `shape-${n}`,
  kind: 'shape',
  form: 'rect',
  xMm: Math.round(doc.widthMm * 0.05),
  yMm: Math.round(doc.heightMm * 0.05),
  widthMm: Math.round(doc.widthMm * 0.9),
  heightMm: 1,
  rotationDeg: 0,
  locked: true,
  fill: '#C40F5E',
  stroke: null,
  strokeMm: 0,
});

/** Turns a failed call into field messages (keyed by path) plus general lines. */
function readErrors(e: unknown): Errs {
  if (e instanceof UploadError) return { fields: {}, general: [], message: e.message };
  if (!(e instanceof ApiClientError)) return { fields: {}, general: [], message: 'That did not work. Try again.' };
  const fields: Record<string, string> = {};
  const general: string[] = [];
  for (const [k, v] of Object.entries(e.fields ?? {})) {
    if (k === '_' || k === '') general.push(...v);
    else fields[k] = v[0];
  }
  return { fields, general, message: e.message };
}

/** The template form (D89): print area, background, fixed shapes and placeholders, with a live drawing from the shared renderer. */
export function TemplateEditor({ id }: { id: string | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [productDocs, setProductDocs] = useState<Record<string, ProductDocument>>({});
  const [productId, setProductId] = useState(params.get('product') ?? '');
  const [doc, setDoc] = useState<Doc | null>(null);
  const [saved, setSaved] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [errors, setErrors] = useState<Errs | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const list = await apiCall<{ products: Product[] }>('/api/v1/admin/products');
        if (!live) return;
        setProducts(list.products);
        if (id) {
          const t = await apiCall<Detail>(`/api/v1/admin/templates/${id}`);
          if (!live) return;
          setDetail(t);
          setProductId(t.productId);
          setDoc(t.document);
          setSaved(JSON.stringify(t.document));
        } else {
          setDoc(STARTER);
          setSaved(JSON.stringify(STARTER));
        }
      } catch (e) {
        if (live) setLoadError(e instanceof ApiClientError && e.status === 404 ? 'We could not find that template.' : 'We could not load the template.');
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  // the chosen product's sizes and print margins
  useEffect(() => {
    if (!productId || productDocs[productId]) return;
    let live = true;
    apiCall<{ document: ProductDocument }>(`/api/v1/admin/products/${productId}`)
      .then((p) => live && setProductDocs((m) => ({ ...m, [productId]: p.document })))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [productId, productDocs]);
  const product = productId ? productDocs[productId] : undefined;

  const dirty = doc !== null && JSON.stringify(doc) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edit: Edit = useCallback(
    (change) =>
      setDoc((d) => {
        if (!d) return d;
        const c = structuredClone(d);
        change(c);
        return c;
      }),
    [],
  );

  const save = async () => {
    if (!doc) return;
    setBusy(true);
    setErrors(null);
    setNotice(null);
    try {
      if (id) {
        const t = await apiCall<Detail>(`/api/v1/admin/templates/${id}`, { method: 'PUT', body: doc });
        setDetail(t);
        setDoc(t.document);
        setSaved(JSON.stringify(t.document));
        setNotice('Saved.');
      } else {
        if (!productId) {
          setErrors({ fields: {}, general: ['Choose the product this template is for.'], message: 'Choose a product first.' });
          return;
        }
        const t = await apiCall<Detail>('/api/v1/admin/templates', { body: { productId, document: doc } });
        setSaved(JSON.stringify(doc));
        router.replace(`/admin/templates/${t.id}`);
      }
    } catch (e) {
      setErrors(readErrors(e));
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: 'draft' | 'live' | 'archived') => {
    if (!id) return;
    setBusy(true);
    setErrors(null);
    setNotice(null);
    try {
      setDetail(await apiCall<Detail>(`/api/v1/admin/templates/${id}/status`, { body: { status } }));
      setNotice(status === 'live' ? 'The template is live.' : status === 'archived' ? 'The template is archived.' : 'The template is a draft again.');
    } catch (e) {
      setErrors(readErrors(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    try {
      await apiCall(`/api/v1/admin/templates/${id}`, { method: 'DELETE' });
      router.push('/admin/templates');
    } catch (e) {
      setErrors(readErrors(e));
      setConfirm(null);
    }
  };

  const upload = async (file: File) => {
    setBusy(true);
    setErrors(null);
    try {
      const f = await uploadFile(file, 'template_background');
      edit((d) => void (d.backgroundFileId = f.id));
    } catch (e) {
      setErrors(readErrors(e));
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = '';
    }
  };

  if (loadError) return <p className={styles.alert}>{loadError}</p>;
  if (!doc) return <Skeleton shape="detail" />;
  const err = errors?.fields ?? {};
  const presets = product?.sizing.mode === 'preset' ? product.sizing.presets : [];

  return (
    <div className={styles.stack}>
      <div className={styles.head}>
        <div>
          <p className={styles.note}>
            <Link href="/admin/templates">Templates</Link> / {id ? doc.name || 'Template' : 'New template'}
          </p>
          <h1 className={styles.title}>{id ? doc.name || 'Template' : 'New template'}</h1>
          {detail && (
            <p className={styles.sub}>
              <span className={`${styles.badge} ${detail.status === 'live' ? styles.good : detail.status === 'archived' ? styles.bad : styles.warn}`}>
                {detail.status === 'live' ? 'Live' : detail.status === 'draft' ? 'Draft' : 'Archived'}
              </span>
            </p>
          )}
        </div>
      </div>

      {errors && (
        <div className={styles.panel} role="alert">
          <strong className={styles.alert}>{errors.message}</strong>
          <ul className={styles.problems}>
            {errors.general.map((m) => (
              <li key={m}>{m}</li>
            ))}
            {Object.entries(errors.fields).map(([k, m]) => (
              <li key={k}>
                {k.replace(/\./g, ' → ')}: {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      {notice && (
        <p className={styles.okText} role="status">
          {notice}
        </p>
      )}

      <div className={styles.editorLayout}>
        <div className={styles.stack}>
          <section className={styles.panel} aria-labelledby="t-basics">
            <h2 id="t-basics" className={styles.h2}>
              Template
            </h2>
            <div className={styles.grid2}>
              <Select
                label="Belongs to"
                value={productId || NONE}
                onValueChange={(v) => v !== NONE && setProductId(v)}
                disabled={Boolean(id)}
                options={[...(productId ? [] : [{ value: NONE, label: 'Choose a product' }]), ...products.map((p) => ({ value: p.id, label: p.name }))]}
              />
              <TextField
                label="Template name"
                value={doc.name}
                maxLength={120}
                error={err.name}
                onChange={(v) =>
                  edit((d) => {
                    // keep the address following the name until it is edited by hand
                    if (!id && d.slug === slugify(d.name)) d.slug = slugify(v);
                    d.name = v;
                  })
                }
              />
              <TextField
                label="Address (slug)"
                value={doc.slug}
                error={err.slug}
                hint="Unique within the product."
                onChange={(v) => edit((d) => void (d.slug = v))}
              />
              {presets.length > 0 && (
                <Select
                  label="Made for the size"
                  value={doc.sizePresetCode ?? NONE}
                  onValueChange={(v) =>
                    edit((d) => {
                      d.sizePresetCode = v === NONE ? null : v;
                      const p = presets.find((x) => x.code === v);
                      if (p) {
                        d.widthMm = p.widthMm;
                        d.heightMm = p.heightMm;
                      }
                    })
                  }
                  options={[
                    { value: NONE, label: 'None (its own size)' },
                    ...presets.map((p) => ({ value: p.code, label: `${p.label} (${p.widthMm} × ${p.heightMm} mm)` })),
                  ]}
                />
              )}
            </div>
          </section>

          <section className={styles.panel} aria-labelledby="t-area">
            <h2 id="t-area" className={styles.h2}>
              Print area
            </h2>
            <div className={styles.grid3}>
              <NumField label="Width (mm)" value={doc.widthMm} min={1} error={err.widthMm} onChange={(v) => edit((d) => void (d.widthMm = Math.round(v)))} />
              <NumField
                label="Height (mm)"
                value={doc.heightMm}
                min={1}
                error={err.heightMm}
                onChange={(v) => edit((d) => void (d.heightMm = Math.round(v)))}
              />
              <Select
                label="Shape"
                value={doc.shape}
                onValueChange={(v) => edit((d) => void (d.shape = v as Doc['shape']))}
                options={[
                  { value: 'rect', label: 'Rectangle' },
                  { value: 'round', label: 'Circle' },
                  { value: 'oval', label: 'Oval' },
                ]}
              />
              {doc.shape === 'rect' && (
                <NumField label="Rounded corners (mm)" value={doc.cornerMm} min={0} onChange={(v) => edit((d) => void (d.cornerMm = v))} />
              )}
              <NumField
                label="Bleed (mm)"
                value={doc.bleedMm ?? product?.print.bleedMm ?? 3}
                min={0}
                max={50}
                onChange={(v) => edit((d) => void (d.bleedMm = Math.round(v)))}
                hint={doc.bleedMm === null ? `Using the product's ${product?.print.bleedMm ?? 3} mm.` : undefined}
              />
              <NumField
                label="Safe margin (mm)"
                value={doc.safeMm ?? product?.print.safeMm ?? 5}
                min={0}
                max={50}
                onChange={(v) => edit((d) => void (d.safeMm = Math.round(v)))}
                hint={doc.safeMm === null ? `Using the product's ${product?.print.safeMm ?? 5} mm.` : undefined}
              />
            </div>
            {(doc.bleedMm !== null || doc.safeMm !== null) && (
              <div>
                <Button
                  kind="quiet"
                  size="sm"
                  onClick={() =>
                    edit((d) => {
                      d.bleedMm = null;
                      d.safeMm = null;
                    })
                  }
                >
                  Use the product&apos;s bleed and safe margin
                </Button>
              </div>
            )}
            <div className={styles.grid2}>
              <label className={styles.label}>
                Background colour
                <input
                  type="color"
                  className={styles.colour}
                  value={doc.backgroundColour}
                  onChange={(e) => edit((d) => void (d.backgroundColour = e.target.value.toUpperCase()))}
                />
              </label>
              <div className={styles.stack}>
                <span className={styles.efLabel}>Background art (optional)</span>
                <input ref={picker} type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                <div className={styles.actions}>
                  <Button kind="secondary" size="sm" icon={<Upload size={15} aria-hidden />} disabled={busy} onClick={() => picker.current?.click()}>
                    {doc.backgroundFileId ? 'Replace' : 'Upload'}
                  </Button>
                  {doc.backgroundFileId && (
                    <Button kind="quiet" size="sm" onClick={() => edit((d) => void (d.backgroundFileId = null))}>
                      Remove
                    </Button>
                  )}
                </div>
                {err.backgroundFileId && <p className={styles.efError}>{err.backgroundFileId}</p>}
              </div>
            </div>
          </section>

          <section className={styles.panel} aria-labelledby="t-ph">
            <h2 id="t-ph" className={styles.h2}>
              Placeholders and fitting
            </h2>
            <p className={styles.note}>Text and picture areas customers fill in, or that a CSV column fills for each row.</p>
            {doc.placeholders.map((p, i) => (
              <PlaceholderCard key={i} p={p} index={i} edit={edit} csv={Boolean(product?.print.routeCsv)} err={err} />
            ))}
            <div>
              <Button
                kind="secondary"
                size="sm"
                icon={<Plus size={15} aria-hidden />}
                onClick={() => edit((d) => void d.placeholders.push(blankPlaceholder(d.placeholders.length + 1, d)))}
              >
                Add a placeholder
              </Button>
            </div>
          </section>

          <section className={styles.panel} aria-labelledby="t-shapes">
            <h2 id="t-shapes" className={styles.h2}>
              Fixed artwork
            </h2>
            <p className={styles.note}>Shapes and rules every design starts with. Customers cannot move them.</p>
            {doc.shapes.map((s, i) => (
              <ShapeCard key={i} s={s} index={i} edit={edit} />
            ))}
            <div>
              <Button
                kind="secondary"
                size="sm"
                icon={<Plus size={15} aria-hidden />}
                onClick={() => edit((d) => void d.shapes.push(blankShape(d.shapes.length + 1, d)))}
              >
                Add a shape
              </Button>
            </div>
          </section>

          {id && (
            <section className={styles.panel} aria-labelledby="t-pub">
              <h2 id="t-pub" className={styles.h2}>
                Publishing
              </h2>
              {dirty && <p className={styles.alert}>You have unsaved edits. Save before you publish.</p>}
              {detail && detail.problems.length > 0 ? (
                <>
                  <p className={styles.note}>This template cannot go live yet:</p>
                  <ul className={styles.problems}>
                    {detail.problems.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className={styles.okText}>All checks pass.</p>
              )}
              <div className={styles.actions}>
                {detail?.status !== 'live' && (
                  <Button onClick={() => setStatus('live')} disabled={busy || dirty}>
                    Publish
                  </Button>
                )}
                {detail?.status === 'live' && (
                  <Button kind="secondary" onClick={() => setStatus('draft')} disabled={busy}>
                    Take off sale
                  </Button>
                )}
                {detail?.status !== 'archived' && (
                  <Button kind="secondary" onClick={() => setStatus('archived')} disabled={busy}>
                    Archive
                  </Button>
                )}
                <Button kind="danger" onClick={() => setConfirm('delete')} disabled={busy}>
                  Delete
                </Button>
              </div>
            </section>
          )}
        </div>
        <Preview doc={doc} product={product} />
      </div>

      <div className={styles.stickyBar}>
        {dirty && <span className={styles.note}>Unsaved edits</span>}
        <Button kind="quiet" onClick={() => (dirty ? setConfirm('leave') : router.push('/admin/templates'))}>
          {dirty ? 'Discard' : 'Back'}
        </Button>
        <Button busy={busy} icon={<Save size={16} aria-hidden />} onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save template'}
        </Button>
      </div>

      <Dialog
        title={confirm === 'delete' ? 'Delete this template?' : 'Discard changes?'}
        description={confirm === 'delete' ? 'Saved designs keep working; they just lose the link to this template.' : 'Your edits to this template are lost.'}
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        actions={
          <>
            <DialogClose asChild>
              <Button kind="quiet">Keep editing</Button>
            </DialogClose>
            <Button kind="danger" onClick={() => (confirm === 'delete' ? remove() : router.push('/admin/templates'))}>
              {confirm === 'delete' ? 'Delete' : 'Discard'}
            </Button>
          </>
        }
      />
    </div>
  );
}

/* ---------- the drawing, from the same renderer the designer and print engine use ---------- */

function Preview({ doc, product }: { doc: Doc; product?: ProductDocument }) {
  const [fonts, setFonts] = useState<FontSet>(new Map());
  const [bg, setBg] = useState<{ id: string; url: string } | null>(null);
  const scene = useMemo(
    () => templateToScene(doc, { bleedMm: doc.bleedMm ?? product?.print.bleedMm ?? 3, safeMm: doc.safeMm ?? product?.print.safeMm ?? 5 }),
    [doc, product],
  );

  // fonts the placeholders use; a string key keeps the effect from re-running on every edit
  const needs = useMemo(
    () => [...new Set(doc.placeholders.filter((p) => p.kind === 'text').map((p) => `${p.fontFamily}|${p.fontWeight}`))].sort().join(','),
    [doc.placeholders],
  );
  useEffect(() => {
    if (!needs) return;
    let live = true;
    const items = needs.split(',').map((k) => ({ font: k.split('|')[0], weight: Number(k.split('|')[1]) }));
    loadFontsFor(items)
      .then((f) => live && setFonts(f))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [needs]);

  const bgId = doc.backgroundFileId;
  useEffect(() => {
    if (!bgId) return;
    let live = true;
    fileLink(bgId, 'inline')
      .then((url) => live && setBg({ id: bgId, url }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bgId]);

  const rendered = useMemo(
    () => buildSvg(scene, { mode: 'preview', fonts, guides: true, productDpi: product?.print.dpi, imageHref: (fid) => (bg && bg.id === fid ? bg.url : null) }),
    [scene, fonts, bg, product],
  );
  const b = scene.bleedMm;
  return (
    <aside className={`${styles.panel} ${styles.sticky}`} aria-label="Preview">
      <h2 className={styles.h2}>Preview</h2>
      <svg
        className={styles.previewSvg}
        viewBox={`${-b} ${-b} ${scene.widthMm + 2 * b} ${scene.heightMm + 2 * b}`}
        role="img"
        aria-label={`${doc.name || 'Template'} at ${doc.widthMm} by ${doc.heightMm} millimetres`}
      >
        <SvgTree node={{ ...rendered.node, tag: 'g', attrs: {} }} />
      </svg>
      <p className={styles.note}>
        {doc.widthMm} × {doc.heightMm} mm, bleed {scene.bleedMm} mm, safe margin {scene.safeMm} mm. Drawn by the same code that makes the print files.
      </p>
    </aside>
  );
}

/* ---------- placeholder and shape cards ---------- */

function PlaceholderCard({ p, index: i, err, edit, csv }: { p: Placeholder; index: number; err: Record<string, string>; edit: Edit; csv: boolean }) {
  const set = (change: (x: Placeholder) => void) => edit((d) => change(d.placeholders[i]));
  return (
    <div className={styles.subCard}>
      <div className={styles.subHead}>
        <strong>{p.label || `Placeholder ${i + 1}`}</strong>
        <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => edit((d) => void d.placeholders.splice(i, 1))}>
          Remove
        </Button>
      </div>
      <div className={styles.grid3}>
        <TextField label="Name shown" value={p.label} error={err[`placeholders.${i}.label`]} onChange={(v) => set((x) => void (x.label = v))} />
        <TextField
          label="Key"
          value={p.key}
          error={err[`placeholders.${i}.key`]}
          hint="Lowercase letters, numbers, dashes."
          onChange={(v) => set((x) => void (x.key = v))}
        />
        <Select
          label="Kind"
          value={p.kind}
          onValueChange={(v) => set((x) => void (x.kind = v as Placeholder['kind']))}
          options={[
            { value: 'text', label: 'Text' },
            { value: 'image', label: 'Picture' },
          ]}
        />
      </div>
      <div className={styles.grid2}>
        <NumField label="Left (mm)" value={p.xMm} step={0.5} onChange={(v) => set((x) => void (x.xMm = v))} />
        <NumField label="Top (mm)" value={p.yMm} step={0.5} onChange={(v) => set((x) => void (x.yMm = v))} />
        <NumField label="Width (mm)" value={p.widthMm} min={0.1} step={0.5} onChange={(v) => set((x) => void (x.widthMm = v))} />
        <NumField label="Height (mm)" value={p.heightMm} min={0.1} step={0.5} onChange={(v) => set((x) => void (x.heightMm = v))} />
      </div>
      {p.kind === 'text' && (
        <>
          <TextField label="Starting text" value={p.defaultText} maxLength={500} onChange={(v) => set((x) => void (x.defaultText = v))} />
          <div className={styles.grid3}>
            <Select
              label="Font"
              value={p.fontFamily}
              onValueChange={(v) => set((x) => void (x.fontFamily = v as Placeholder['fontFamily']))}
              options={FONT_NAMES.map((f) => ({ value: f, label: f }))}
            />
            <NumField label="Weight" value={p.fontWeight} min={100} max={900} step={100} onChange={(v) => set((x) => void (x.fontWeight = Math.round(v)))} />
            <Select
              label="Align"
              value={p.align}
              onValueChange={(v) => set((x) => void (x.align = v as Placeholder['align']))}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'center', label: 'Centre' },
                { value: 'right', label: 'Right' },
              ]}
            />
            <NumField label="Starting size (pt)" value={p.sizePt} min={1} step={0.5} onChange={(v) => set((x) => void (x.sizePt = v))} />
            <NumField
              label="Smallest size (pt)"
              value={p.minPt}
              min={1}
              step={0.5}
              hint="Text shrinks to this to fit."
              onChange={(v) => set((x) => void (x.minPt = v))}
            />
            <NumField label="Largest size (pt)" value={p.maxPt} min={1} step={0.5} onChange={(v) => set((x) => void (x.maxPt = v))} />
            <NumField label="Letter spacing (em)" value={p.trackingEm} min={-0.2} max={1} step={0.01} onChange={(v) => set((x) => void (x.trackingEm = v))} />
            <label className={styles.label}>
              Colour
              <input type="color" className={styles.colour} value={p.colour} onChange={(e) => set((x) => void (x.colour = e.target.value.toUpperCase()))} />
            </label>
            <Select
              label="When text is too long"
              value={p.fit}
              onValueChange={(v) => set((x) => void (x.fit = v as Placeholder['fit']))}
              options={[
                { value: 'shrink', label: 'Shrink to fit' },
                { value: 'none', label: 'Do not resize' },
              ]}
            />
          </div>
          {csv && (
            <TextField
              label="CSV column (optional)"
              value={p.csvColumn ?? ''}
              hint="Filled from this column for each row of a list."
              onChange={(v) => set((x) => void (x.csvColumn = v.trim() ? v : null))}
            />
          )}
        </>
      )}
      <CheckField label="Fixed: the customer cannot change it" checked={p.locked} onChange={(v) => set((x) => void (x.locked = v))} />
    </div>
  );
}

function ShapeCard({ s, index: i, edit }: { s: Shape; index: number; edit: Edit }) {
  const set = (change: (x: Shape) => void) => edit((d) => change(d.shapes[i]));
  return (
    <div className={styles.subCard}>
      <div className={styles.subHead}>
        <strong>
          {s.form === 'rect' ? 'Rectangle' : s.form === 'ellipse' ? 'Ellipse' : 'Line'} {i + 1}
        </strong>
        <Button kind="quiet" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={() => edit((d) => void d.shapes.splice(i, 1))}>
          Remove
        </Button>
      </div>
      <div className={styles.grid3}>
        <Select
          label="Form"
          value={s.form}
          onValueChange={(v) => set((x) => void (x.form = v as Shape['form']))}
          options={[
            { value: 'rect', label: 'Rectangle' },
            { value: 'ellipse', label: 'Ellipse' },
            { value: 'line', label: 'Line' },
          ]}
        />
        <label className={styles.label}>
          Fill
          <input
            type="color"
            className={styles.colour}
            value={s.fill ?? '#FFFFFF'}
            onChange={(e) => set((x) => void (x.fill = e.target.value.toUpperCase()))}
          />
        </label>
        <CheckField label="No fill" checked={s.fill === null} onChange={(v) => set((x) => void (x.fill = v ? null : '#C40F5E'))} />
      </div>
      <div className={styles.grid2}>
        <NumField label="Left (mm)" value={s.xMm} step={0.5} onChange={(v) => set((x) => void (x.xMm = v))} />
        <NumField label="Top (mm)" value={s.yMm} step={0.5} onChange={(v) => set((x) => void (x.yMm = v))} />
        <NumField label="Width (mm)" value={s.widthMm} min={0.1} step={0.5} onChange={(v) => set((x) => void (x.widthMm = v))} />
        <NumField label="Height (mm)" value={s.heightMm} min={0.1} step={0.5} onChange={(v) => set((x) => void (x.heightMm = v))} />
        <label className={styles.label}>
          Outline colour
          <input
            type="color"
            className={styles.colour}
            value={s.stroke ?? '#171E2F'}
            onChange={(e) =>
              set((x) => {
                x.stroke = e.target.value.toUpperCase();
                if (x.strokeMm === 0) x.strokeMm = 0.5;
              })
            }
          />
        </label>
        <NumField
          label="Outline thickness (mm)"
          value={s.strokeMm}
          min={0}
          max={50}
          step={0.1}
          onChange={(v) =>
            set((x) => {
              x.strokeMm = v;
              if (v === 0) x.stroke = null;
            })
          }
        />
      </div>
    </div>
  );
}
