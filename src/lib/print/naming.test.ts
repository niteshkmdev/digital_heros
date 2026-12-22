import { describe, expect, it } from 'vitest';
import { designRef, outputFileName, runBaseName } from './naming';

describe('output names', () => {
  const at = new Date('2026-03-07T10:00:00Z');
  it('follows OrderID_ProductType_Date_Output', () => {
    expect(runBaseName({ ref: 'PH-2041', productSlug: 'mtb-boards', at })).toBe('PH-2041_MtbBoards_20260307_Output');
    expect(runBaseName({ ref: designRef('0b8f6c8e-5a1d-4a54-9a1e-0d9d2f6a7c11'), productSlug: 'labels', at })).toBe('0b8f6c8e_Labels_20260307_Output');
  });
  it('numbers CSV rows from r0001 and keeps single files plain', () => {
    const base = 'x_Labels_20260307_Output';
    expect(outputFileName(base, 'pdf', null)).toBe('x_Labels_20260307_Output.pdf');
    expect(outputFileName(base, 'png', 0)).toBe('x_Labels_20260307_Output_r0001.png');
    expect(outputFileName(base, 'pdf', 4999)).toBe('x_Labels_20260307_Output_r5000.pdf');
  });
});
