import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/skeleton.module.css';

export type SkeletonShape = 'list' | 'table' | 'grid' | 'form' | 'detail' | 'stats';

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const bone = (className: string) => <span className={cx(styles.bone, className)} />;

function Shape({ shape }: { shape: SkeletonShape }) {
  if (shape === 'grid')
    return (
      <div className={styles.grid}>
        {times(8).map((i) => (
          <div key={i} className={styles.card}>
            {bone(styles.picture)}
            {bone(styles.lineWide)}
            {bone(styles.lineShort)}
          </div>
        ))}
      </div>
    );
  if (shape === 'form')
    return (
      <div className={styles.card}>
        {bone(styles.heading)}
        {times(4).map((i) => (
          <div key={i} className={styles.field}>
            {bone(styles.lineShort)}
            {bone(styles.input)}
          </div>
        ))}
        {bone(styles.button)}
      </div>
    );
  if (shape === 'detail')
    return (
      <>
        {bone(styles.title)}
        <div className={styles.detail}>
          {bone(styles.stage)}
          <div className={styles.card}>
            {bone(styles.heading)}
            {times(5).map((i) => (
              <span key={i} className={cx(styles.bone, i % 2 ? styles.lineShort : styles.lineWide)} />
            ))}
            {bone(styles.button)}
          </div>
        </div>
      </>
    );
  if (shape === 'stats')
    return (
      <>
        <div className={styles.stats}>
          {times(4).map((i) => (
            <div key={i} className={styles.card}>
              {bone(styles.lineShort)}
              {bone(styles.heading)}
            </div>
          ))}
        </div>
        <Shape shape="list" />
      </>
    );
  // list and table: rows, the table with more columns
  return (
    <div className={styles.rows}>
      {times(shape === 'table' ? 7 : 4).map((i) => (
        <div key={i} className={cx(styles.row, shape === 'table' && styles.tableRow)}>
          <span className={styles.stackCell}>
            {bone(styles.lineWide)}
            {bone(styles.lineShort)}
          </span>
          {shape === 'table' && bone(styles.cell)}
          {shape === 'table' && bone(styles.cell)}
          {bone(styles.cell)}
        </div>
      ))}
    </div>
  );
}

/**
 * Placeholder shaped like the content that is coming, so the page does not jump when it arrives.
 * Screen readers get one "Loading" status; the blocks themselves say nothing.
 */
export function Skeleton({ shape = 'list', label = 'Loading' }: { shape?: SkeletonShape; label?: string }) {
  return (
    <div className={styles.skeleton} role="status">
      <span className="sr-only">{label}</span>
      <div className={styles.inner} aria-hidden>
        <Shape shape={shape} />
      </div>
    </div>
  );
}

/** A whole page: a title bar and then the shape. Used where not even the heading is known yet. */
export function PageSkeleton({ shape, label }: { shape: SkeletonShape; label?: string }) {
  return (
    <div className={styles.page}>
      <span className={cx(styles.bone, styles.title)} aria-hidden />
      <Skeleton shape={shape} label={label} />
    </div>
  );
}

/** The console before the session is known: sidebar and page, in the places the real ones take. */
export function ConsoleSkeleton() {
  return (
    <div className={styles.console}>
      <div className={styles.side} aria-hidden>
        {times(8).map((i) => (
          <span key={i} className={cx(styles.bone, styles.navItem)} />
        ))}
      </div>
      <PageSkeleton shape="table" label="Checking your access" />
    </div>
  );
}
