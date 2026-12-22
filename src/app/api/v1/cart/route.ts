import { handler } from '@/server/api/handler';
import { getCart } from '@/server/services/cart';

// GET /api/v1/cart: the open cart, every item priced again from fresh data
export const GET = handler({ auth: 'user' }, ({ user }) => getCart(user));
