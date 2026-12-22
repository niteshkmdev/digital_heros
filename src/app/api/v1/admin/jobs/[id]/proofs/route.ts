import { created, handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { addStaffProof, StaffProofSchema } from '@/server/services/jobs';

// POST /api/v1/admin/jobs/{id}/proofs: add an uploaded proof file as the next version
export const POST = handler({ auth: { job: ['update'] }, body: StaffProofSchema }, async ({ user, params, body }) =>
  created(await addStaffProof(user, uuidParam(params), body)),
);
