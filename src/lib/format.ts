// Formatting shared by browser and server. Money is stored in paise (AGENTS.md).

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** 187030 → "₹1,870.30" */
export const formatMoney = (paise: number) => inr.format(paise / 100);

/** "100 × 70 mm" */
export const formatSize = (widthMm: number, heightMm: number) => `${widthMm} × ${heightMm} mm`;

/** Joins class names, skipping empty ones. For CSS Module classes plus Tailwind utilities. */
export const cx = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(' ');
