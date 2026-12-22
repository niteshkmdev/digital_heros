import { TaxClassSchema } from '@/lib/catalogue/schemas';
import { created, handler } from '@/server/api/handler';
import { listTaxClasses, saveTaxClass } from '@/server/services/catalogue-admin';

// GET /api/v1/admin/tax-classes
export const GET = handler({ auth: { setting: ['view'] } }, async () => ({ taxClasses: await listTaxClasses() }));

// POST /api/v1/admin/tax-classes
export const POST = handler({ auth: { setting: ['update'] }, body: TaxClassSchema }, async ({ body }) => created(await saveTaxClass(null, body)));
