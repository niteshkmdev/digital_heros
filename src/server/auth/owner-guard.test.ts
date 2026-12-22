import { describe, expect, it } from 'vitest';
import { ownerGuard, type GuardUser } from './owner-guard';

const owner: GuardUser = { id: 'o', isOwner: true };
const admin: GuardUser = { id: 'a', isOwner: false };
const member: GuardUser = { id: 'm', isOwner: false };
const guard = (path: string, actor: GuardUser, target: GuardUser | null, body?: Record<string, unknown>) => ownerGuard({ path, actor, target, body });

describe('ownerGuard', () => {
  it('lets an admin manage ordinary accounts', () => {
    for (const path of [
      '/admin/set-role',
      '/admin/ban-user',
      '/admin/unban-user',
      '/admin/remove-user',
      '/admin/set-user-password',
      '/admin/revoke-user-sessions',
    ]) {
      expect(guard(path, admin, member), path).toBeNull();
    }
  });

  it('protects the owner from every other admin', () => {
    for (const path of [
      '/admin/set-role',
      '/admin/ban-user',
      '/admin/remove-user',
      '/admin/set-user-password',
      '/admin/revoke-user-sessions',
      '/admin/update-user',
    ]) {
      expect(guard(path, admin, owner), path).toMatch(/owner/i);
    }
  });

  it('stops anyone demoting, banning or removing themselves', () => {
    expect(guard('/admin/set-role', admin, admin)).toMatch(/your own/);
    expect(guard('/admin/ban-user', owner, owner)).toMatch(/Transfer ownership/);
    expect(guard('/admin/remove-user', owner, owner)).toMatch(/Transfer ownership/);
  });

  it('lets the owner change other accounts and their own name', () => {
    expect(guard('/admin/set-role', owner, member)).toBeNull();
    expect(guard('/admin/update-user', owner, owner, { data: { name: 'New name' } })).toBeNull();
  });

  it('keeps role, ownership, ban and email fields out of update-user', () => {
    for (const field of ['role', 'isOwner', 'banned', 'banReason', 'banExpires', 'email', 'emailVerified']) {
      expect(guard('/admin/update-user', owner, member, { data: { [field]: 'x' } }), field).toMatch(new RegExp(field));
    }
  });

  it('refuses impersonation for everyone and ownership at creation', () => {
    expect(guard('/admin/impersonate-user', owner, member)).toMatch(/turned off/);
    expect(guard('/admin/create-user', owner, null, { data: { isOwner: true } })).toMatch(/transferring/);
    expect(guard('/admin/create-user', owner, null, { data: { name: 'x' } })).toBeNull();
  });

  it('does not restrict reading', () => {
    expect(guard('/admin/list-users', admin, null)).toBeNull();
    expect(guard('/admin/get-user', admin, owner)).toBeNull();
  });
});
