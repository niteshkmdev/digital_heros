import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { getJobForStaff } from '@/server/services/jobs';

// GET /api/v1/admin/jobs/{id}: one job with customer, proofs, decisions and history
export const GET = handler({ auth: { job: ['view'] } }, ({ params }) => getJobForStaff(uuidParam(params)));
