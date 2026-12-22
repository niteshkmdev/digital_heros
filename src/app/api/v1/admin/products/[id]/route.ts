import { ProductDocumentSchema } from '@/lib/catalogue/document';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { deleteProduct, getProduct, saveProduct } from '@/server/services/catalogue-admin';

// GET /api/v1/admin/products/{id}: the whole editable document, with any problems that would stop it going live
export const GET = handler({ auth: { product: ['view'] } }, ({ params }) => getProduct(uuidParam(params)));

// PUT /api/v1/admin/products/{id}: save the whole document in one transaction; the version goes up
export const PUT = handler({ auth: { product: ['update'] }, body: ProductDocumentSchema }, ({ params, body }) => saveProduct(uuidParam(params), body));

// DELETE /api/v1/admin/products/{id}: only products nobody ordered; otherwise archive
export const DELETE = handler({ auth: { product: ['delete'] } }, async ({ params }) => {
  await deleteProduct(uuidParam(params));
  return null;
});
