import Link from 'next/link';
import { formatMoney } from '@/lib/format';
import type { CatalogueItem } from '@/server/services/catalogue';
import type { ShowcaseItem } from '@/server/services/showcase';
import styles from '@/styles/modules/pages/storefront.module.css';
import { Art } from './Art';

/** One product as a tile of the hub (equal weight for every product, PRD 12). */
export function ProductTile({ product, art }: { product: CatalogueItem; art: ShowcaseItem | undefined }) {
  return (
    <Link href={`/products/${product.slug}`} className={styles.tile}>
      <Art svg={art?.svg ?? null} label={`${product.name}, sample`} marks={false} />
      <span className={styles.tileBody}>
        <h3 className={styles.tileTitle}>{product.name}</h3>
        <span className={styles.tileText}>{product.summary}</span>
        <ul className={styles.tags}>
          <li>{product.sizeSummary}</li>
          {product.optionLabels.slice(0, 2).map((l) => (
            <li key={l}>{l}</li>
          ))}
          {product.routes.csv && <li>One per row from a CSV</li>}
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

/** One piece of sample work, linked to the product priced at that size (D98). */
export function WorkCard({ item, headingLevel = 3 }: { item: ShowcaseItem; headingLevel?: 2 | 3 }) {
  const H = `h${headingLevel}` as 'h2' | 'h3';
  const q = new URLSearchParams(item.sizePresetCode ? { preset: item.sizePresetCode } : { size: `${item.widthMm}x${item.heightMm}` });
  return (
    <div className={styles.work}>
      <Art svg={item.svg} label={`${item.name}, sample`} widthMm={item.widthMm} heightMm={item.heightMm} />
      <H>{item.name}</H>
      <p>
        {item.product.name}, {item.widthMm} × {item.heightMm} mm
      </p>
      <Link href={`/products/${item.product.slug}?${q.toString()}`} className={styles.price}>
        Price one like this<span className="sr-only"> ({item.name})</span>
      </Link>
    </div>
  );
}
