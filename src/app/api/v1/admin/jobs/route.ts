import { handler } from '@/server/api/handler';
import { JobsQuery, listJobs } from '@/server/services/jobs';

// GET /api/v1/admin/jobs?stage=&flag=&q=: the production list
export const GET = handler({ auth: { job: ['view'] }, query: JobsQuery }, ({ query }) => listJobs(query));
