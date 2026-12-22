import { handler } from '@/server/api/handler';
import { listUsers, UsersQuery } from '@/server/services/users';

// GET /api/v1/admin/users?q&role&status&page: the people list with paid order counts
export const GET = handler({ auth: { user: ['list'] }, query: UsersQuery }, ({ query }) => listUsers(query));
