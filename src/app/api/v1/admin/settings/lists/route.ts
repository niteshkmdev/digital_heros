import { created, handler } from '@/server/api/handler';
import { createList, ListSchema, listLists } from '@/server/services/settings';

// GET /api/v1/admin/settings/lists: materials, ink colours, finishes and any list added since
export const GET = handler({ auth: { setting: ['view'] } }, () => listLists());

// POST /api/v1/admin/settings/lists: add a list
export const POST = handler({ auth: { setting: ['update'] }, body: ListSchema }, async ({ body }) => created(await createList(body)));
