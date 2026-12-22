import { created, handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { makeAutoProof } from '@/server/services/jobs';

// POST /api/v1/admin/jobs/{id}/proofs/auto: make (or remake) the automatic proof of an online design
export const POST = handler({ auth: { job: ['update'] } }, async ({ user, params }) => created(await makeAutoProof(uuidParam(params), user.id)));
