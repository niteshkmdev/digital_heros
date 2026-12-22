import { created, handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { addItem, ItemSchema } from '@/server/services/settings';

// POST /api/v1/admin/settings/lists/{id}/items: add an entry to a list
export const POST = handler({ auth: { setting: ['update'] }, body: ItemSchema }, async ({ params, body }) => created(await addItem(uuidParam(params), body)));
