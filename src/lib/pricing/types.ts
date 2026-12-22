/**
 * Shapes used by the price engine (D37). They are plain data, so the same definition that
 * the server loads from the database is sent to the browser, and both price with identical code.
 * Money is integer paise; discounts and multipliers are basis points (10000 = 100% or ×1.0);
 * lengths are millimetres.
 */
export type PriceMode = 'none' | 'unit' | 'area' | 'mult' | 'order';
export type OptionType = 'choice' | 'toggle' | 'text' | 'number' | 'file';

export type PricingValue = { code: string; label: string; priceMode: PriceMode; amount: number; isDefault: boolean; active: boolean };

export type PricingOption = {
  key: string;
  label: string;
  type: OptionType;
  help: string;
  required: boolean;
  minValue: number | null;
  maxValue: number | null;
  defaultValue: number | null;
  maxLength: number | null;
  /** effect when a toggle is on, or a text, number or file option is filled in */
  priceMode: PriceMode;
  amount: number;
  /** answers of a choice option */
  values: PricingValue[];
};

export type PricingPreset = { code: string; label: string; widthMm: number; heightMm: number; priceMode: PriceMode; amount: number; isDefault: boolean };

export type PricingSizing =
  | {
      mode: 'free';
      minWidthMm: number;
      minHeightMm: number;
      maxWidthMm: number;
      maxHeightMm: number;
      defaultWidthMm: number;
      defaultHeightMm: number;
      allowSwap: boolean;
    }
  | { mode: 'preset'; presets: PricingPreset[] }
  | { mode: 'fixed'; widthMm: number; heightMm: number };

export type PricingTier = { minQty: number; discountBp: number };

export type PricingProduct = {
  id: string;
  slug: string;
  name: string;
  version: number;
  sizing: PricingSizing;
  basePaise: number;
  areaRatePaise: number;
  setupPaise: number;
  minOrderPaise: number;
  qty: { min: number; max: number; step: number; default: number };
  tiers: PricingTier[];
  options: PricingOption[];
  tax: { label: string; rateBp: number };
};

/** What the customer chose. Anything left out falls back to the product's default. */
export type Selection = {
  size?: { widthMm: number; heightMm: number } | { preset: string };
  /** turns a free-sized product the other way round; the price does not change */
  swap?: boolean;
  qty: number;
  /** choice: value code; toggle: boolean; text: string; number: number; file: file id or true once attached */
  options?: Record<string, string | number | boolean | null>;
};

export type FieldErrors = Record<string, string[]>;

export type ChosenOption = {
  key: string;
  label: string;
  /** the answer shown to people: "Gloss vinyl", "Yes", the text typed */
  answer: string;
  /** value code for a choice, otherwise null */
  code: string | null;
  priceMode: PriceMode;
  amount: number;
};

/** One line of "How this price is made". `add` lines are amounts (negative for a discount); `result` lines are running totals. */
export type QuoteStep = { key: string; label: string; note: string; amountPaise: number; kind: 'add' | 'result' };

export type Quote = {
  ok: true;
  /** the selection with every default filled in; this is what an order saves */
  selection: {
    size: { widthMm: number; heightMm: number } | { preset: string } | null;
    swap: boolean;
    qty: number;
    options: Record<string, string | number | boolean | null>;
  };
  widthMm: number;
  heightMm: number;
  presetCode: string | null;
  presetLabel: string | null;
  qty: number;
  options: ChosenOption[];
  unitListPaise: number;
  discountBp: number;
  tier: PricingTier | null;
  /** the next tier up, for "add 50 more to save 12%" */
  nextTier: (PricingTier & { moreUnits: number }) | null;
  unitPaise: number;
  /** setup and per-order charges, once each */
  orderChargesPaise: number;
  minOrderApplied: boolean;
  subtotalPaise: number;
  taxLabel: string;
  taxRateBp: number;
  taxPaise: number;
  totalPaise: number;
  steps: QuoteStep[];
};

export type QuoteFailure = { ok: false; errors: FieldErrors };
export type QuoteResult = Quote | QuoteFailure;
