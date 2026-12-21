import { describe, expect, it } from 'vitest';
import { cx, formatMoney, formatSize } from './format';

describe('format', () => {
  it('formats paise as Indian rupees', () => {
    expect(formatMoney(187030)).toBe('₹1,870.30');
    expect(formatMoney(12345678)).toBe('₹1,23,456.78');
  });
  it('formats sizes in millimetres', () => {
    expect(formatSize(100, 70)).toBe('100 × 70 mm');
  });
  it('joins class names', () => {
    expect(cx('a', false, undefined, 'b')).toBe('a b');
  });
});
