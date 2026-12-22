import { DivisionSchema } from '@/lib/catalogue/schemas';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { saveDivision } from '@/server/services/catalogue-admin';

// PUT /api/v1/admin/divisions/{id}
export const PUT = handler({ auth: { product: ['update'] }, body: DivisionSchema }, ({ params, body }) => saveDivision(uuidParam(params), body));
