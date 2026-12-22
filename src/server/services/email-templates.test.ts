import { describe, expect, it } from 'vitest';
import { authEmail, type AuthEmailKind } from './email-templates';

const url = 'http://localhost:3000/reset-password?token=abc&x=1';

describe('authEmail', () => {
  it.each<AuthEmailKind>(['verify', 'reset', 'invite'])('%s email carries the link in html and text', (kind) => {
    const mail = authEmail(kind, 'Ananya', url);
    expect(mail.subject).toMatch(/PressHouse/);
    expect(mail.html).toContain('token=abc&amp;x=1'); // the ampersand is escaped inside the attribute
    expect(mail.text).toContain(url);
    expect(mail.text).toContain('Hi Ananya,');
  });

  it('escapes a name that contains markup', () => {
    const mail = authEmail('verify', '<script>alert(1)</script>', url);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
  });

  it('falls back to a plain greeting without a name', () => {
    expect(authEmail('reset', '  ', url).text).toContain('Hi there,');
  });
});
