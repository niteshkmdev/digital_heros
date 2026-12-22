import { created, handler } from '@/server/api/handler';
import { jobNumberParam } from '@/server/api/params';
import { reorderJob } from '@/server/services/cart';

// POST /api/v1/jobs/{jobNumber}/reorder: put this job in my cart again, priced today (D75)
export const POST = handler({ auth: 'user' }, async ({ user, params }) => created(await reorderJob(user, jobNumberParam(params))));
