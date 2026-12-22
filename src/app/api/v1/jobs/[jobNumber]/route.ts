import { handler } from '@/server/api/handler';
import { jobNumberParam } from '@/server/api/params';
import { getJobForCustomer } from '@/server/services/jobs';

// GET /api/v1/jobs/{jobNumber}: my own job with every proof version and the approval log
export const GET = handler({ auth: 'user' }, ({ user, params }) => getJobForCustomer(user, jobNumberParam(params)));
