import type { ChosenOption, PricingProduct, Quote, QuoteStep, Selection } from './types';

/**
 * What an order item saves (D40). It holds the answers, the prices that applied and every step,
 * so a later price change or an edited product can never alter an old order or invoice.
 * Reorder reads `selection` back, prices it again at today's prices and shows any difference.
 */
export type OrderSnapshot = {
  v: 1;
  product: { id: string; slug: string; name: string; version: number };
  selection: Quote['selection'];
  size: { widthMm: number; heightMm: number; presetCode: string | null; presetLabel: string | null };
  qty: number;
  options: ChosenOption[];
  discountBp: number;
  tierMinQty: number | null;
  unitListPaise: number;
  unitPaise: number;
  orderChargesPaise: number;
  subtotalPaise: number;
  taxLabel: string;
  taxRateBp: number;
  taxPaise: number;
  totalPaise: number;
  steps: QuoteStep[];
};

export function buildSnapshot(product: PricingProduct, quote: Quote): OrderSnapshot {
  return {
    v: 1,
    product: { id: product.id, slug: product.slug, name: product.name, version: product.version },
    selection: quote.selection,
    size: { widthMm: quote.widthMm, heightMm: quote.heightMm, presetCode: quote.presetCode, presetLabel: quote.presetLabel },
    qty: quote.qty,
    options: quote.options,
    discountBp: quote.discountBp,
    tierMinQty: quote.tier?.minQty ?? null,
    unitListPaise: quote.unitListPaise,
    unitPaise: quote.unitPaise,
    orderChargesPaise: quote.orderChargesPaise,
    subtotalPaise: quote.subtotalPaise,
    taxLabel: quote.taxLabel,
    taxRateBp: quote.taxRateBp,
    taxPaise: quote.taxPaise,
    totalPaise: quote.totalPaise,
    steps: quote.steps,
  };
}

/** The saved choices, ready to price again. */
export const selectionFromSnapshot = (snapshot: OrderSnapshot): Selection => ({
  size: snapshot.selection.size ?? undefined,
  swap: snapshot.selection.swap,
  qty: snapshot.selection.qty,
  options: snapshot.selection.options,
});

/** Reorder: how today's price differs from what was paid. Positive means dearer now. */
export function compareToSnapshot(snapshot: OrderSnapshot, now: Quote) {
  return {
    changed: snapshot.totalPaise !== now.totalPaise,
    unitDeltaPaise: now.unitPaise - snapshot.unitPaise,
    totalDeltaPaise: now.totalPaise - snapshot.totalPaise,
  };
}
