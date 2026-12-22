import { handler } from '@/server/api/handler';
import { getOverview } from '@/server/services/account';

// GET /api/v1/account/overview: status, proofs waiting for me and my latest jobs
export const GET = handler({ auth: 'user' }, ({ user }) => getOverview(user));
