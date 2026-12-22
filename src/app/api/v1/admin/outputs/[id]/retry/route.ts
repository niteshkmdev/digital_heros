import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { retryFailed } from '@/server/services/outputs';

// POST /api/v1/admin/outputs/{id}/retry: failed rows go back to pending
export const POST = handler({ auth: { job: ['update'], file: ['download'] } }, ({ params }) => retryFailed(uuidParam(params)));
