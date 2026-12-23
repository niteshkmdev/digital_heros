import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/site-art.module.css';

/**
 * A tile of sample work (D98). `photo` fills the tile with a product picture (a drawing on a jar, bib, plate);
 * without it the flat design sits on a cutting mat with its size marks. `svg` is made by our own code.
 */
export function Art({
  svg,
  label,
  widthMm,
  heightMm,
  photo = false,
}: {
  svg: string | null;
  label: string;
  widthMm?: number;
  heightMm?: number;
  photo?: boolean;
}) {
  return (
    <div className={cx(styles.mat, photo && styles.photo)} role="img" aria-label={label}>
      {svg ? <div className={styles.drawing} dangerouslySetInnerHTML={{ __html: svg }} /> : <span className={styles.none}>No sample yet</span>}
      {!photo && widthMm && heightMm && (
        <>
          <span className={styles.markW}>{widthMm} mm</span>
          <span className={styles.markH}>{heightMm} mm</span>
        </>
      )}
    </div>
  );
}
