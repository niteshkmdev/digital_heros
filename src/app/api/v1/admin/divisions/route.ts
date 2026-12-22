import { DivisionSchema } from '@/lib/catalogue/schemas';
import { created, handler } from '@/server/api/handler';
import { listDivisions, saveDivision } from '@/server/services/catalogue-admin';

// GET /api/v1/admin/divisions: all divisions, active or not
export const GET = handler({ auth: { product: ['view'] } }, async () => ({ divisions: await listDivisions() }));

// POST /api/v1/admin/divisions: add a division (D20: ranges can grow without code)
export const POST = handler({ auth: { product: ['create'] }, body: DivisionSchema }, async ({ body }) => created(await saveDivision(null, body)));
