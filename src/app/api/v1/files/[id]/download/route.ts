import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { getDownloadUrl } from '@/server/services/files';

const Query = z.object({ disposition: z.enum(['inline', 'attachment']).default('attachment') });

// GET /api/v1/files/{id}/download: a 5-minute signed link, only for people allowed to see this file
export const GET = handler({ auth: 'user', query: Query }, async ({ params, query, user }) => getDownloadUrl(user, uuidParam(params), query.disposition));
