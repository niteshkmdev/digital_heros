import { LIMITS } from '@/server/api/rate-limit';
import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { simulatePayment } from '@/server/services/checkout';

const Body = z.object({ razorpayOrderId: z.string().min(5).max(80), outcome: z.enum(['success', 'failure']) });

// POST /api/v1/checkout/simulate: the local stand-in gateway's pay button. 400 whenever real keys are set; never runs in production.
export const POST = handler({ limit: LIMITS.pay, auth: 'user', body: Body }, ({ user, body }) => simulatePayment(user, body.razorpayOrderId, body.outcome));
