import { created, handler } from '@/server/api/handler';
import { addItem, AddItemSchema } from '@/server/services/cart';

// POST /api/v1/cart/items: add one of my saved designs
export const POST = handler({ auth: 'user', body: AddItemSchema }, async ({ user, body }) => created(await addItem(user, body)));
