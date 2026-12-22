import { describe, expect, it } from 'vitest';
import { can, isAdmin, isRoleKey, ROLE_KEYS } from './access';

describe('access', () => {
  it('has exactly the two static roles', () => {
    expect(ROLE_KEYS.sort()).toEqual(['admin', 'member']);
    expect(isRoleKey('admin')).toBe(true);
    expect(isRoleKey('superuser')).toBe(false);
  });

  it('gives an admin the whole console and user management', () => {
    expect(can('admin', { dashboard: ['view'] })).toBe(true);
    expect(can('admin', { job: ['view', 'update', 'force', 'hold'], file: ['download'] })).toBe(true);
    expect(can('admin', { user: ['create', 'ban', 'set-role'] })).toBe(true);
    expect(can('admin', { order: ['refund'] })).toBe(true);
  });

  it('gives a member nothing from the console', () => {
    expect(can('member', { dashboard: ['view'] })).toBe(false);
    expect(can('member', { file: ['download'] })).toBe(false);
    expect(can('member', { user: ['list'] })).toBe(false);
  });

  it('gives unknown or missing roles nothing', () => {
    expect(can('root', { dashboard: ['view'] })).toBe(false);
    expect(can(null, { dashboard: ['view'] })).toBe(false);
    expect(can(undefined, { dashboard: ['view'] })).toBe(false);
  });

  it('requires every listed action, not just one', () => {
    expect(can('member', { dashboard: ['view'], job: ['view'] })).toBe(false);
  });

  it('knows who is an admin', () => {
    expect(isAdmin('admin')).toBe(true);
    expect(isAdmin('member')).toBe(false);
  });
});
