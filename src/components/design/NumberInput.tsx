'use client';

import { useId, useState } from 'react';
import styles from '@/styles/modules/components/designer.module.css';

type Props = {
  label: string;
  value: number;
  onBegin: () => void;
  onLive: (value: number) => void;
  onEnd: () => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  unit?: string;
};

/**
 * A number box for the side panels. Typing is one undo step: focus starts it, each keystroke
 * updates the design, leaving the box ends it. The text is kept as typed until it is a number.
 */
export function NumberInput({ label, value, onBegin, onLive, onEnd, min, max, step = 0.1, disabled, unit }: Props) {
  const id = useId();
  const shown = String(Math.round(value * 100) / 100);
  const [text, setText] = useState(shown);
  const [focused, setFocused] = useState(false);
  return (
    <div className={styles.num}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={focused ? text : shown}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onFocus={() => {
          setFocused(true);
          setText(shown);
          onBegin();
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onLive(n);
        }}
        onBlur={() => {
          setFocused(false);
          onEnd();
        }}
      />
      {unit && <span aria-hidden>{unit}</span>}
    </div>
  );
}
