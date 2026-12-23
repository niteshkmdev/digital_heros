// Types and builders shared by the seed catalogue files.

export type PriceMode = 'none' | 'unit' | 'area' | 'mult' | 'order';
export type SeedValue = { code: string; label: string; priceMode?: PriceMode; amount?: number; isDefault?: boolean };
export type SeedOption = {
  key: string;
  label: string;
  type: 'choice' | 'toggle' | 'text' | 'number' | 'file';
  help?: string;
  required?: boolean;
  priceMode?: PriceMode;
  amount?: number;
  minValue?: number;
  maxValue?: number;
  defaultValue?: number;
  maxLength?: number;
  values?: SeedValue[];
};
export type SeedPreset = { code: string; label: string; widthMm: number; heightMm: number; priceMode?: PriceMode; amount?: number; isDefault?: boolean };
export type SeedPlaceholder = {
  key: string;
  label: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  font: string;
  weight: number;
  sizePt: number;
  minPt: number;
  maxPt: number;
  colour: string;
  csvColumn?: string;
};
export type SeedTemplate = {
  slug: string;
  name: string;
  widthMm: number;
  heightMm: number;
  shape: 'rect' | 'round' | 'oval';
  cornerMm?: number;
  placeholders: SeedPlaceholder[];
};
export type SeedProduct = {
  slug: string;
  division: string;
  name: string;
  summary: string;
  status: 'draft' | 'live';
  artKey: string;
  sizing:
    | { mode: 'free'; min: [number, number]; max: [number, number]; def: [number, number]; allowSwap: boolean }
    | { mode: 'preset'; presets: SeedPreset[] }
    | { mode: 'fixed'; width: number; height: number };
  print: { bleedMm: number; safeMm: number; dpi: number; designer: boolean; upload: boolean; csv: boolean };
  price: { basePaise: number; areaRatePaise: number; setupPaise: number; minOrderPaise: number };
  qty: { min: number; max: number; step: number; def: number };
  tiers: [minQty: number, discountBp: number][];
  options: SeedOption[];
  templates: SeedTemplate[];
};

export const rupees = (r: number) => Math.round(r * 100);
export const v = (code: string, label: string, priceMode: PriceMode = 'none', amount = 0, isDefault = false): SeedValue => ({
  code,
  label,
  priceMode,
  amount,
  isDefault,
});
export const print = (csv = false, bleedMm = 3) => ({ bleedMm, safeMm: 5, dpi: 300, designer: true, upload: true, csv });
// a text placeholder centred at (cx, cy) as fractions of the trim box
export const ph = (
  t: { w: number; h: number },
  key: string,
  label: string,
  text: string,
  cx: number,
  cy: number,
  sizePt: number,
  // `w` here is the box width as a fraction of the template, not millimetres, so it is taken out of the overrides
  { w: widthFraction = 0.8, ...o }: Partial<SeedPlaceholder> = {},
): SeedPlaceholder => {
  const w = Math.round(t.w * widthFraction),
    h = Math.round(Math.max(sizePt * 0.45, 6));
  return {
    key,
    label,
    text,
    x: Math.round(t.w * cx - w / 2),
    y: Math.round(t.h * cy - h / 2),
    w,
    h,
    font: 'Jost',
    weight: 600,
    sizePt,
    minPt: Math.max(4, Math.round(sizePt * 0.4)),
    maxPt: Math.round(sizePt * 1.5),
    colour: '#171E2F',
    ...o,
  };
};
