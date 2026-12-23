import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/button.module.css';

type Look = { kind?: 'primary' | 'secondary' | 'quiet' | 'danger'; size?: 'md' | 'sm'; block?: boolean; icon?: ReactNode };

const classes = ({ kind = 'primary', size = 'md', block }: Look, extra?: string) =>
  cx(styles.button, styles[kind], size === 'sm' && styles.small, block && styles.block, extra);

/** An action. Magenta (primary) is for the one main action on a screen. */
export function Button({
  kind,
  size,
  block,
  icon,
  busy,
  className,
  children,
  type = 'button',
  disabled,
  ...rest
}: Look & { busy?: boolean } & ComponentProps<'button'>) {
  return (
    // busy: spinner in place of the icon, and no second press while the first is still running
    <button type={type} className={classes({ kind, size, block }, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className={styles.spinner} aria-hidden /> : icon}
      <span>{children}</span>
    </button>
  );
}

/** Navigation that looks like a button. Uses a real link so open-in-new-tab works. */
export function ButtonLink({ kind, size, block, icon, className, children, ...rest }: Look & ComponentProps<typeof Link>) {
  return (
    <Link className={classes({ kind, size, block }, className)} {...rest}>
      {icon}
      <span>{children}</span>
    </Link>
  );
}
