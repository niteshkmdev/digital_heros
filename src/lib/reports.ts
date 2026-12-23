/**
 * Report rules shared by the server and the screen (D87): which dates a range covers, the month list for the chart,
 * and the Xero-ready CSV. Dates are Indian calendar days (Asia/Kolkata), written as YYYY-MM-DD.
 */
import { safeCell } from './csv-safe';

export type Range = { from: string; to: string };
export const PRESETS = ['month', 'six-months', 'year'] as const;
export type Preset = (typeof PRESETS)[number];
export const PRESET_LABELS: Record<Preset, string> = { month: 'This month', 'six-months': 'Last 6 months', year: 'This year' };

/** Today in India as YYYY-MM-DD, whatever the server's own time zone. */
export const todayIn = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);

const pad = (n: number) => String(n).padStart(2, '0');

export function presetRange(preset: Preset, today = todayIn()): Range {
  const [y, m] = today.split('-').map(Number);
  if (preset === 'month') return { from: `${y}-${pad(m)}-01`, to: today };
  if (preset === 'year') return { from: `${y}-01-01`, to: today };
  // the current month and the five before it
  const idx = y * 12 + (m - 1) - 5;
  return { from: `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}-01`, to: today };
}

/** "2026-07" … "2026-12": every month the range touches, for the chart's axis. */
export function monthsBetween({ from, to }: Range): string[] {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  const out: string[] = [];
  for (let i = fy * 12 + fm - 1; i <= ty * 12 + tm - 1; i++) out.push(`${Math.floor(i / 12)}-${pad((i % 12) + 1)}`);
  return out;
}

export const MAX_RANGE_DAYS = 800;
export const daysBetween = ({ from, to }: Range) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/* ---------- Xero ---------- */

export type XeroLine = {
  contact: string;
  email: string;
  invoiceNumber: string;
  date: string; // YYYY-MM-DD
  description: string;
  subtotalPaise: number;
  taxLabel: string;
  taxRateBp: number;
};

const q = (v: string | number) => {
  const s = typeof v === 'string' ? safeCell(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const rupees = (paise: number) => `${Math.trunc(paise / 100)}.${pad(paise % 100)}`;

export const XERO_HEADER = [
  '*ContactName',
  'EmailAddress',
  '*InvoiceNumber',
  '*InvoiceDate',
  '*DueDate',
  'Description',
  '*Quantity',
  '*UnitAmount',
  '*AccountCode',
  '*TaxType',
  'Currency',
];

/**
 * One row per job, Quantity 1 and the line's pre-tax amount, so rounding never splits a rupee. Paid up front, so the due
 * date is the invoice date. 200 is Xero's default sales account; the tax type names the rate for the accountant to map.
 */
export function xeroCsv(lines: XeroLine[]): string {
  const rows = lines.map((l) =>
    [l.contact, l.email, l.invoiceNumber, l.date, l.date, l.description, 1, rupees(l.subtotalPaise), 200, `${l.taxLabel} ${l.taxRateBp / 100}%`, 'INR']
      .map(q)
      .join(','),
  );
  return [XERO_HEADER.join(','), ...rows].join('\r\n') + '\r\n';
}
