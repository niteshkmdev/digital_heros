'use client';

import { LayoutTemplate } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { PublicTemplate } from '@/server/services/templates';
import { cx } from '@/lib/format';
import styles from '@/styles/modules/components/designer.module.css';

type Props = {
  templates: PublicTemplate[];
  activeId: string | null;
  onPick: (t: PublicTemplate | null) => void;
  /** small picture of a template, drawn from its scene */
  thumb: (t: PublicTemplate) => React.ReactNode;
};

/** Starting points. Picking one replaces the design; Undo brings the old one back. */
export function TemplatePanel({ templates, activeId, onPick, thumb }: Props) {
  return (
    <div className={styles.stack}>
      <p className={styles.hint}>Picking a template replaces your design. You can undo it.</p>
      <ul className={styles.templates}>
        <li>
          <button type="button" className={cx(styles.tpl, activeId === null && styles.tplOn)} aria-pressed={activeId === null} onClick={() => onPick(null)}>
            <span className={styles.tplArt}>
              <LayoutTemplate size={28} aria-hidden />
            </span>
            <span>Blank</span>
          </button>
        </li>
        {templates.map((t) => (
          <li key={t.id}>
            <button type="button" className={cx(styles.tpl, activeId === t.id && styles.tplOn)} aria-pressed={activeId === t.id} onClick={() => onPick(t)}>
              <span className={styles.tplArt}>{thumb(t)}</span>
              <span>{t.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {templates.length === 0 && <Button kind="quiet" size="sm" disabled>No templates for this product yet</Button>}
    </div>
  );
}
