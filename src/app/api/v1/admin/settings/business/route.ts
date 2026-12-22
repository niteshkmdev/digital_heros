import { handler } from '@/server/api/handler';
import { BusinessSchema, getBusiness, saveBusiness } from '@/server/services/settings';

// GET /api/v1/admin/settings/business: the name, GSTIN and address printed on invoices
export const GET = handler({ auth: { setting: ['view'] } }, () => getBusiness());

// PUT /api/v1/admin/settings/business
export const PUT = handler({ auth: { setting: ['update'] }, body: BusinessSchema }, ({ user, body }) => saveBusiness(user, body));
