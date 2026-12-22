import { handler } from '@/server/api/handler';
import { getCatalogue } from '@/server/services/catalogue';

// GET /api/v1/catalogue: divisions with their live products and "from" prices. Public.
export const GET = handler({}, async () => ({ divisions: await getCatalogue() }));
