'use client';

import { useId } from 'react';
import { Select as S } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import styles from '@/styles/modules/components/select.module.css';

type Option = { value: string; label: string };
type SelectProps = {
  label: string;
  options: Option[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  placeholder?: string;
  hideLabel?: boolean;
  disabled?: boolean;
};

/** Custom dropdown (section 01, F8). Radix handles keyboard, focus and screen readers. */
export function Select({ label, options, hideLabel, placeholder, ...root }: SelectProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={hideLabel ? styles.srOnly : styles.label}>
        {label}
      </label>
      <S.Root {...root}>
        <S.Trigger id={id} className={styles.trigger}>
          <S.Value placeholder={placeholder} />
          <S.Icon className={styles.icon}>
            <ChevronDown size={16} aria-hidden />
          </S.Icon>
        </S.Trigger>
        <S.Portal>
          <S.Content className={styles.content} position="popper" sideOffset={4}>
            <S.Viewport>
              {options.map((o) => (
                <S.Item key={o.value} value={o.value} className={styles.item}>
                  <S.ItemIndicator className={styles.tick}>
                    <Check size={15} aria-hidden />
                  </S.ItemIndicator>
                  <S.ItemText>{o.label}</S.ItemText>
                </S.Item>
              ))}
            </S.Viewport>
          </S.Content>
        </S.Portal>
      </S.Root>
    </div>
  );
}
