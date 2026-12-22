'use client';

import { FileCheck2, Ruler, ShoppingBag, Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import { blankScene } from '@/lib/design/scene-ops';
import { cx, formatMoney } from '@/lib/format';
import { priceQuote, type Selection } from '@/lib/pricing';
import { selectionToParams } from '@/lib/shop-url';
import { UploadError, uploadFile } from '@/lib/upload';
import type { PublicProduct } from '@/server/services/catalogue';
import styles from '@/styles/modules/pages/storefront.module.css';

type Picked = { id: string; name: string; sizeBytes: number };

/** Finished artwork instead of a design (D101): upload one file, then save it as a design and add it to the cart. */
export function UploadView({ products, product, initial }: { products: { slug: string; name: string }[]; product: PublicProduct; initial: Selection }) {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<'upload' | 'cart' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quote = useMemo(() => priceQuote(product.pricing, initial), [product, initial]);
  const query = selectionToParams(initial).toString();
  const here = `/upload?product=${product.slug}&${query}`;

  const take = async (file: File) => {
    setError(null);
    setBusy('upload');
    try {
      const up = await uploadFile(file, 'artwork');
      setPicked({ id: up.id, name: file.name, sizeBytes: file.size });
    } catch (e) {
      setError(e instanceof UploadError ? e.message : 'The upload did not work. Try again.');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  const addToCart = async () => {
    if (!picked || !quote.ok) return;
    setError(null);
    setBusy('cart');
    try {
      // the scene is empty: the file is printed as supplied (D49); staff make the proof
      const saved = await apiCall<{ id: string }>('/api/v1/designs', {
        body: {
          product: product.slug,
          templateId: null,
          name: `${product.name}, ${picked.name}`.slice(0, 120),
          scene: blankScene({ widthMm: quote.widthMm, heightMm: quote.heightMm }, product.print),
          selection: { ...quote.selection, size: quote.selection.size ?? undefined },
          artworkFileId: picked.id,
        },
      });
      await apiCall('/api/v1/cart/items', { body: { designId: saved.id } });
      router.push('/cart');
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : 'We could not add it to the cart. Try again.');
      setBusy(null);
    }
  };

  const summary = quote.ok
    ? [
        quote.presetLabel ? `${quote.presetLabel} (${quote.widthMm} × ${quote.heightMm} mm)` : `${quote.widthMm} × ${quote.heightMm} mm`,
        ...quote.options.filter((o) => o.answer && o.answer !== 'No').map((o) => o.answer),
        `${quote.qty.toLocaleString('en-IN')} units`,
        `${formatMoney(quote.totalPaise)} incl. ${quote.taxLabel}`,
      ].join(', ')
    : 'Check your size and options on the product page.';

  return (
    <div className={styles.stack}>
      <Select
        label="This artwork is for"
        value={product.slug}
        onValueChange={(slug) => router.push(`/upload?product=${slug}`)}
        options={products.map((p) => ({ value: p.slug, label: p.name }))}
      />
      <p className={styles.hint}>{summary}</p>

      {!isPending && !session ? (
        <div className={styles.band}>
          <p>Sign in to upload your artwork. Your choices stay in this link.</p>
          <div className={styles.row}>
            <Link href={`/login?next=${encodeURIComponent(here)}`}>Sign in</Link>
            <Link href={`/register?next=${encodeURIComponent(here)}`}>Create account</Link>
          </div>
        </div>
      ) : (
        <>
          <div
            className={cx(styles.drop, over && styles.dropOver)}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files[0];
              if (f) void take(f);
            }}
          >
            <Upload size={26} aria-hidden />
            <p>
              <strong>Drop a file here</strong>, or
            </p>
            <input
              ref={input}
              id="artwork-file"
              type="file"
              hidden
              accept=".pdf,.ai,.svg,.png,.jpg,.jpeg"
              onChange={(e) => e.target.files?.[0] && take(e.target.files[0])}
            />
            <Button kind="secondary" disabled={busy !== null} onClick={() => input.current?.click()}>
              {busy === 'upload' ? 'Uploading…' : picked ? 'Replace file' : 'Choose a file'}
            </Button>
            <p className={styles.hint}>PDF, AI, SVG, PNG or JPG, up to 50 MB. One design per file.</p>
          </div>

          {picked && (
            <div className={styles.fileRow}>
              <span>
                <FileCheck2 size={17} aria-hidden /> {picked.name} <small>({(picked.sizeBytes / 1024 / 1024).toFixed(1)} MB)</small>
              </span>
              <span className={styles.row}>
                <span className={styles.fileOk}>Ready for checks</span>
                <button
                  type="button"
                  className="inline-grid h-9 w-9 place-items-center rounded-lg"
                  aria-label={`Remove ${picked.name}`}
                  onClick={() => setPicked(null)}
                >
                  <Trash2 size={17} aria-hidden />
                </button>
              </span>
            </div>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <p className={styles.tip}>
            <Ruler size={18} aria-hidden /> Add {product.print.bleedMm} mm bleed on every side and keep text {product.print.safeMm} mm inside the cut. Staff
            check every file before your proof.
          </p>
          <div className={styles.row}>
            <Button icon={<ShoppingBag size={17} aria-hidden />} disabled={!picked || !quote.ok || busy !== null} onClick={addToCart}>
              {busy === 'cart' ? 'Adding…' : 'Add to cart'}
            </Button>
            <Link href={`/products/${product.slug}?${query}`}>Change size or options</Link>
          </div>
        </>
      )}
    </div>
  );
}
