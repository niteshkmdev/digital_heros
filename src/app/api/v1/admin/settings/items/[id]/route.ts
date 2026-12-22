import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { ItemSchema, removeItem, renameItem } from '@/server/services/settings';

// PUT /api/v1/admin/settings/items/{id}: rename an entry
export const PUT = handler({ auth: { setting: ['update'] }, body: ItemSchema }, ({ params, body }) => renameItem(uuidParam(params), body));

// DELETE /api/v1/admin/settings/items/{id}: remove an entry (products keep the copies they made)
export const DELETE = handler({ auth: { setting: ['update'] } }, ({ params }) => removeItem(uuidParam(params)));
