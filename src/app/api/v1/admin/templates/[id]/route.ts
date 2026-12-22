import { TemplateDocumentSchema } from '@/lib/design/template';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { deleteTemplate, getTemplate, saveTemplate } from '@/server/services/templates';

// GET /api/v1/admin/templates/{id}: the whole editable document plus any problems that stop it going live
export const GET = handler({ auth: { template: ['view'] } }, ({ params }) => getTemplate(uuidParam(params)));

// PUT /api/v1/admin/templates/{id}: save the whole document in one transaction
export const PUT = handler({ auth: { template: ['update'] }, body: TemplateDocumentSchema }, ({ params, body }) => saveTemplate(uuidParam(params), body));

// DELETE /api/v1/admin/templates/{id}: saved designs keep working
export const DELETE = handler({ auth: { template: ['delete'] } }, async ({ params }) => {
  await deleteTemplate(uuidParam(params));
  return null;
});
