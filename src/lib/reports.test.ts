import { describe, expect, it } from 'vitest';
import { daysBetween, monthsBetween, presetRange, todayIn, xeroCsv } from './reports';

describe('presetRange', () => {
  it('covers this month, this year and the last six months', () => {
    expect(presetRange('month', '2026-12-22')).toEqual({ from: '2026-12-01', to: '2026-12-22' });
    expect(presetRange('year', '2026-12-22')).toEqual({ from: '2026-01-01', to: '2026-12-22' });
    expect(presetRange('six-months', '2026-12-22')).toEqual({ from: '2026-07-01', to: '2026-12-22' });
  });
  it('crosses a year end', () => {
    expect(presetRange('six-months', '2027-02-10')).toEqual({ from: '2026-09-01', to: '2027-02-10' });
  });
});

describe('monthsBetween', () => {
  it('lists every month the range touches', () => {
    expect(monthsBetween({ from: '2026-11-15', to: '2027-02-03' })).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthsBetween({ from: '2026-12-01', to: '2026-12-31' })).toEqual(['2026-12']);
  });
});

describe('daysBetween and todayIn', () => {
  it('counts both ends', () => {
    expect(daysBetween({ from: '2026-12-01', to: '2026-12-01' })).toBe(1);
    expect(daysBetween({ from: '2026-12-01', to: '2026-12-31' })).toBe(31);
  });
  it('reads the date in India, not the server zone', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan 01:30 in India
    expect(todayIn(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });
});

describe('xeroCsv', () => {
  const line = {
    contact: 'Asha "Ace" Rao',
    email: 'asha@example.com',
    invoiceNumber: 'INV-0301',
    date: '2026-12-21',
    description: 'PH-2041 Labels, 250 units',
    subtotalPaise: 158505,
    taxLabel: 'GST',
    taxRateBp: 1800,
  };
  it('has Xero columns and one row per line, rupees from paise', () => {
    const csv = xeroCsv([line]).split('\r\n');
    expect(csv[0]).toBe('*ContactName,EmailAddress,*InvoiceNumber,*InvoiceDate,*DueDate,Description,*Quantity,*UnitAmount,*AccountCode,*TaxType,Currency');
    expect(csv[1]).toBe('"Asha ""Ace"" Rao",asha@example.com,INV-0301,2026-12-21,2026-12-21,"PH-2041 Labels, 250 units",1,1585.05,200,GST 18%,INR');
    expect(csv[2]).toBe('');
  });
  it('writes single-digit paise with a leading zero', () => {
    expect(xeroCsv([{ ...line, subtotalPaise: 10005 }])).toContain(',1,100.05,');
  });
  it('is just the header when there is nothing to export', () => {
    expect(xeroCsv([]).trim().split('\r\n')).toHaveLength(1);
  });
});
