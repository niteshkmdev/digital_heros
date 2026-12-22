import { handler } from '@/server/api/handler';
import { getReport, ReportQuery, resolveRange } from '@/server/services/reports';

// GET /api/v1/admin/reports?from=&to=: totals, revenue by month and by product (default: last six months)
export const GET = handler({ auth: { report: ['view'] }, query: ReportQuery }, ({ query }) => getReport(resolveRange(query)));
