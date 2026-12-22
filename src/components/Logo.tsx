import Link from 'next/link';
import styles from '@/styles/modules/components/logo.module.css';

/** Brand mark: three overlapping process-colour dots (cyan, magenta, yellow). */
export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className={styles.logo}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="11" cy="11" r="8" fill="var(--color-cyan)" />
        <circle cx="17" cy="11" r="8" fill="var(--color-magenta)" style={{ mixBlendMode: 'multiply' }} />
        <circle cx="14" cy="17" r="8" fill="var(--color-yellow)" style={{ mixBlendMode: 'multiply' }} />
      </svg>
      <span translate="no">PressHouse</span>
    </Link>
  );
}
