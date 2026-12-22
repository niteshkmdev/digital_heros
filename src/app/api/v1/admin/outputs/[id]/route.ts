import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { deleteRun, getRun } from '@/server/services/outputs';

const Query = z.object({ offset: z.coerce.number().int().min(0).max(100_000).default(0) });

// GET /api/v1/admin/outputs/{id}: progress, counts and the items from `offset`
export const GET = handler({ auth: { job: ['view'], file: ['download'] }, query: Query }, ({ params, query }) => getRun(uuidParam(params), query.offset));

// DELETE /api/v1/admin/outputs/{id}: removes the run and every file it made
export const DELETE = handler({ auth: { job: ['update'], file: ['download'] } }, async ({ params }) => {
  await deleteRun(uuidParam(params));
  return null;
});
