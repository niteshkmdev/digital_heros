import { z } from 'zod';
import { handler } from '@/server/api/handler';
import { transferOwnership } from '@/server/services/users';

const Body = z.object({ userId: z.string().min(1) });

// POST /api/v1/admin/owner/transfer: the owner hands ownership to another admin
export const POST = handler({ auth: 'admin', body: Body }, async ({ body, user }) => transferOwnership(user.id, body.userId));
