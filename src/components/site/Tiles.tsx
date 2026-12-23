import Link from 'next/link';
import { formatMoney } from '@/lib/format';
import type { CatalogueItem } from '@/server/services/catalogue';
import type { ShowcaseItem } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Art } from './Art';

/** One product as a tile of the hub (equal weight for every product, PRD 12). */
export function ProductTile({ product, art, href, note }: { product: CatalogueItem; art: ShowcaseItem | undefined; href?: string; note?: string }) {
  return (
    <Link href={href ?? `/products/${product.slug}`} className={styles.tile}>
      <Art svg={art?.mockup ?? null} label={`${product.name}, illustration`} photo />
      <span className={styles.tileBody}>
        <h3 className={styles.tileTitle}>{product.name}</h3>
        <span className={styles.tileText}>{product.summary}</span>
        <ul className={styles.tags}>
          <li>{product.sizeSummary}</li>
          {product.optionLabels.slice(0, 2).map((l) => (
            <li key={l}>{l}</li>
          ))}
          {product.routes.csv && <li>One per row from a CSV</li>}
          {note && <li>{note}</li>}
        </ul>
        {product.fromUnitPaise !== null && (
          <span className={styles.from}>
            From
            <strong>
              {formatMoney(product.fromUnitPaise)} <small>each</small>
            </strong>
          </span>
        )}
      </span>
    </Link>
  );
}

const sizeQuery = (item: ShowcaseItem) =>
  new URLSearchParams(item.sizePresetCode ? { preset: item.sizePresetCode } : { size: `${item.widthMm}x${item.heightMm}` });

/** A finished piece: the design on its product, linked to the price at that size (D98, D105). */
export function WorkCard({ item, headingLevel = 3 }: { item: ShowcaseItem; headingLevel?: 2 | 3 }) {
  const H = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <div className={styles.work}>
      <Art svg={item.mockup} label={`${item.name}, ${item.product.name}, illustration`} photo />
      <H>{item.name}</H>
      <p>
        {item.product.name}, {item.widthMm} × {item.heightMm} mm
      </p>
      <Link href={`/products/${item.product.slug}?${sizeQuery(item).toString()}`} className={styles.price}>
        Price one like this<span className="sr-only"> ({item.name})</span>
      </Link>
    </div>
  );
}

/** The flat design, opened in the designer with this template already chosen. */
export function TemplateCard({ item, headingLevel = 3 }: { item: ShowcaseItem; headingLevel?: 2 | 3 }) {
  const H = `h${headingLevel}` as 'h2' | 'h3';
  const q = sizeQuery(item);
  q.set('template', item.id);
  return (
    <div className={styles.work}>
      <Art svg={item.svg} label={`${item.name}, design template`} widthMm={item.widthMm} heightMm={item.heightMm} />
      <H>{item.name}</H>
      <p>{item.product.name}</p>
      <Link href={`/design/${item.product.slug}?${q.toString()}`} className={styles.price}>
        Use this template<span className="sr-only"> ({item.name})</span>
      </Link>
    </div>
  );
}
