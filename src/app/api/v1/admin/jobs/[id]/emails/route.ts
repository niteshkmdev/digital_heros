import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { emailsForJob } from '@/server/services/notifications';

// GET /api/v1/admin/jobs/{id}/emails: notification emails about this job and its order
export const GET = handler({ auth: { job: ['view'] } }, async ({ params }) => ({ emails: await emailsForJob(uuidParam(params)) }));
