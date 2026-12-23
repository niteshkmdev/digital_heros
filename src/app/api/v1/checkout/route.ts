import { LIMITS } from '@/server/api/rate-limit';
import { CheckoutSchema } from '@/lib/checkout';
import { handler } from '@/server/api/handler';
import { startCheckout } from '@/server/services/checkout';

// POST /api/v1/checkout: check the cart, price it again, open a payment. The client's total is only compared, never charged.
export const POST = handler({ limit: LIMITS.pay, auth: 'user', body: CheckoutSchema }, ({ user, body }) => startCheckout(user, body));
