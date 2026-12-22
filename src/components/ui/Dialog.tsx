'use client';

import type { ReactNode } from 'react';
import { Dialog as D } from 'radix-ui';
import { X } from 'lucide-react';
import styles from '@/styles/modules/components/dialog.module.css';

type DialogProps = {
  title: string;
  description?: string;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** buttons at the bottom; wrap the cancel button in <DialogClose asChild> */
  actions?: ReactNode;
  children?: ReactNode;
};

/** Modal dialog. Radix traps focus, closes on Escape and returns focus to the trigger. */
export function Dialog({ title, description, trigger, actions, children, ...root }: DialogProps) {
  return (
    <D.Root {...root}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className={styles.overlay} />
        <D.Content className={styles.content}>
          <div className={styles.head}>
            <D.Title className={styles.title}>{title}</D.Title>
            <D.Close className={styles.close} aria-label="Close">
              <X size={18} aria-hidden />
            </D.Close>
          </div>
          <div className={styles.body}>
            {description ? <D.Description>{description}</D.Description> : <D.Description className={styles.srOnly}>{title}</D.Description>}
            {children}
          </div>
          {actions && <div className={styles.foot}>{actions}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export const DialogClose = D.Close;
