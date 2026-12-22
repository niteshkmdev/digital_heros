import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { deleteFile } from '@/server/services/files';

// DELETE /api/v1/files/{id}: remove your own file (409 while a design or order still uses it)
export const DELETE = handler({ auth: 'user' }, async ({ params, user }) => {
  await deleteFile(user, uuidParam(params));
  return null;
});
