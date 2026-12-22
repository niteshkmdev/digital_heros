import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { confirmUpload } from '@/server/services/files';

// POST /api/v1/files/{id}/confirm: after the browser's PUT, check the file really arrived and is what it claims
export const POST = handler({ auth: 'user' }, async ({ params, user }) => confirmUpload(user, uuidParam(params)));
