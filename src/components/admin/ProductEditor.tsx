'use client';

import { Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { apiCall, ApiClientError } from '@/lib/api-client';
import type { ProductDocument } from '@/lib/catalogue/document';
import { formatMoney } from '@/lib/format';
import type { Selection } from '@/lib/pricing';
import styles from '@/styles/modules/pages/admin.module.css';
import { CheckField, NumField, Select, TextField } from './editor/fields';
import { BasicsTab, ChargesTab, OptionsTab, PrintTab, QuantityTab, SizeTab, TemplatesTab, type Doc, type Edit } from './editor/product-tabs';
import { Skeleton } from '@/components/ui/Skeleton';

type Division = { id: string; name: string };
type TaxClass = { id: string; name: string; label: string; rateBp: number };
type Detail = { id: string; status: 'draft' | 'live' | 'archived'; version: number; document: ProductDocument; problems: string[] };
type TemplateRow = { id: string; name: string; status: string; widthMm: number; heightMm: number };
type Lists = { lists: { name: string; items: { label: string }[] }[] };

const TABS = [
  { key: 'basics', label: 'Basics' },
  { key: 'size', label: 'Size' },
  { key: 'print', label: 'Print setup' },
  { key: 'options', label: 'Options' },
  { key: 'qty', label: 'Quantity and discounts' },
  { key: 'charges', label: 'Charges and tax' },
  { key: 'templates', label: 'Templates' },
  { key: 'publish', label: 'Publishing' },
] as const;

const STARTER = (divisionId: string, taxClassId: string): Doc => ({
  slug: '',
  name: '',
  summary: '',
  divisionId,
  taxClassId,
  artKey: null,
  sort: 0,
  sizing: { mode: 'free', minWidthMm: 20, minHeightMm: 20, maxWidthMm: 500, maxHeightMm: 500, defaultWidthMm: 100, defaultHeightMm: 70, allowSwap: false },
  print: { bleedMm: 3, safeMm: 5, dpi: 300, routeDesigner: true, routeUpload: true, routeCsv: false },
  price: { basePaise: 300, areaRatePaise: 0, setupPaise: 0, minOrderPaise: 0 },
  qty: { min: 1, max: 10000, step: 1, default: 100 },
  tiers: [],
  options: [],
});

/** Server messages by field path ("options.0.label"), plus the ones not tied to a field. */
function readErrors(e: unknown): { fields: Record<string, string>; general: string[]; message: string } {
  if (!(e instanceof ApiClientError)) return { fields: {}, general: [], message: 'That did not work.' };
  const fields: Record<string, string> = {};
  const general: string[] = [];
  for (const [k, v] of Object.entries(e.fields ?? {})) {
    if (k === '_' || k === '') general.push(...v);
    else fields[k] = v[0];
  }
  return { fields, general, message: e.message };
}

/** The product form (D88): one document in eight tabs, a live price tester, and publishing with the server's checks. */
export function ProductEditor({ id }: { id: string | null }) {
  const router = useRouter();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [taxClasses, setTaxClasses] = useState<TaxClass[]>([]);
  const [lists, setLists] = useState<Lists['lists']>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('basics');
  const [errors, setErrors] = useState<{ fields: Record<string, string>; general: string[]; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'archive' | 'delete' | 'leave' | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [d, t, l] = await Promise.all([
          apiCall<{ divisions: Division[] }>('/api/v1/admin/divisions'),
          apiCall<{ taxClasses: TaxClass[] }>('/api/v1/admin/tax-classes'),
          apiCall<Lists>('/api/v1/admin/settings/lists'),
        ]);
        if (!live) return;
        setDivisions(d.divisions);
        setTaxClasses(t.taxClasses);
        setLists(l.lists);
        if (id) {
          const p = await apiCall<Detail>(`/api/v1/admin/products/${id}`);
          const tpl = await apiCall<{ templates: TemplateRow[] }>(`/api/v1/admin/templates?product=${id}`);
          if (!live) return;
          setDetail(p);
          setDoc(p.document);
          setSaved(JSON.stringify(p.document));
          setTemplates(tpl.templates);
        } else {
          const starter = STARTER(d.divisions[0]?.id ?? '', (t.taxClasses.find((x) => x.rateBp > 0) ?? t.taxClasses[0])?.id ?? '');
          setDoc(starter);
          setSaved(JSON.stringify(starter));
        }
      } catch (e) {
        if (live) setLoadError(e instanceof ApiClientError && e.status === 404 ? 'We could not find that product.' : 'We could not load the product.');
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  const dirty = doc !== null && JSON.stringify(doc) !== saved;
  // the browser warns before a tab with unsaved edits is closed
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edit: Edit = useCallback(
    (change) =>
      setDoc((d) =>
        d
          ? (() => {
              const c = structuredClone(d);
              change(c);
              return c;
            })()
          : d,
      ),
    [],
  );

  const save = async () => {
    if (!doc) return;
    setBusy(true);
    setErrors(null);
    setNotice(null);
    try {
      if (id) {
        const p = await apiCall<Detail>(`/api/v1/admin/products/${id}`, { method: 'PUT', body: doc });
        setDetail(p);
        setDoc(p.document);
        setSaved(JSON.stringify(p.document));
        setNotice('Saved.');
      } else {
        const p = await apiCall<Detail>('/api/v1/admin/products', { body: doc });
        setSaved(JSON.stringify(doc));
        router.replace(`/admin/products/${p.id}`);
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
      setDetail(await apiCall<Detail>(`/api/v1/admin/products/${id}/status`, { body: { status } }));
      setNotice(status === 'live' ? 'The product is live.' : status === 'archived' ? 'The product is archived.' : 'The product is a draft again.');
    } catch (e) {
      setErrors(readErrors(e));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const remove = async () => {
    if (!id) return;
    try {
      await apiCall(`/api/v1/admin/products/${id}`, { method: 'DELETE' });
      router.push('/admin/products');
    } catch (e) {
      setErrors(readErrors(e));
      setConfirm(null);
    }
  };

  if (loadError) return <p className={styles.alert}>{loadError}</p>;
  if (!doc) return <Skeleton shape="detail" />;
  const err = errors?.fields ?? {};

  return (
    <div className={styles.stack}>
      <div className={styles.head}>
        <div>
          <p className={styles.note}>
            <Link href="/admin/products">Products</Link> / {id ? doc.name || 'Product' : 'New product'}
          </p>
          <h1 className={styles.title}>{id ? doc.name || 'Product' : 'New product'}</h1>
          {detail && (
            <p className={styles.sub}>
              Version {detail.version} ·{' '}
              <span className={`${styles.badge} ${detail.status === 'live' ? styles.good : detail.status === 'archived' ? styles.bad : styles.warn}`}>
                {detail.status === 'live' ? 'Live' : detail.status === 'draft' ? 'Draft' : 'Archived'}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className={styles.editTabs} role="tablist" aria-label="Product sections">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={styles.tab} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {errors && (
        <div className={styles.panel} role="alert">
          <strong className={styles.alert}>{errors.message}</strong>
          {(errors.general.length > 0 || Object.keys(errors.fields).length > 0) && (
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
          )}
        </div>
      )}
      {notice && (
        <p className={styles.okText} role="status">
          {notice}
        </p>
      )}

      <div className={styles.editorLayout}>
        <section className={styles.panel} aria-label={TABS.find((t) => t.key === tab)?.label}>
          {tab === 'basics' && <BasicsTab doc={doc} edit={edit} err={err} divisions={divisions} isNew={!id} />}
          {tab === 'size' && <SizeTab doc={doc} edit={edit} err={err} />}
          {tab === 'print' && <PrintTab doc={doc} edit={edit} />}
          {tab === 'options' && <OptionsTab doc={doc} edit={edit} err={err} lists={lists} />}
          {tab === 'qty' && <QuantityTab doc={doc} edit={edit} err={err} />}
          {tab === 'charges' && <ChargesTab doc={doc} edit={edit} err={err} taxClasses={taxClasses} />}
          {tab === 'templates' && <TemplatesTab productId={id} templates={templates} />}
          {tab === 'publish' && (
            <div className={styles.stack}>
              <h2 className={styles.h2}>Publishing</h2>
              {!id ? (
                <p className={styles.note}>Save the product first. It starts as a draft that only staff can see.</p>
              ) : (
                <>
                  {dirty && <p className={styles.alert}>You have unsaved edits. Save before you publish.</p>}
                  {detail && detail.problems.length > 0 ? (
                    <>
                      <p className={styles.note}>This product cannot go live yet:</p>
                      <ul className={styles.problems}>
                        {detail.problems.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className={styles.okText}>All checks pass. The product can go live.</p>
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
                      <Button kind="secondary" onClick={() => setConfirm('archive')} disabled={busy}>
                        Archive
                      </Button>
                    )}
                    <Button kind="danger" onClick={() => setConfirm('delete')} disabled={busy}>
                      Delete
                    </Button>
                  </div>
                  <p className={styles.note}>A product that has been ordered cannot be deleted; archive it instead. Orders keep what they paid for.</p>
                </>
              )}
            </div>
          )}
        </section>
        <PriceTester doc={doc} />
      </div>

      <div className={styles.stickyBar}>
        {dirty && <span className={styles.note}>Unsaved edits</span>}
        <Button kind="quiet" onClick={() => (dirty ? setConfirm('leave') : router.push('/admin/products'))}>
          {dirty ? 'Discard' : 'Back'}
        </Button>
        <Button busy={busy} icon={<Save size={16} aria-hidden />} onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save product'}
        </Button>
      </div>

      <Dialog
        title={confirm === 'delete' ? 'Delete this product?' : confirm === 'archive' ? 'Archive this product?' : 'Discard changes?'}
        description={
          confirm === 'delete'
            ? 'It is removed for good, with its templates. This cannot be undone.'
            : confirm === 'archive'
              ? 'Customers can no longer order it. Past orders are not changed.'
              : 'Your edits to this product are lost.'
        }
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        actions={
          <>
            <DialogClose asChild>
              <Button kind="quiet">Keep editing</Button>
            </DialogClose>
            <Button
              kind={confirm === 'archive' ? 'primary' : 'danger'}
              onClick={() => (confirm === 'delete' ? remove() : confirm === 'archive' ? setStatus('archived') : router.push('/admin/products'))}
            >
              {confirm === 'delete' ? 'Delete' : confirm === 'archive' ? 'Archive' : 'Discard'}
            </Button>
          </>
        }
      />
    </div>
  );
}

/* ---------- the price tester: same calculation as the shop and checkout, on the unsaved document ---------- */

type QuoteStep = { key: string; label: string; note: string; amountPaise: number; kind: 'add' | 'result' };
type TesterResult = {
  quote:
    | { ok: true; unitPaise: number; subtotalPaise: number; taxLabel: string; taxPaise: number; totalPaise: number; steps: QuoteStep[] }
    | { ok: false; errors: Record<string, string[]> };
  problems: string[];
};

function PriceTester({ doc }: { doc: Doc }) {
  const [qty, setQty] = useState<number>(doc.qty.default);
  const [preset, setPreset] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number | boolean | null>>({});
  const [result, setResult] = useState<TesterResult | null>(null);
  const [failed, setFailed] = useState(false);
  const first = useRef(true);

  const selection = useMemo<Selection>(() => {
    const s: Selection = { qty, options: answers };
    if (doc.sizing.mode === 'preset') s.size = { preset: preset ?? doc.sizing.presets.find((p) => p.isDefault)?.code ?? doc.sizing.presets[0]?.code ?? '' };
    if (doc.sizing.mode === 'free') s.size = { widthMm: size?.w ?? doc.sizing.defaultWidthMm, heightMm: size?.h ?? doc.sizing.defaultHeightMm };
    return s;
  }, [qty, answers, preset, size, doc.sizing]);

  // price again a moment after the last edit, whatever changed: the document or the test choices
  const key = JSON.stringify([doc, selection]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        first.current = false;
        apiCall<TesterResult>('/api/v1/admin/products/quote', { body: { document: doc, selection } })
          .then((r) => live && (setResult(r), setFailed(false)))
          .catch(() => live && setFailed(true));
      },
      first.current ? 0 : 400,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for doc and selection
  }, [key]);

  const q = result?.quote;
  return (
    <aside className={`${styles.panel} ${styles.sticky}`} aria-label="Price tester">
      <h2 className={styles.h2}>Price tester</h2>
      <p className={styles.note}>Same calculation as the shop and checkout. Try any choice; unsaved edits count.</p>
      {doc.sizing.mode === 'preset' && (
        <Select
          label="Size"
          value={preset ?? doc.sizing.presets.find((p) => p.isDefault)?.code ?? doc.sizing.presets[0]?.code ?? ''}
          onValueChange={setPreset}
          options={doc.sizing.presets.map((p) => ({ value: p.code, label: p.label }))}
        />
      )}
      {doc.sizing.mode === 'free' && (
        <div className={styles.grid2}>
          <NumField
            label="Width (mm)"
            value={size?.w ?? doc.sizing.defaultWidthMm}
            onChange={(w) => setSize({ w, h: size?.h ?? (doc.sizing.mode === 'free' ? doc.sizing.defaultHeightMm : 0) })}
          />
          <NumField
            label="Height (mm)"
            value={size?.h ?? doc.sizing.defaultHeightMm}
            onChange={(h) => setSize({ h, w: size?.w ?? (doc.sizing.mode === 'free' ? doc.sizing.defaultWidthMm : 0) })}
          />
        </div>
      )}
      <NumField label="Quantity" value={qty} onChange={(v) => setQty(Math.round(v))} />
      {doc.options.map((o) => {
        const set = (v: string | number | boolean | null) => setAnswers((a) => ({ ...a, [o.key]: v }));
        if (o.type === 'choice')
          return (
            <Select
              key={o.key}
              label={o.label}
              value={String(answers[o.key] ?? o.values.find((v) => v.isDefault)?.code ?? '')}
              onValueChange={set}
              options={o.values.filter((v) => v.active).map((v) => ({ value: v.code, label: v.label }))}
            />
          );
        if (o.type === 'toggle' || o.type === 'file') return <CheckField key={o.key} label={o.label} checked={answers[o.key] === true} onChange={set} />;
        if (o.type === 'number') return <NumField key={o.key} label={o.label} value={Number(answers[o.key] ?? o.defaultValue ?? 0)} onChange={set} />;
        return <TextField key={o.key} label={o.label} value={String(answers[o.key] ?? '')} onChange={set} />;
      })}
      {failed && <p className={styles.alert}>The tester could not price this just now.</p>}
      {q && !q.ok && (
        <ul className={styles.problems}>
          {Object.values(q.errors)
            .flat()
            .map((m) => (
              <li key={m}>{m}</li>
            ))}
        </ul>
      )}
      {q?.ok && (
        <>
          <dl className={styles.facts}>
            <dt>Per unit</dt>
            <dd>{formatMoney(q.unitPaise)}</dd>
            <dt>Subtotal</dt>
            <dd>{formatMoney(q.subtotalPaise)}</dd>
            <dt>{q.taxLabel}</dt>
            <dd>{formatMoney(q.taxPaise)}</dd>
            <dt>
              <strong>Total</strong>
            </dt>
            <dd>
              <strong>{formatMoney(q.totalPaise)}</strong>
            </dd>
          </dl>
          <details>
            <summary>How this price is made</summary>
            <ul className={styles.plain}>
              {q.steps.map((s) => (
                <li key={s.key} className={styles.note}>
                  <strong>{s.label}</strong> {formatMoney(s.amountPaise)}
                  <br />
                  {s.note}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </aside>
  );
}
