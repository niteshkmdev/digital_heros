import { describe, expect, it } from 'vitest';
import { safeCell } from './csv-safe';

describe('safeCell', () => {
  it('defuses formulas and leaves normal text', () => {
    expect(safeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
    expect(safeCell('@cmd')).toBe("'@cmd");
    expect(safeCell('Asha Rao')).toBe('Asha Rao');
  });
});
