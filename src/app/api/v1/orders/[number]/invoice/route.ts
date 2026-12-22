import { notFound } from '@/server/api/errors';
import { handler } from '@/server/api/handler';
import { invoiceLink } from '@/server/services/checkout';

// GET /api/v1/orders/{number}/invoice: a short-lived link to the invoice PDF
export const GET = handler({ auth: 'user' }, ({ user, params }) => {
  const number = String(params.number ?? '');
  if (!/^PH-\d{1,12}$/.test(number)) throw notFound('That order was not found.');
  return invoiceLink(user, number);
});
