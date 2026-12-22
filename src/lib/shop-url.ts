import { defaultSelection, type PricingProduct, type Selection } from '@/lib/pricing';

/**
 * A choice in a link (D100): `?size=100x70` or `?preset=a5`, `qty=250`, and `o.<key>=<answer>` for each option.
 * The product page, the calculator, the designer and the upload page all read and write it, so a link
 * carries what the customer chose and can be shared. Display only: the cart prices again on the server.
 */
export type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Writes a selection as query parameters. Defaults are written too, so the link means the same later. */
export function selectionToParams(sel: Selection): URLSearchParams {
  const q = new URLSearchParams();
  if (sel.size && 'preset' in sel.size) q.set('preset', sel.size.preset);
  else if (sel.size) q.set('size', `${sel.size.widthMm}x${sel.size.heightMm}`);
  if (sel.swap) q.set('swap', '1');
  q.set('qty', String(sel.qty));
  for (const [key, v] of Object.entries(sel.options ?? {})) if (v !== null && v !== '') q.set(`o.${key}`, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  return q;
}

/** Reads a selection from query parameters. Anything that does not fit the product is ignored, never trusted. */
export function selectionFromParams(product: PricingProduct, params: Params | URLSearchParams): Selection {
  const get = (k: string) => (params instanceof URLSearchParams ? (params.get(k) ?? undefined) : first(params[k]));
  const sel = defaultSelection(product);
  const s = product.sizing;

  if (s.mode === 'preset') {
    const code = get('preset');
    if (code && s.presets.some((p) => p.code === code)) sel.size = { preset: code };
  } else if (s.mode === 'free') {
    const m = /^(\d{1,4}(?:\.\d{1,2})?)x(\d{1,4}(?:\.\d{1,2})?)$/.exec(get('size') ?? '');
    if (m) {
      const [w, h] = [Number(m[1]), Number(m[2])];
      if (w >= s.minWidthMm && w <= s.maxWidthMm && h >= s.minHeightMm && h <= s.maxHeightMm) sel.size = { widthMm: w, heightMm: h };
    }
    if (get('swap') === '1' && s.allowSwap) sel.swap = true;
  }

  const qty = Number(get('qty'));
  if (Number.isInteger(qty) && qty >= product.qty.min && qty <= product.qty.max) sel.qty = qty;

  const options = { ...(sel.options ?? {}) };
  for (const o of product.options) {
    const raw = get(`o.${o.key}`);
    if (raw === undefined) continue;
    if (o.type === 'choice') {
      if (o.values.some((v) => v.code === raw)) options[o.key] = raw;
    } else if (o.type === 'toggle') options[o.key] = raw === '1';
    else if (o.type === 'number') {
      const n = Number(raw);
      if (raw !== '' && Number.isFinite(n)) options[o.key] = n;
    } else if (o.type === 'text') options[o.key] = raw.slice(0, o.maxLength ?? 200);
  }
  sel.options = options;
  return sel;
}
