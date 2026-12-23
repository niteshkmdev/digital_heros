'use client';

import { Copy, Eye, FileUp, Grid3x3, ImagePlus, Redo2, Save, ShoppingCart, TriangleAlert, Type, Undo2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Tabs } from 'radix-ui';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import { createDesign, DesignApiError, fetchDesign, replaceDesign } from '@/lib/design/api';
import { parseCsv, type CsvData } from '@/lib/design/csv';
import { clearDraft, loadDraft, saveDraft } from '@/lib/design/draft';
import { editorReducer, initialEditor } from '@/lib/design/editor';
import { loadFontsFor, type FontSet } from '@/lib/design/font-loader';
import { checkRow } from '@/lib/design/rows';
import type { Scene } from '@/lib/design/scene';
import { addImage, addText, blankScene, duplicateElement, fillImageSlot, findElement, fitSceneToSize, isEditable, moveBy, removeElement, updateElement } from '@/lib/design/scene-ops';
import { buildSvg, type SvgNode } from '@/lib/design/svg';
import { priceQuote, type Selection } from '@/lib/pricing';
import { selectionFromParams } from '@/lib/shop-url';
import { cx } from '@/lib/format';
import { fileLink, UploadError, uploadFile } from '@/lib/upload';
import type { PublicProduct } from '@/server/services/catalogue';
import type { PublicTemplate } from '@/server/services/templates';
import { Canvas } from './Canvas';
import { DataPanel } from './DataPanel';
import { ElementPanel } from './ElementPanel';
import { OrderPanel } from './OrderPanel';
import { SvgTree } from './SvgTree';
import { TemplatePanel } from './TemplatePanel';
import styles from '@/styles/modules/components/designer.module.css';

type Props = { product: PublicProduct; templates: PublicTemplate[]; assets: Record<string, string> };
type Notice = { tone: 'ok' | 'bad' | 'info'; text: string; signIn?: boolean; cart?: boolean } | null;

const IMAGE_TYPES = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';
const sameSize = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Pixel size of a picture file, read in the browser. SVG is vector, so its pixel size is 0 (D44). */
function measureImage(file: File, url: string): Promise<{ srcWidthPx: number; srcHeightPx: number; ratio?: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const vector = file.type === 'image/svg+xml';
    img.onload = () => {
      const w = img.naturalWidth || 100;
      const h = img.naturalHeight || 100;
      // a vector has no pixels (0 never warns); its shape travels as a ratio
      resolve(vector ? { srcWidthPx: 0, srcHeightPx: 0, ratio: w / h } : { srcWidthPx: w, srcHeightPx: h });
    };
    img.onerror = () => resolve({ srcWidthPx: 0, srcHeightPx: 0 });
    img.src = url;
  });
}

export function Designer({ product, templates, assets }: Props) {
  const pricing = product.pricing;
  const print = product.print;
  const params = useSearchParams();
  const { data: session } = useSession();
  const signedIn = Boolean(session);

  /* ----- what the customer chose, and the design ----- */
  const first = useMemo(() => {
    // a link from the product page carries the size and options already chosen (D100)
    const sel = selectionFromParams(pricing, params);
    const q = priceQuote(pricing, sel);
    const size = q.ok ? { widthMm: q.widthMm, heightMm: q.heightMm } : { widthMm: 100, heightMm: 100 };
    // a gallery link can name the template to start from
    const t = templates.find((x) => x.id === params.get('template')) ?? templates.find((x) => q.ok && x.sizePresetCode && x.sizePresetCode === q.presetCode) ?? templates.find((x) => sameSize(x.widthMm, size.widthMm) && sameSize(x.heightMm, size.heightMm)) ?? templates[0] ?? null;
    return { sel, templateId: t?.id ?? null, scene: t ? fitSceneToSize(t.scene, size.widthMm, size.heightMm) : blankScene(size, print) };
  }, [pricing, templates, print, params]);

  const [selection, setSelection] = useState<Selection>(first.sel);
  const [templateId, setTemplateId] = useState<string | null>(first.templateId);
  const [name, setName] = useState(`${product.name} design`);
  const [state, dispatch] = useReducer(editorReducer, first.scene, initialEditor);
  const { scene, selectedId } = state;
  const quote = useMemo(() => priceQuote(pricing, selection), [pricing, selection]);

  const [guides, setGuides] = useState(true);
  const [tab, setTab] = useState('design');
  const [fonts, setFonts] = useState<FontSet>(new Map());
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [designId, setDesignId] = useState<string | null>(null);
  // saving again and pressing the cart button updates that cart line, so the button says so
  const [inCart, setInCart] = useState(false);
  const [artwork, setArtwork] = useState<{ id: string; name: string } | null>(null);
  const [csv, setCsv] = useState<CsvData | null>(null);
  const [csvName, setCsvName] = useState<string | null>(null);
  const [csvRow, setCsvRow] = useState(0);
  const [problemRows, setProblemRows] = useState<{ row: number; why: string }[] | null>(null);
  const ready = useRef(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const artworkInput = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<string | null>(null);

  const apply = useCallback((next: Scene, select?: string | null) => dispatch({ type: 'apply', scene: next, select }), []);
  const nextUrl = (id?: string | null) => `/login?next=${encodeURIComponent(`/design/${product.slug}${id ? `?design=${id}` : ''}`)}`;

  /* ----- restore: a saved design, else the browser draft ----- */
  const wantedDesign = params.get('design');
  const linked = params.has('qty') || params.has('template');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (wantedDesign) {
        try {
          const d = await fetchDesign(wantedDesign);
          if (cancelled) return;
          dispatch({ type: 'reset', scene: d.scene });
          setSelection(d.selection);
          setTemplateId(d.templateId);
          setName(d.name);
          setDesignId(d.id);
          if (d.artworkFileId) setArtwork({ id: d.artworkFileId, name: 'Your artwork' });
        } catch (e) {
          if (!cancelled) setNotice({ tone: 'bad', text: e instanceof DesignApiError && e.status === 401 ? 'Sign in to open your saved design.' : 'We could not open that design.', signIn: e instanceof DesignApiError && e.status === 401 });
        }
      } else {
        // a link that carries choices (from the product page) starts fresh with them; an old draft would overwrite them
        const draft = linked ? null : loadDraft(product.slug);
        if (draft && draft.productVersion === product.version && !cancelled) {
          dispatch({ type: 'reset', scene: draft.scene });
          setSelection(draft.selection);
          setTemplateId(draft.templateId);
          setName(draft.name || `${product.name} design`);
          setNotice({ tone: 'info', text: 'We brought back the design you were working on.' });
        }
      }
      ready.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [wantedDesign, linked, product.slug, product.version, product.name]);

  /* ----- keep a browser draft (D46) ----- */
  useEffect(() => {
    if (!ready.current) return;
    const t = setTimeout(() => saveDraft(product.slug, { v: 1, scene, templateId, name, selection, productVersion: product.version }), 500);
    return () => clearTimeout(t);
  }, [scene, templateId, name, selection, product.slug, product.version]);

  /* ----- fonts: load what the design uses ----- */
  const fontNeeds = useMemo(() => {
    const list = scene.elements.flatMap((e) => (e.kind === 'text' ? [{ font: e.font, weight: e.weight }] : []));
    if (tab === 'template') for (const t of templates) for (const e of t.scene.elements) if (e.kind === 'text') list.push({ font: e.font, weight: e.weight });
    return list;
  }, [scene.elements, tab, templates]);
  const fontKeys = useMemo(() => [...new Set(fontNeeds.map((f) => `${f.font}|${f.weight}`))].sort().join(','), [fontNeeds]);
  useEffect(() => {
    let live = true;
    if (fontNeeds.length)
      loadFontsFor(fontNeeds)
        .then((set) => live && setFonts(set))
        .catch(() => live && setNotice({ tone: 'bad', text: 'A font did not load. Check your connection and reload.' }));
    return () => {
      live = false;
    };
    // fontKeys stands in for fontNeeds: same content, stable identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontKeys]);

  /* ----- picture links for files we did not just upload ----- */
  const fileIds = useMemo(() => scene.elements.flatMap((e) => (e.kind === 'image' && e.fileId ? [e.fileId] : [])), [scene.elements]);
  useEffect(() => {
    if (!signedIn) return;
    const missing = fileIds.filter((id) => !urls[id]);
    for (const id of missing)
      fileLink(id, 'inline')
        .then((url) => setUrls((u) => ({ ...u, [id]: url })))
        .catch(() => undefined);
  }, [fileIds, signedIn, urls]);

  /* ----- the layout follows the chosen size (D48), after typing settles ----- */
  const qW = quote.ok ? quote.widthMm : null;
  const qH = quote.ok ? quote.heightMm : null;
  const sizeSynced = qW === null || qH === null || (sameSize(scene.widthMm, qW) && sameSize(scene.heightMm, qH));
  useEffect(() => {
    if (qW === null || qH === null || sizeSynced) return;
    const t = setTimeout(() => dispatch({ type: 'apply', scene: fitSceneToSize(scene, qW, qH) }), 400);
    return () => clearTimeout(t);
  }, [qW, qH, sizeSynced, scene]);

  /* ----- drawing ----- */
  const row = csv?.rows[Math.min(csvRow, csv.rows.length - 1)];
  const rendered = useMemo(
    () => buildSvg(scene, { mode: 'preview', fonts, guides, productDpi: print.dpi, csvRow: row, imageHref: (id) => urls[id] ?? assets[id] ?? null }),
    [scene, fonts, guides, print.dpi, row, urls, assets],
  );
  const thumbs = useMemo(
    () =>
      new Map(
        templates.map((t, i) => [t.id, buildSvg(t.scene, { mode: 'preview', fonts, guides: false, imageHref: (id) => assets[id] ?? null, idSuffix: `-t${i}` }).node] as const),
      ),
    [templates, fonts, assets],
  );

  /* ----- actions ----- */
  const selected = findElement(scene, selectedId);
  const canEditSelected = selected ? isEditable(selected) : false;
  const remove = useCallback(() => {
    if (selected && isEditable(selected)) apply(removeElement(scene, selected.id), null);
  }, [selected, scene, apply]);
  const duplicate = useCallback(() => {
    if (!selected) return;
    const out = duplicateElement(scene, selected.id);
    apply(out.scene, out.id);
  }, [selected, scene, apply]);

  const textCount = scene.elements.filter((e) => e.kind === 'text').length;
  const addTextBox = () => {
    if (textCount >= 60) return setNotice({ tone: 'bad', text: 'That is the most text boxes one design can have.' });
    const out = addText(scene);
    apply(out.scene, out.id);
    setTab('design');
  };

  const askSignIn = (text: string) => setNotice({ tone: 'info', text, signIn: true });
  const chooseImage = (targetId: string | null) => {
    if (!signedIn) return askSignIn('Sign in to add a logo or picture. Your design stays here while you do.');
    imageTarget.current = targetId;
    imageInput.current?.click();
  };
  const onImageFile = async (file: File) => {
    setBusy(true);
    setNotice({ tone: 'info', text: `Uploading ${file.name}…` });
    try {
      const uploaded = await uploadFile(file, 'logo');
      const local = URL.createObjectURL(file);
      const dims = await measureImage(file, local);
      setUrls((u) => ({ ...u, [uploaded.id]: local }));
      const { ratio, ...pixels } = dims;
      const info = { fileId: uploaded.id, ...pixels };
      const target = imageTarget.current;
      if (target) apply(fillImageSlot(scene, target, info), target);
      else {
        const out = addImage(scene, { ...info, ratio });
        apply(out.scene, out.id);
      }
      setNotice(null);
    } catch (e) {
      setNotice({ tone: 'bad', text: e instanceof UploadError ? e.message : 'The upload did not work. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const changeSelection = (next: Selection) => setSelection(next);

  const pickTemplate = (t: PublicTemplate | null) => {
    setTemplateId(t?.id ?? null);
    if (!t) {
      apply(blankScene({ widthMm: scene.widthMm, heightMm: scene.heightMm }, print), null);
      return;
    }
    const s = pricing.sizing;
    // a named size the template was made for: switch the product to it so nothing is stretched
    const preset = s.mode === 'preset' ? s.presets.find((p) => p.code === t.sizePresetCode) ?? s.presets.find((p) => sameSize(p.widthMm, t.widthMm) && sameSize(p.heightMm, t.heightMm)) : undefined;
    if (preset) {
      setSelection({ ...selection, size: { preset: preset.code }, swap: false });
      apply(fitSceneToSize(t.scene, preset.widthMm, preset.heightMm), null);
    } else apply(fitSceneToSize(t.scene, scene.widthMm, scene.heightMm), null);
  };

  const startOver = () => {
    clearDraft(product.slug);
    setSelection(first.sel);
    setTemplateId(first.templateId);
    setCsv(null);
    setProblemRows(null);
    apply(first.scene, null);
    setNotice({ tone: 'info', text: 'Started over. Undo brings your design back.' });
  };

  /* ----- merge list ----- */
  const fileOption = pricing.options.find((o) => o.type === 'file');
  const onCsvFile = async (file: File) => {
    setBusy(true);
    setProblemRows(null);
    try {
      const data = parseCsv(await file.text());
      setCsv(data);
      setCsvName(file.name);
      setCsvRow(0);
      // a text box named like a column is linked for the customer
      let next = scene;
      for (const e of scene.elements)
        if (e.kind === 'text' && !e.locked && !e.csvColumn) {
          const match = data.columns.find((c) => c.toLowerCase() === (e.key ?? '').toLowerCase());
          if (match) next = updateElement(next, e.id, { csvColumn: match });
        }
      if (next !== scene) apply(next);
      if (signedIn && fileOption) {
        const up = await uploadFile(file, 'csv');
        setSelection((s) => ({ ...s, options: { ...s.options, [fileOption.key]: up.id } }));
      }
    } catch (e) {
      setNotice({ tone: 'bad', text: e instanceof UploadError ? e.message : 'We could not read that file.' });
    } finally {
      setBusy(false);
    }
  };
  const linkColumn = (id: string, column: string | null) => apply(updateElement(scene, id, { csvColumn: column }));
  const checkAllRows = async () => {
    if (!csv) return;
    setBusy(true);
    const found: { row: number; why: string }[] = [];
    for (let i = 0; i < csv.rows.length; i++) {
      const why = checkRow(scene, fonts, csv.rows[i]);
      if (why) found.push({ row: i, why });
      // give the browser a breath every few rows so the page stays usable
      if (i % 25 === 24) await new Promise((r) => setTimeout(r, 0));
    }
    setProblemRows(found);
    setBusy(false);
  };

  /* ----- finished artwork instead of a design (D49) ----- */
  const onArtworkFile = async (file: File) => {
    setBusy(true);
    setNotice({ tone: 'info', text: `Uploading ${file.name}…` });
    try {
      const up = await uploadFile(file, 'artwork');
      setArtwork({ id: up.id, name: up.originalName });
      setNotice({ tone: 'ok', text: 'Artwork uploaded. Our team checks it and sends a proof before printing.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: e instanceof UploadError ? e.message : 'The upload did not work. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  /* ----- save ----- */
  /** Saves the design and returns its id, or null when it could not be saved (the notice says why). */
  const save = async (then?: 'cart'): Promise<string | null> => {
    if (!signedIn) {
      askSignIn(then ? 'Sign in to add this to your cart. What you made stays here while you do.' : 'Sign in to save your design. What you made stays here while you do.');
      return null;
    }
    if (!quote.ok) {
      setNotice({ tone: 'bad', text: 'Fix your size, quantity or options first (see the Order tab).' });
      return null;
    }
    setBusy(true);
    try {
      const payload = {
        product: product.slug,
        templateId: artwork ? null : templateId,
        name: name.trim() || `${product.name} design`,
        scene: artwork ? blankScene({ widthMm: quote.widthMm, heightMm: quote.heightMm }, print) : scene,
        selection: { ...quote.selection, size: quote.selection.size ?? undefined },
        artworkFileId: artwork?.id ?? null,
      };
      const saved = designId ? await replaceDesign(designId, payload) : await createDesign(payload);
      setDesignId(saved.id);
      window.history.replaceState(null, '', `/design/${product.slug}?design=${saved.id}`);
      if (!then) setNotice({ tone: 'ok', text: 'Saved to your account.' });
      return saved.id;
    } catch (e) {
      if (e instanceof DesignApiError) {
        const detail = Object.values(e.fields).flat()[0];
        setNotice({ tone: 'bad', text: detail ? `${e.message} ${detail}` : e.message, signIn: e.status === 401 });
      } else setNotice({ tone: 'bad', text: 'Saving did not work. Try again.' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  /** Saves, then puts the saved design in the cart. The server prices it again (D60). */
  const addToCart = async () => {
    const id = await save('cart');
    if (!id) return;
    setBusy(true);
    try {
      await apiCall('/api/v1/cart/items', { body: { designId: id } });
      setNotice({ tone: 'ok', text: inCart ? 'Your cart is updated.' : 'Added to your cart.', cart: true });
      setInCart(true);
    } catch (e) {
      setNotice({ tone: 'bad', text: e instanceof ApiClientError ? (Object.values(e.fields).flat()[0] ?? e.message) : 'We could not add it to your cart.' });
    } finally {
      setBusy(false);
    }
  };

  /* ----- keyboard (arrows move, Delete removes, undo and redo) ----- */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [role="combobox"], [contenteditable="true"]')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      dispatch({ type: 'redo' });
    } else if (mod && e.key.toLowerCase() === 'd' && selected) {
      e.preventDefault();
      duplicate();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected && canEditSelected) {
      e.preventDefault();
      remove();
    } else if (selected && canEditSelected && e.key.startsWith('Arrow') && !t.closest('button[role="tab"]')) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      apply(moveBy(scene, selected.id, dx, dy));
    } else if (e.key === 'Escape') dispatch({ type: 'select', id: null });
  };

  const reportList = Object.values(rendered.report);
  const attention = reportList.filter((r) => r.overflow || r.missing?.length).length;
  const sizeLabel = `${Math.round(scene.widthMm * 10) / 10} × ${Math.round(scene.heightMm * 10) / 10} mm`;
  const showData = product.routes.csv;
  const showUpload = product.routes.upload;
  const canSave = !busy && sizeSynced && quote.ok;

  return (
    <div className={styles.designer} onKeyDown={onKeyDown}>
      <header className={styles.head}>
        <div className={styles.headName}>
          <Field label="Design name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className={styles.headActions}>
          <span className={styles.size}>{sizeLabel}</span>
          <Button kind="secondary" icon={<Save size={17} aria-hidden />} disabled={!canSave} onClick={() => void save()}>
            {designId ? 'Save changes' : 'Save design'}
          </Button>
          <Button icon={<ShoppingCart size={17} aria-hidden />} disabled={!canSave} onClick={() => void addToCart()}>
            {inCart ? 'Update cart' : 'Add to cart'}
          </Button>
        </div>
      </header>

      {notice && (
        <p className={cx(styles.notice, styles[notice.tone])} role={notice.tone === 'bad' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          {notice.cart && (
            <Link href="/cart" className={styles.noticeLink}>
              View cart
            </Link>
          )}
          {notice.signIn && (
            <Link href={nextUrl(designId)} className={styles.noticeLink}>
              Sign in
            </Link>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}>
            ×
          </button>
        </p>
      )}

      <div className={styles.workspace}>
        <div className={styles.stageCol}>
          <div className={styles.toolbar} role="toolbar" aria-label="Design tools">
            <Button kind="quiet" size="sm" icon={<Type size={16} aria-hidden />} onClick={addTextBox} disabled={Boolean(artwork)}>
              Text
            </Button>
            <Button kind="quiet" size="sm" icon={<ImagePlus size={16} aria-hidden />} onClick={() => chooseImage(null)} disabled={busy || Boolean(artwork)}>
              Logo
            </Button>
            <span className={styles.sep} aria-hidden />
            <Button kind="quiet" size="sm" aria-label="Undo" icon={<Undo2 size={16} aria-hidden />} disabled={state.past.length === 0} onClick={() => dispatch({ type: 'undo' })} />
            <Button kind="quiet" size="sm" aria-label="Redo" icon={<Redo2 size={16} aria-hidden />} disabled={state.future.length === 0} onClick={() => dispatch({ type: 'redo' })} />
            <span className={styles.sep} aria-hidden />
            <Button kind="quiet" size="sm" aria-label="Duplicate" icon={<Copy size={16} aria-hidden />} disabled={!selected || !canEditSelected} onClick={duplicate} />
            <Button kind="quiet" size="sm" aria-label="Delete" icon={<Trash2 size={16} aria-hidden />} disabled={!selected || !canEditSelected} onClick={remove} />
            <span className={styles.sep} aria-hidden />
            <Button kind="quiet" size="sm" aria-pressed={guides} icon={guides ? <Grid3x3 size={16} aria-hidden /> : <Eye size={16} aria-hidden />} onClick={() => setGuides((g) => !g)}>
              {guides ? 'Guides on' : 'Guides off'}
            </Button>
          </div>

          <div className={styles.stage}>
            {artwork ? (
              <div className={styles.artwork}>
                <FileUp size={32} aria-hidden />
                <p>
                  <strong>{artwork.name}</strong>
                </p>
                <p className={styles.hint}>Your own artwork is printed as supplied. We do not preview it here; our team makes a proof for you to approve.</p>
                <Button kind="quiet" size="sm" onClick={() => setArtwork(null)}>
                  Design online instead
                </Button>
              </div>
            ) : (
              <Canvas
                scene={scene}
                rendered={rendered}
                selectedId={selectedId}
                label={`${product.name} artwork, ${sizeLabel}. Use the layers list to pick a part, then arrow keys to move it.`}
                onSelect={(id) => dispatch({ type: 'select', id })}
                onBegin={() => dispatch({ type: 'begin' })}
                onLive={(s) => dispatch({ type: 'live', scene: s })}
                onEnd={() => dispatch({ type: 'end' })}
              />
            )}
          </div>
          {guides && !artwork && (
            <p className={styles.legend}>
              <span className={styles.keyCut}>Cut line</span> <span className={styles.keySafe}>Safe area: keep everything inside</span> <span className={styles.keyBleed}>Bleed: trimmed off</span>
            </p>
          )}
          {attention > 0 && (
            <p className={styles.alert} role="status">
              <TriangleAlert size={15} aria-hidden /> {attention} text box{attention === 1 ? '' : 'es'} need{attention === 1 ? 's' : ''} attention.
            </p>
          )}
        </div>

        <Tabs.Root className={styles.panel} value={tab} onValueChange={setTab}>
          <Tabs.List className={styles.tabs} aria-label="Design settings">
            <Tabs.Trigger value="design">Design</Tabs.Trigger>
            {templates.length > 0 && <Tabs.Trigger value="template">Templates</Tabs.Trigger>}
            <Tabs.Trigger value="order">Order</Tabs.Trigger>
            {showData && <Tabs.Trigger value="data">List</Tabs.Trigger>}
            {showUpload && <Tabs.Trigger value="upload">Upload</Tabs.Trigger>}
          </Tabs.List>

          <Tabs.Content value="design" className={styles.tabBody}>
            <ElementPanel
              scene={scene}
              selectedId={selectedId}
              report={rendered.report}
              productDpi={print.dpi}
              onSelect={(id) => dispatch({ type: 'select', id })}
              onApply={(s) => apply(s)}
              onBegin={() => dispatch({ type: 'begin' })}
              onLive={(s) => dispatch({ type: 'live', scene: s })}
              onEnd={() => dispatch({ type: 'end' })}
              onDuplicate={duplicate}
              onDelete={remove}
              onReplaceImage={chooseImage}
            />
          </Tabs.Content>
          <Tabs.Content value="template" className={styles.tabBody}>
            <TemplatePanel
              templates={templates}
              activeId={templateId}
              onPick={pickTemplate}
              thumb={(t) => {
                const node = thumbs.get(t.id);
                return node ? <SvgTree node={node} /> : null;
              }}
            />
            <Button kind="quiet" size="sm" onClick={startOver}>
              Start over
            </Button>
          </Tabs.Content>
          <Tabs.Content value="order" className={styles.tabBody}>
            <OrderPanel product={pricing} selection={selection} quote={quote} onChange={changeSelection} />
          </Tabs.Content>
          {showData && (
            <Tabs.Content value="data" className={styles.tabBody}>
              <DataPanel
                csv={csv}
                fileName={csvName}
                row={csvRow}
                scene={scene}
                busy={busy}
                signedIn={signedIn}
                problemRows={problemRows}
                onFile={onCsvFile}
                onRow={setCsvRow}
                onMap={linkColumn}
                onCheck={checkAllRows}
                onClear={() => {
                  setCsv(null);
                  setProblemRows(null);
                }}
              />
            </Tabs.Content>
          )}
          {showUpload && (
            <Tabs.Content value="upload" className={styles.tabBody}>
              <div className={styles.stack}>
                <p className={styles.hint}>Already have print-ready artwork? Upload it instead of designing here (PDF, AI, PNG, JPG or SVG). We make a proof for you to approve before printing.</p>
                <input ref={artworkInput} type="file" accept=".pdf,.ai,.png,.jpg,.jpeg,.svg" hidden onChange={(e) => e.target.files?.[0] && signedIn && onArtworkFile(e.target.files[0])} />
                <Button
                  kind="secondary"
                  icon={<FileUp size={17} aria-hidden />}
                  disabled={busy}
                  onClick={() => (signedIn ? artworkInput.current?.click() : askSignIn('Sign in to upload your artwork. Your design stays here while you do.'))}
                >
                  {artwork ? 'Replace artwork' : 'Choose your artwork'}
                </Button>
              </div>
            </Tabs.Content>
          )}
        </Tabs.Root>
      </div>
      <input ref={imageInput} type="file" accept={IMAGE_TYPES} hidden onChange={(e) => e.target.files?.[0] && onImageFile(e.target.files[0])} />
    </div>
  );
}

export type { SvgNode };
