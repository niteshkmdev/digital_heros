import { z } from 'zod';

/**
 * Checkout rules shared by the form (instant messages) and the server (the real check, D66).
 * India-only delivery: a 10 digit mobile number and a 6 digit PIN code.
 */
const text = (label: string, min: number, max: number) => z.string().trim().min(min, `Enter the ${label}.`).max(max, `The ${label} is too long.`);

/** +91 and spaces or dashes are allowed when typing; what is stored is the 10 digits. */
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit mobile number.'));

export const DeliverySchema = z.object({
  name: text('name', 2, 80),
  phone,
  address: text('address', 5, 200),
  city: text('city', 2, 60),
  state: text('state', 2, 60),
  pin: z
    .string()
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Enter a 6 digit PIN code.'),
});
export type Delivery = z.infer<typeof DeliverySchema>;

/** Format check only (15 characters); whether the number is real is the buyer's responsibility. */
export const GstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15 character GSTIN or leave it empty.');

export const CheckoutSchema = z.object({
  delivery: DeliverySchema,
  gstin: z
    .union([GstinSchema, z.literal('')])
    .optional()
    .transform((v) => v || null),
  /** the total the customer saw; if prices moved the server answers price_changed (D60) */
  expectedTotalPaise: z.number().int().min(0),
  /** remember these details for next time; only used when nothing is saved yet (D76) */
  saveAsDefault: z.boolean().optional(),
});
export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export const VerifySchema = z.object({
  razorpayOrderId: z.string().min(5).max(80),
  razorpayPaymentId: z.string().min(5).max(80),
  signature: z.string().min(10).max(200),
});

/** D61: a single item keeps the order number; several get -1, -2, ... */
export function finalJobNumbers(orderNumber: string, count: number): string[] {
  return count === 1 ? [orderNumber] : Array.from({ length: count }, (_, i) => `${orderNumber}-${i + 1}`);
}

/** Numbers used while the order is still a cart; replaced on payment. */
export const provisionalJobNumber = (orderNumber: string, position: number) => `${orderNumber}-q${position}`;

/** Plain text money for the invoice PDF: its built-in font has no rupee sign (D65). */
export function plainMoney(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{2})*\d{3}(?!\d))/g, ',');
  return `${sign}INR ${rupees}.${String(abs % 100).padStart(2, '0')}`;
}
