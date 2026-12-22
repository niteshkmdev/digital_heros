import { describe, expect, it } from 'vitest';
import { moveKind, needsApproval, pickSampleRows } from './jobs';

describe('stage moves', () => {
  it('lets staff do the two ordinary moves and forces the rest', () => {
    expect(moveKind('order', 'artwork')).toBe('normal');
    expect(moveKind('production', 'completed')).toBe('normal');
    expect(moveKind('proof', 'production')).toBe('force'); // approval does this, not a button
    expect(moveKind('order', 'production')).toBe('force');
    expect(moveKind('proof', 'artwork')).toBe('force');
    expect(moveKind('completed', 'production')).toBe('force');
  });
  it('never moves a cart, or to the same stage', () => {
    expect(moveKind('quote', 'order')).toBe('invalid');
    expect(moveKind('order', 'quote')).toBe('invalid');
    expect(moveKind('proof', 'proof')).toBe('invalid');
  });
  it('asks for an approved proof before production and completion', () => {
    expect(needsApproval('production')).toBe(true);
    expect(needsApproval('completed')).toBe(true);
    expect(needsApproval('proof')).toBe(false);
  });
});

describe('sample rows for a proof sheet', () => {
  it('takes every row of a short list', () => {
    expect(pickSampleRows(1, [])).toEqual([0]);
    expect(pickSampleRows(2, [])).toEqual([0, 1]);
    expect(pickSampleRows(4, [])).toEqual([0, 1, 2, 3]);
  });
  it('takes the first, the last and evenly spaced rows of a long list, six at most', () => {
    const rows = pickSampleRows(1000, []);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toBe(0);
    expect(rows.at(-1)).toBe(999);
    expect(rows).toEqual([...rows].sort((a, b) => a - b));
    expect(new Set(rows).size).toBe(6);
  });
  it('shows rows that need attention, at most two of them', () => {
    const rows = pickSampleRows(500, [250, 300, 400]);
    expect(rows).toHaveLength(6);
    expect(rows).toContain(250);
    expect(rows).toContain(300);
    expect(rows).not.toContain(400);
  });
  it('handles an empty list', () => expect(pickSampleRows(0, [])).toEqual([]));
});
