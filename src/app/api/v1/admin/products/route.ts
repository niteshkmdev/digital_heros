import { ProductDocumentSchema } from '@/lib/catalogue/document';
import { created, handler } from '@/server/api/handler';
import { createProduct, listProducts } from '@/server/services/catalogue-admin';

// GET /api/v1/admin/products: every product, any status
export const GET = handler({ auth: { product: ['view'] } }, async () => ({ products: await listProducts() }));

// POST /api/v1/admin/products: create a draft from a whole product document
export const POST = handler({ auth: { product: ['create'] }, body: ProductDocumentSchema }, async ({ body }) => created(await createProduct(body)));
