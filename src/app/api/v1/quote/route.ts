import { LIMITS } from '@/server/api/rate-limit';
import { z } from 'zod';
import { SelectionSchema } from '@/lib/pricing';
import { handler } from '@/server/api/handler';
import { quotePublic } from '@/server/services/catalogue';

const Body = z.object({ product: z.string().trim().min(1).max(60), selection: SelectionSchema });

// POST /api/v1/quote: the instant price for one configuration, with every step. Public (visitors use the calculator).
// Informational only: carts and checkout price again from fresh data, and the client never sends an amount.
export const POST = handler({ limit: LIMITS.quote, body: Body }, ({ body }) => quotePublic(body.product, body.selection));
