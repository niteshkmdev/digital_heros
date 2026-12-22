import { notFound } from '@/server/api/errors';
import { handler } from '@/server/api/handler';
import { getOrderByNumber } from '@/server/services/checkout';

// GET /api/v1/orders/{number}: my own paid order; anyone else's looks like one that does not exist
export const GET = handler({ auth: 'user' }, ({ user, params }) => {
  const number = String(params.number ?? '');
  if (!/^PH-\d{1,12}$/.test(number)) throw notFound('That order was not found.');
  return getOrderByNumber(user, number);
});
