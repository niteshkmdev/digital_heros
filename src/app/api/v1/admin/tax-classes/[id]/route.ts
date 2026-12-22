import { TaxClassSchema } from '@/lib/catalogue/schemas';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { saveTaxClass } from '@/server/services/catalogue-admin';

// PUT /api/v1/admin/tax-classes/{id}
export const PUT = handler({ auth: { setting: ['update'] }, body: TaxClassSchema }, ({ params, body }) => saveTaxClass(uuidParam(params), body));
