import { LIMITS } from '@/server/api/rate-limit';
import { z } from 'zod';
import { ROLE_KEYS } from '@/lib/access';
import { created, handler } from '@/server/api/handler';
import { inviteUser } from '@/server/services/users';

const Body = z.object({
  email: z.email('Enter a valid email address.').max(254),
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  role: z.enum(ROLE_KEYS as [string, ...string[]]).default('member'),
});

// POST /api/v1/admin/users/invite: create an account and email a set-password link
export const POST = handler({ limit: LIMITS.mail, auth: { user: ['create'] }, body: Body }, async ({ body, req }) =>
  created(await inviteUser({ ...body, email: body.email.toLowerCase(), role: body.role as 'admin' | 'member' }, req.headers)),
);
