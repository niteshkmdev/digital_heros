import { handler } from '@/server/api/handler';
import { notFound } from '@/server/api/errors';
import { getPublicProduct } from '@/server/services/catalogue';

// GET /api/v1/products/{slug}: one live product with the definition the browser prices with. Public.
export const GET = handler({}, async ({ params }) => {
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const found = slug ? await getPublicProduct(slug) : null;
  if (!found) throw notFound('That product was not found.');
  return found;
});
