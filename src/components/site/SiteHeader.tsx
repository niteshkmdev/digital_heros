'use client';

import { CART_CHANGED } from '@/lib/api-client';
import { ChevronDown, FileText, LogIn, Menu, ShoppingBag, Truck, Upload, X, ReceiptIndianRupee } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import { DropdownMenu, Dialog as D } from 'radix-ui';
import { Logo } from '@/components/Logo';
import { signOut, useSession } from '@/lib/auth-client';
import { can } from '@/lib/access';
import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/site-shell.module.css';

export type NavProduct = { group: string; slug: string; name: string; fromLabel: string | null };

/** Products under their division names, in catalogue order. */
const grouped = (products: NavProduct[]) =>
  [...new Set(products.map((p) => p.group))].map((group) => ({ group, items: products.filter((p) => p.group === group) }));

const LINKS = [
  { href: '/calculator', label: 'Price calculator' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/how-it-works', label: 'How it works' },
];

/** The site header (D97): announcement bar, brand, Products menu, links, session and cart. A drawer below 1024px. */
export function SiteHeader({ products }: { products: NavProduct[] }) {
  const path = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);

  // the cart count: read on every page, after every cart change, and on coming back to the tab
  const signedIn = Boolean(session);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    const read = () =>
      fetch('/api/v1/cart')
        .then((r) => (r.ok ? r.json() : null))
        .then((b: { data?: { items?: unknown[] } } | null) => {
          if (live && b?.data) setCount(b.data.items?.length ?? 0);
        })
        .catch(() => undefined);
    void read();
    window.addEventListener(CART_CHANGED, read);
    window.addEventListener('focus', read);
    return () => {
      live = false;
      window.removeEventListener(CART_CHANGED, read);
      window.removeEventListener('focus', read);
    };
  }, [signedIn, path]);

  const user = session?.user as { name?: string; role?: string } | undefined;
  const isStaff = Boolean(user?.role && can(user.role, { dashboard: ['view'] }));
  const here = (href: string) => path === href || path.startsWith(`${href}/`);

  const signOutNow = async () => {
    await signOut();
    setCount(0);
    router.push('/');
    router.refresh();
  };

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <ul className={styles.barList}>
          <li>
            <Truck size={14} aria-hidden /> Free delivery across India
          </li>
          <li>
            <FileText size={14} aria-hidden /> You approve a proof before anything prints
          </li>
          <li className={styles.barOptional}>
            <ReceiptIndianRupee size={14} aria-hidden /> GST invoice with every order
          </li>
        </ul>
      </div>
      <div className={styles.row}>
        <button type="button" className={styles.menuButton} aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu size={22} aria-hidden />
        </button>
        <Logo />
        <nav className={styles.nav} aria-label="Main">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={cx(styles.navLink, here('/products') && styles.current)}>
              Products <ChevronDown size={15} aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.menu} sideOffset={6} align="start">
                {grouped(products).map((g) => (
                  <DropdownMenu.Group key={g.group}>
                    <DropdownMenu.Label className={styles.menuLabel}>{g.group}</DropdownMenu.Label>
                    {g.items.map((p) => (
                      <DropdownMenu.Item key={p.slug} asChild className={styles.menuItem}>
                        <Link href={`/products/${p.slug}`}>
                          <span>{p.name}</span>
                          {p.fromLabel && <small>From {p.fromLabel}</small>}
                        </Link>
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Group>
                ))}
                <DropdownMenu.Separator className={styles.menuRule} />
                <DropdownMenu.Item asChild className={styles.menuItem}>
                  <Link href="/products">All products</Link>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={cx(styles.navLink, here(l.href) && styles.current)} aria-current={here(l.href) ? 'page' : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className={styles.actions}>
          <Link href="/upload" className={cx(styles.action, styles.hideSmall)}>
            <Upload size={17} aria-hidden /> Upload artwork
          </Link>
          {signedIn ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className={styles.action}>
                <span className={styles.avatar} aria-hidden>
                  {(user?.name ?? '?').trim().slice(0, 1).toUpperCase()}
                </span>
                <span className={styles.hideSmall}>{user?.name?.split(' ')[0] ?? 'Account'}</span>
                <ChevronDown size={15} aria-hidden className={styles.hideSmall} />
                <span className={styles.srOnly}>Account menu</span>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className={styles.menu} sideOffset={6} align="end">
                  <DropdownMenu.Item asChild className={styles.menuItem}>
                    <Link href="/account">Your account</Link>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item asChild className={styles.menuItem}>
                    <Link href="/account/orders">Your orders</Link>
                  </DropdownMenu.Item>
                  {isStaff && (
                    <DropdownMenu.Item asChild className={styles.menuItem}>
                      <Link href="/admin">Admin console</Link>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Separator className={styles.menuRule} />
                  <DropdownMenu.Item className={styles.menuItem} onSelect={signOutNow}>
                    Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(path)}`} className={styles.action}>
              <LogIn size={17} aria-hidden /> <span className={styles.signInText}>Sign in</span>
            </Link>
          )}
          <Link href="/cart" className={styles.action} aria-label={count ? `Cart, ${count} ${count === 1 ? 'item' : 'items'}` : 'Cart'}>
            <ShoppingBag size={19} aria-hidden />
            {count > 0 && <span className={styles.count}>{count}</span>}
          </Link>
        </div>
      </div>

      <D.Root open={open} onOpenChange={setOpen}>
        <D.Portal>
          <D.Overlay className={styles.overlay} />
          <D.Content className={styles.drawer} aria-describedby={undefined}>
            <div className={styles.drawerHead}>
              <D.Title className={styles.drawerTitle}>Menu</D.Title>
              <D.Close className={styles.closeButton} aria-label="Close menu">
                <X size={20} aria-hidden />
              </D.Close>
            </div>
            <nav aria-label="Menu" className={styles.drawerNav} onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
              {grouped(products).map((g) => (
                <Fragment key={g.group}>
                  <p className={styles.drawerGroup}>{g.group}</p>
                  {g.items.map((p) => (
                    <Link key={p.slug} href={`/products/${p.slug}`}>
                      {p.name}
                    </Link>
                  ))}
                </Fragment>
              ))}
              <Link href="/products">All products</Link>
              <p className={styles.drawerGroup}>Shop</p>
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
              <Link href="/upload">Upload artwork</Link>
              <p className={styles.drawerGroup}>Account</p>
              {signedIn ? (
                <>
                  <Link href="/account">Your account</Link>
                  <Link href="/account/orders">Your orders</Link>
                  {isStaff && <Link href="/admin">Admin console</Link>}
                </>
              ) : (
                <>
                  <Link href="/login">Sign in</Link>
                  <Link href="/register">Create account</Link>
                </>
              )}
              <Link href="/cart">Cart</Link>
            </nav>
          </D.Content>
        </D.Portal>
      </D.Root>
    </header>
  );
}
