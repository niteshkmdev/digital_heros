import { LIMITS } from '@/server/api/rate-limit';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { deleteDesign, DesignInputSchema, getDesign, replaceDesign } from '@/server/services/designs';

// GET /api/v1/designs/{id}: 404 for anyone but the owner
export const GET = handler({ auth: 'user' }, ({ user, params }) => getDesign(user, uuidParam(params)));

// PUT /api/v1/designs/{id}: replace the design after the same checks as a new one
export const PUT = handler({ limit: LIMITS.design, auth: 'user', body: DesignInputSchema }, ({ user, params, body }) =>
  replaceDesign(user, uuidParam(params), body),
);

// DELETE /api/v1/designs/{id}
export const DELETE = handler({ auth: 'user' }, async ({ user, params }) => {
  await deleteDesign(user, uuidParam(params));
  return null;
});
