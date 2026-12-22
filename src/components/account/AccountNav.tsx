'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from '@/styles/modules/pages/account.module.css';

const TABS = [
  { href: '/account', label: 'Overview' },
  { href: '/account/orders', label: 'Orders' },
  { href: '/account/designs', label: 'Saved designs' },
  { href: '/account/invoices', label: 'Invoices' },
  { href: '/account/profile', label: 'Profile' },
];

/** The customer area's tabs (D77). The bar scrolls inside itself on narrow screens, never the page. */
export function AccountNav() {
  const path = usePathname();
  return (
    <nav className={styles.tabs} aria-label="Your account">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={styles.tab} aria-current={path === t.href ? 'page' : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
