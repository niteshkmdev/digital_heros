import { LIMITS } from '@/server/api/rate-limit';
import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { resendEmail } from '@/server/services/notifications';

// POST /api/v1/admin/emails/{id}/resend: try a failed or skipped notification again
export const POST = handler({ limit: LIMITS.mail, auth: { job: ['update'] } }, ({ params }) => resendEmail(uuidParam(params)));
