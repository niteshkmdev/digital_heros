import { describe, expect, it } from 'vitest';
import { authErrorMessage, safeNext } from './shared';

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/account')).toBe('/account');
    expect(safeNext('/account/orders?page=2')).toBe('/account/orders?page=2');
  });

  it('refuses anything that could leave the site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', 'account', '', null, undefined]) {
      expect(safeNext(bad), String(bad)).toBeNull();
    }
  });
});

describe('authErrorMessage', () => {
  it('speaks plainly and does not reveal which half of a login was wrong', () => {
    expect(authErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe('That email and password do not match an account.');
  });
  it('explains rate limits and disabled accounts', () => {
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many/);
    expect(authErrorMessage({ code: 'BANNED_USER' })).toMatch(/disabled/);
  });
});
