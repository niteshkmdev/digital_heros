import { badRequest } from '@/server/api/errors';
import { handler } from '@/server/api/handler';
import { handleWebhook } from '@/server/services/checkout';

// POST /api/v1/webhooks/razorpay: no session; the signature over the raw body is the only credential.
// The body is read as text, because the signature covers the exact bytes.
export const POST = handler({}, async ({ req }) => {
  const raw = await req.text();
  const result = await handleWebhook(raw, req.headers.get('x-razorpay-signature'), req.headers.get('x-razorpay-event-id'));
  if (!result.ok) throw badRequest('Webhook rejected.', result.reason ?? 'rejected');
  return { received: true, duplicate: result.reason === 'duplicate' };
});
