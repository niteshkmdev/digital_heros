import { LIMITS } from '@/server/api/rate-limit';
import { notFound } from '@/server/api/errors';
import { handler } from '@/server/api/handler';
import { jobNumberParam } from '@/server/api/params';
import { decide, DecisionSchema } from '@/server/services/jobs';

// POST /api/v1/jobs/{jobNumber}/proofs/{version}/decision: approve, or ask for changes with a message (the owner only)
export const POST = handler({ limit: LIMITS.decision, auth: 'user', body: DecisionSchema }, ({ user, params, body }) => {
  const version = Number(params.version);
  if (!Number.isInteger(version) || version < 1 || version > 1000) throw notFound('That proof was not found.');
  return decide(user, jobNumberParam(params), version, body);
});
