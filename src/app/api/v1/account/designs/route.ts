import { handler } from '@/server/api/handler';
import { listSavedDesigns } from '@/server/services/account';

// GET /api/v1/account/designs: my saved designs with their choices in words and today's price
export const GET = handler({ auth: 'user' }, ({ user }) => listSavedDesigns(user));
