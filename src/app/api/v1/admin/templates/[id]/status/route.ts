import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { setTemplateStatus } from '@/server/services/templates';

const Body = z.object({ status: z.enum(['draft', 'live', 'archived']) });

// POST /api/v1/admin/templates/{id}/status: publish (checked), take off sale, or archive
export const POST = handler({ auth: { template: ['update'] }, body: Body }, ({ params, body }) => setTemplateStatus(uuidParam(params), body.status));
