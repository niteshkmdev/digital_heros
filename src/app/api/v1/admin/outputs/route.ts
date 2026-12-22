import { created, handler } from '@/server/api/handler';
import { startRun, StartRunSchema } from '@/server/services/outputs';

// POST /api/v1/admin/outputs: start print files for a design; a CSV list makes one set per row (staff only)
export const POST = handler({ auth: { job: ['update'], file: ['download'] }, body: StartRunSchema }, async ({ user, body }) =>
  created(await startRun(user, body)),
);
