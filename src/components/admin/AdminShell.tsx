'use client';

import { BarChart3, FileStack, LayoutDashboard, LayoutTemplate, LogOut, Menu, Package, Store, Settings, UserCircle, Users, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { can, type PermissionCheck } from '@/lib/access';
import { signOut } from '@/lib/auth-client';
import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/admin-shell.module.css';

type Item = { href: string; label: string; icon: ReactNode; need?: PermissionCheck };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Overview', items: [{ href: '/admin', label: 'Dashboard', icon: <LayoutDashboard size={18} aria-hidden /> }] },
  { title: 'Work', items: [{ href: '/admin/jobs', label: 'Jobs', icon: <FileStack size={18} aria-hidden />, need: { job: ['view'] } }] },
  {
    title: 'Catalogue',
    items: [
      { href: '/admin/products', label: 'Products', icon: <Package size={18} aria-hidden />, need: { product: ['view'] } },
      { href: '/admin/templates', label: 'Templates', icon: <LayoutTemplate size={18} aria-hidden />, need: { template: ['view'] } },
    ],
  },
  {
    title: 'People and insight',
    items: [
      { href: '/admin/users', label: 'Users', icon: <Users size={18} aria-hidden />, need: { user: ['list'] } },
      { href: '/admin/reports', label: 'Reports', icon: <BarChart3 size={18} aria-hidden />, need: { report: ['view'] } },
    ],
  },
  {
    title: 'System',
    items: [
      { href: '/admin/settings', label: 'Settings', icon: <Settings size={18} aria-hidden />, need: { setting: ['view'] } },
      { href: '/admin/profile', label: 'My profile', icon: <UserCircle size={18} aria-hidden /> },
    ],
  },
];

/**
 * The console frame (D81). From 1024 px the sidebar is always open at full width; below 1024 px it is a drawer from the left. Items a role cannot open are left out; the server still checks.
 */
export function AdminShell({ user, children }: { user: { name: string; role: string }; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // the drawer closes on Escape and when a link is chosen
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  const active = (href: string) => (href === '/admin' ? path === '/admin' : path === href || path.startsWith(`${href}/`));
  const leave = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className={styles.frame}>
      <header className={styles.top}>
        <button type="button" className={styles.menuButton} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu size={22} aria-hidden />
        </button>
        <Logo href="/admin" />
        <span className={styles.topUser}>{user.name}</span>
      </header>

      {open && <div className={styles.scrim} onClick={() => setOpen(false)} aria-hidden />}
      <aside className={cx(styles.side, open && styles.sideOpen)} aria-label="Console">
        <div className={styles.sideHead}>
          <Logo href="/admin" />
          <button type="button" className={styles.closeButton} aria-label="Close menu" onClick={() => setOpen(false)}>
            <X size={20} aria-hidden />
          </button>
        </div>
        <nav className={styles.nav}>
          {GROUPS.map((g) => {
            const items = g.items.filter((i) => !i.need || can(user.role, i.need));
            if (items.length === 0) return null;
            return (
              <div key={g.title} className={styles.group}>
                <p className={styles.groupTitle}>{g.title}</p>
                {items.map((i) => (
                  <Link
                    key={i.href}
                    href={i.href}
                    className={styles.link}
                    onClick={() => setOpen(false)}
                    aria-current={active(i.href) ? 'page' : undefined}
                    title={i.label}
                  >
                    {i.icon}
                    <span className={styles.label}>{i.label}</span>
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className={styles.foot}>
          <Link href="/" className={styles.link} onClick={() => setOpen(false)} title="Back to the shop">
            <Store size={18} aria-hidden />
            <span className={styles.label}>Back to the shop</span>
          </Link>
          <button type="button" className={styles.link} onClick={leave} title="Sign out">
            <LogOut size={18} aria-hidden />
            <span className={styles.label}>Sign out</span>
          </button>
        </div>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
