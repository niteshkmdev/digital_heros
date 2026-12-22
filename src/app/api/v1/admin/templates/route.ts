import { z } from 'zod';
import { TemplateDocumentSchema } from '@/lib/design/template';
import { created, handler } from '@/server/api/handler';
import { createTemplate, listTemplates } from '@/server/services/templates';

const Query = z.object({ product: z.uuid().optional() });
const Body = z.object({ productId: z.uuid(), document: TemplateDocumentSchema });

// GET /api/v1/admin/templates?product={id}: every template, any status
export const GET = handler({ auth: { template: ['view'] }, query: Query }, async ({ query }) => ({ templates: await listTemplates(query.product) }));

// POST /api/v1/admin/templates: create a draft template for a product
export const POST = handler({ auth: { template: ['create'] }, body: Body }, async ({ body }) => created(await createTemplate(body.productId, body.document)));
