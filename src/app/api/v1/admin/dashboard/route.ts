import { handler } from '@/server/api/handler';
import { getDashboard } from '@/server/services/admin-dashboard';

// GET /api/v1/admin/dashboard: what needs a person today
export const GET = handler({ auth: { dashboard: ['view'] } }, () => getDashboard());
