import { useId, type ComponentProps } from 'react';
import { CircleAlert } from 'lucide-react';
import styles from '@/styles/modules/components/field.module.css';

type FieldProps = { label: string; hint?: string; error?: string } & ComponentProps<'input'>;

/** A labelled input with an optional hint and an inline error, wired for screen readers. */
export function Field({ label, hint, error, id, className, ...input }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const describedBy = [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <input id={inputId} className={`${styles.input} ${className ?? ''}`} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {hint && (
        <p id={`${inputId}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} className={styles.error}>
          <CircleAlert size={14} aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}
