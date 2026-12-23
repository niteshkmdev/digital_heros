import { handler } from '@/server/api/handler';
import { uuidParam } from '@/server/api/params';
import { templateArtUrl } from '@/server/services/templates';

// GET /api/v1/template-art/{id}: a stable address for a live template's background drawing. Public, like the
// designer it appears in. The bytes come from storage through a short-lived link, never through this route.
export const GET = handler(
  {},
  async ({ params }) =>
    new Response(null, { status: 302, headers: { location: await templateArtUrl(uuidParam(params)), 'cache-control': 'public, max-age=60' } }),
);
