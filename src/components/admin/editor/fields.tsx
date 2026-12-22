'use client';

import { useId, useState } from 'react';
import { Select } from '@/components/ui/Select';
import styles from '@/styles/modules/pages/admin.module.css';

/** Shared inputs for the product and template editors. Numbers are typed as text and read when they parse. */
type Common = { label: string; hint?: string; error?: string; disabled?: boolean };

function Shell({ label, hint, error, id, children }: Common & { id: string; children: React.ReactNode }) {
  return (
    <div className={styles.ef}>
      <label htmlFor={id} className={styles.efLabel}>
        {label}
      </label>
      {children}
      {hint && <p className={styles.efHint}>{hint}</p>}
      {error && <p className={styles.efError}>{error}</p>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  maxLength,
  placeholder,
}: Common & { value: string; onChange: (v: string) => void; maxLength?: number; placeholder?: string }) {
  const id = useId();
  return (
    <Shell label={label} hint={hint} error={error} id={id}>
      <input
        id={id}
        className={styles.efInput}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
      />
    </Shell>
  );
}

export function AreaField({ label, value, onChange, hint, error, maxLength }: Common & { value: string; onChange: (v: string) => void; maxLength?: number }) {
  const id = useId();
  return (
    <Shell label={label} hint={hint} error={error} id={id}>
      <textarea id={id} className={styles.efInput} rows={3} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </Shell>
  );
}

/** A number (whole or decimal). While typing, what is on screen is kept even if it is not a number yet. */
export function NumField({
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  min,
  max,
  step = 1,
}: Common & { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Shell label={label} hint={hint} error={error} id={id}>
      <input
        id={id}
        className={styles.efInput}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={draft ?? String(value)}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setDraft(null)}
      />
    </Shell>
  );
}

/** Money is kept in paise and typed in rupees. */
export function MoneyField({
  label,
  value,
  onChange,
  hint,
  error,
  allowNegative,
}: Common & { value: number; onChange: (paise: number) => void; allowNegative?: boolean }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Shell label={label} hint={hint} error={error} id={id}>
      <div className={styles.efMoney}>
        <span aria-hidden>₹</span>
        <input
          id={id}
          className={styles.efInput}
          inputMode="decimal"
          value={draft ?? (value / 100).toFixed(2)}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(n) && (allowNegative || n >= 0)) onChange(Math.round(n * 100));
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
    </Shell>
  );
}

export function CheckField({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className={styles.efCheck}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className={styles.efHint}> {hint}</span>}
      </span>
    </label>
  );
}

export { Select };

/* ---------- price effects (D88): a mode and an amount whose meaning follows the mode ---------- */

export type PriceMode = 'none' | 'unit' | 'area' | 'mult' | 'order';
export const MODE_LABELS: Record<PriceMode, string> = {
  none: 'No price effect',
  unit: 'Adds per unit',
  area: 'Adds per square metre',
  mult: 'Multiplies the size price',
  order: 'Adds once per order',
};

/** Amount means rupees for the add modes and a multiplier (1.20 for ×1.2, stored as 12000) for "multiplies". */
export function PriceEffect({
  label,
  mode,
  amount,
  onChange,
  allow = ['none', 'unit', 'area', 'mult', 'order'],
}: {
  label: string;
  mode: PriceMode;
  amount: number;
  onChange: (mode: PriceMode, amount: number) => void;
  allow?: PriceMode[];
}) {
  return (
    <div className={styles.effect}>
      <Select
        label={`${label}: effect on price`}
        value={mode}
        onValueChange={(m) => onChange(m as PriceMode, m === 'mult' ? 10000 : m === 'none' ? 0 : amount === 10000 && mode === 'mult' ? 0 : amount)}
        options={allow.map((m) => ({ value: m, label: MODE_LABELS[m] }))}
      />
      {mode === 'mult' ? (
        <NumField
          label="Multiplier"
          value={amount / 10000}
          step={0.01}
          min={0.01}
          onChange={(v) => onChange(mode, Math.round(v * 10000))}
          hint="1.20 makes the size price 20% higher."
        />
      ) : mode !== 'none' ? (
        <MoneyField
          label={mode === 'area' ? 'Amount per m²' : mode === 'order' ? 'Amount per order' : 'Amount per unit'}
          value={amount}
          allowNegative={mode === 'unit'}
          onChange={(p) => onChange(mode, p)}
          hint={mode === 'unit' ? 'A negative amount is a saving.' : undefined}
        />
      ) : null}
    </div>
  );
}
