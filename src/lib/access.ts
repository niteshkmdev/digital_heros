import { createAccessControl } from 'better-auth/plugins/access';
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access';

/**
 * Who can do what (D16). Two static roles:
 * - admin: runs the console (everything below)
 * - member: a registered customer; reaches only their own data, never the console
 *
 * Shared by the server (Better Auth admin plugin, route checks) and the browser
 * (admin client, to hide buttons). Hiding a button is never the check: every
 * route asks `can()` on the server.
 */
export const statements = {
  // Better Auth's own: user.create/list/set-role/ban/delete/..., session.list/revoke/delete
  ...defaultStatements,
  dashboard: ['view'],
  job: ['view', 'update', 'force', 'hold'],
  product: ['view', 'create', 'update', 'delete'],
  template: ['view', 'create', 'update', 'delete'],
  order: ['view', 'refund'],
  file: ['download'],
  report: ['view'],
  setting: ['view', 'update'],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  admin: ac.newRole({
    ...adminAc.statements,
    dashboard: ['view'],
    job: ['view', 'update', 'force', 'hold'],
    product: ['view', 'create', 'update', 'delete'],
    template: ['view', 'create', 'update', 'delete'],
    order: ['view', 'refund'],
    file: ['download'],
    report: ['view'],
    setting: ['view', 'update'],
  }),
  member: ac.newRole({}),
};

export type RoleKey = keyof typeof roles;
export const ROLE_KEYS = Object.keys(roles) as RoleKey[];
export const ROLE_LABELS: Record<RoleKey, string> = { admin: 'Admin', member: 'Customer' };

type Statements = typeof statements;
/** e.g. `{ job: ['update'] }`: every listed action must be allowed. */
export type PermissionCheck = { [K in keyof Statements]?: Statements[K][number][] };

export const isRoleKey = (value: unknown): value is RoleKey => typeof value === 'string' && value in roles;

/** True when the role may do every action listed. Unknown roles may do nothing. */
export function can(role: string | null | undefined, check: PermissionCheck): boolean {
  if (!isRoleKey(role)) return false;
  return roles[role].authorize(check as never).success;
}

export const isAdmin = (role: string | null | undefined) => role === 'admin';
