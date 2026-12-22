import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { processRun } from '@/server/services/outputs';

// POST /api/v1/admin/outputs/{id}/process: make the next chunk of rows; call again until pending is 0
export const POST = handler({ auth: { job: ['update'], file: ['download'] } }, ({ params }) => processRun(uuidParam(params)));
