import { LIMITS } from '@/server/api/rate-limit';
import { VerifySchema } from '@/lib/checkout';
import { handler } from '@/server/api/handler';
import { confirmPayment } from '@/server/services/checkout';

// POST /api/v1/checkout/verify: the browser returns the signed payment; only a valid signature marks the order paid
export const POST = handler({ limit: LIMITS.pay, auth: 'user', body: VerifySchema }, ({ user, body }) => confirmPayment(user, body));
