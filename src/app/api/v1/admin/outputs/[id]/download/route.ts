import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { singleFileUrl, zipRun } from '@/server/services/outputs';

const Query = z.object({ item: z.uuid().optional(), kind: z.enum(['pdf', 'png']).default('pdf'), part: z.coerce.number().int().min(1).max(100).default(1) });

// GET /api/v1/admin/outputs/{id}/download: a ZIP of every finished file, or with ?item=&kind= a short-lived link to one
export const GET = handler({ auth: { job: ['view'], file: ['download'] }, query: Query }, async ({ params, query }) => {
  const id = uuidParam(params);
  if (query.item) return singleFileUrl(id, query.item, query.kind);
  const { name, stream } = await zipRun(id, query.part);
  return new Response(stream, {
    headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' },
  });
});
