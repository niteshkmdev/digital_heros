import { handler } from '@/server/api/handler';
import { getXeroCsv, ReportQuery, resolveRange } from '@/server/services/reports';

// GET /api/v1/admin/reports/xero?from=&to=: invoices in the range as a Xero import CSV
export const GET = handler({ auth: { report: ['view'] }, query: ReportQuery }, async ({ query }) => {
  const r = resolveRange(query);
  return new Response(await getXeroCsv(r), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="xero-invoices_${r.from}_${r.to}.csv"`,
      'cache-control': 'no-store',
    },
  });
});
