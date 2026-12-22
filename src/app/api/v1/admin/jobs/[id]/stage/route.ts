import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { moveStage, StageSchema } from '@/server/services/jobs';

// POST /api/v1/admin/jobs/{id}/stage: ordinary moves need job:update; any other move needs job:force and a reason
export const POST = handler({ auth: { job: ['update'] }, body: StageSchema }, ({ user, params, body }) => moveStage(user, uuidParam(params), body));
