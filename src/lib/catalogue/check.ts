import { checkProduct } from '@/lib/pricing';
import type { ProductDocument } from './document';
import { documentToPricing } from './to-pricing';

/**
 * Everything that must be true before a product can be live (D41): the price rules in
 * `checkProduct` plus at least one way for the customer to supply artwork.
 */
export function checkDocument(doc: ProductDocument, meta: { id: string; version: number; tax: { label: string; rateBp: number } }): string[] {
  const problems = checkProduct(documentToPricing(doc, meta));
  const { routeDesigner, routeUpload, routeCsv } = doc.print;
  if (!routeDesigner && !routeUpload && !routeCsv) problems.push('Turn on at least one way to supply artwork: designer, upload or CSV.');
  return problems;
}
