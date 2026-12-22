import { handler } from '@/server/api/handler';
import { listJobs, OrdersQuery } from '@/server/services/account';

// GET /api/v1/orders?view=all|open|completed&page=: my jobs, newest first (one row per job)
export const GET = handler({ auth: 'user', query: OrdersQuery }, ({ user, query }) => listJobs(user, query));
