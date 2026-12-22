import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { suppliedArtworkLink } from '@/server/services/jobs';

// GET /api/v1/admin/jobs/{id}/artwork: link to the file the customer supplied, as supplied
export const GET = handler({ auth: { job: ['view'], file: ['download'] } }, ({ params }) => suppliedArtworkLink(uuidParam(params)));
