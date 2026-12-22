import { z } from 'zod';
import { ProductDocumentSchema } from '@/lib/catalogue/document';
import { SelectionSchema } from '@/lib/pricing';
import { handler } from '@/server/api/handler';
import { quoteDocument } from '@/server/services/catalogue-admin';

const Body = z.object({ document: ProductDocumentSchema, selection: SelectionSchema.optional() });

// POST /api/v1/admin/products/quote: the price tester. Prices an edited, unsaved document, drafts included.
export const POST = handler({ auth: { product: ['view'] }, body: Body }, ({ body }) => quoteDocument(body.document, body.selection));
