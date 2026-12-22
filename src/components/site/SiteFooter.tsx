import Link from 'next/link';
import { Logo } from '@/components/Logo';
import styles from '@/styles/modules/components/site-shell.module.css';
import type { NavProduct } from './SiteHeader';

/** The site footer (D97). Server-rendered; the product list comes from the cached catalogue. */
export function SiteFooter({ products }: { products: NavProduct[] }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerGrid}>
        <div className={styles.footerBrand}>
          <Logo />
          <p>Labels, race numbers, MTB boards, stamps, trophies and laser-cut work, made under one roof.</p>
        </div>
        <nav aria-label="Products">
          <h2 className={styles.footerHead}>Products</h2>
          <ul>
            {products.map((p) => (
              <li key={p.slug}>
                <Link href={`/products/${p.slug}`}>{p.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Ordering">
          <h2 className={styles.footerHead}>Ordering</h2>
          <ul>
            <li>
              <Link href="/calculator">Price calculator</Link>
            </li>
            <li>
              <Link href="/upload">Upload artwork</Link>
            </li>
            <li>
              <Link href="/how-it-works">How it works</Link>
            </li>
            <li>
              <Link href="/gallery">Gallery</Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Account">
          <h2 className={styles.footerHead}>Account</h2>
          <ul>
            <li>
              <Link href="/login">Sign in</Link>
            </li>
            <li>
              <Link href="/register">Create account</Link>
            </li>
            <li>
              <Link href="/account/orders">Your orders</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className={styles.footerBase}>
        <p>Prices include GST where shown. Delivery is free.</p>
        <p>PressHouse, made under one roof</p>
      </div>
      <div className={styles.stripe} aria-hidden />
    </footer>
  );
}
