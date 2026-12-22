import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { setProductStatus } from '@/server/services/catalogue-admin';

const Body = z.object({ status: z.enum(['draft', 'live', 'archived']) });

// POST /api/v1/admin/products/{id}/status: publish (checked), take off sale, or archive
export const POST = handler({ auth: { product: ['update'] }, body: Body }, ({ params, body }) => setProductStatus(uuidParam(params), body.status));
