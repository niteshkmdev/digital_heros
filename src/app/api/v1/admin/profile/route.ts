import { handler } from '@/server/api/handler';
import { getStaffProfile, saveStaffProfile, StaffProfileSchema } from '@/server/services/account';

// GET /api/v1/admin/profile: the signed-in staff member
export const GET = handler({ auth: { dashboard: ['view'] } }, ({ user }) => getStaffProfile(user));

// PUT /api/v1/admin/profile: change my name or contact number (email and role are not editable here)
export const PUT = handler({ auth: { dashboard: ['view'] }, body: StaffProfileSchema }, ({ user, body }) => saveStaffProfile(user, body));
