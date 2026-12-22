import { handler } from '@/server/api/handler';
import { getProfile, ProfileSchema, saveProfile } from '@/server/services/account';

// GET /api/v1/account/profile: my name, contact and saved checkout details
export const GET = handler({ auth: 'user' }, ({ user }) => getProfile(user));

// PUT /api/v1/account/profile: save them (a null delivery clears the saved address)
export const PUT = handler({ auth: 'user', body: ProfileSchema }, ({ user, body }) => saveProfile(user, body));
