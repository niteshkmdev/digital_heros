import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { QtySchema, removeItem, setQuantity } from '@/server/services/cart';

// PATCH /api/v1/cart/items/{id}: change the quantity (priced again)
export const PATCH = handler({ auth: 'user', body: QtySchema }, ({ user, params, body }) => setQuantity(user, uuidParam(params), body.qty));

// DELETE /api/v1/cart/items/{id}
export const DELETE = handler({ auth: 'user' }, ({ user, params }) => removeItem(user, uuidParam(params)));
