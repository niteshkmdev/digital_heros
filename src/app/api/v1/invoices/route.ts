import { handler } from '@/server/api/handler';
import { listInvoices } from '@/server/services/account';

// GET /api/v1/invoices: my invoices; the file itself comes from /orders/{number}/invoice
export const GET = handler({ auth: 'user' }, ({ user }) => listInvoices(user));
