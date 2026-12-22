import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { FlagSchema, setFlag } from '@/server/services/jobs';

// POST /api/v1/admin/jobs/{id}/flag: hold, cancel or release a job (needs job:hold and a reason)
export const POST = handler({ auth: { job: ['hold'] }, body: FlagSchema }, ({ user, params, body }) => setFlag(user, uuidParam(params), body));
