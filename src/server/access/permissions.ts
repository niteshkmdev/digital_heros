// Every permission a role can hold (D16). Stored as strings in role_permission.
// The role editor shows sections × actions as a grid, plus the special actions.

export const SECTIONS = ['dashboard', 'jobs', 'products', 'templates', 'users', 'roles', 'reports', 'settings'] as const;
export const ACTIONS = ['view', 'create', 'edit', 'delete'] as const;
export const SPECIAL = {
  'files.download': 'Download production files',
  'jobs.force': 'Force a job stage (reason is logged)',
  'jobs.hold': 'Cancel or hold jobs',
  'payments.refund': 'Issue refunds',
} as const;

export type Section = (typeof SECTIONS)[number];
export type Action = (typeof ACTIONS)[number];
export type Permission = `${Section}.${Action}` | keyof typeof SPECIAL;

export const ALL_PERMISSIONS: Permission[] = [
  ...SECTIONS.flatMap((s) => ACTIONS.map((a) => `${s}.${a}` as Permission)),
  ...(Object.keys(SPECIAL) as Permission[]),
];

export const isPermission = (value: string): value is Permission => (ALL_PERMISSIONS as string[]).includes(value);

/** Create, edit and delete are useless without view, so granting one grants view too. */
export function withImplied(perms: Permission[]): Permission[] {
  const out = new Set(perms);
  for (const p of perms) {
    const [section, action] = p.split('.');
    if ((SECTIONS as readonly string[]).includes(section) && action !== 'view') out.add(`${section}.view` as Permission);
  }
  return [...out].sort();
}
