import { handler } from '@/server/api/handler';
import { getProductTemplates } from '@/server/services/templates';

// GET /api/v1/products/{slug}/templates: live templates of a live product, as starting scenes, with links for any
// background files. Public: visitors design before signing in (D46).
export const GET = handler({}, ({ params }) => getProductTemplates(typeof params.slug === 'string' ? params.slug : ''));
