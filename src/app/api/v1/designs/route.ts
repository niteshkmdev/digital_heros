import { LIMITS } from '@/server/api/rate-limit';
import { created, handler } from '@/server/api/handler';
import { createDesign, DesignInputSchema, listDesigns } from '@/server/services/designs';

// GET /api/v1/designs: my saved designs, newest first
export const GET = handler({ auth: 'user' }, async ({ user }) => ({ designs: await listDesigns(user) }));

// POST /api/v1/designs: save a design. The scene must follow the print-area rules and the choices must be priceable.
export const POST = handler({ limit: LIMITS.design, auth: 'user', body: DesignInputSchema }, async ({ user, body }) => created(await createDesign(user, body)));
