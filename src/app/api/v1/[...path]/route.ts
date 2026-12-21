import { handler } from '@/server/api/handler';
import { notFound } from '@/server/api/errors';

// Unknown API paths answer in the API's JSON shape instead of the HTML 404 page.
// Real routes are more specific, so they always win over this catch-all.
const missing = handler({}, () => {
  throw notFound('There is no API endpoint at this address.');
});

export { missing as GET, missing as POST, missing as PUT, missing as PATCH, missing as DELETE };
