import { describe, expect, it } from 'vitest';
import { env, EnvError } from './env';

describe('env', () => {
  it('returns only the requested variables, parsed', () => {
    const out = env(['SMTP_PORT', 'S3_BUCKET'], { SMTP_PORT: '587', S3_BUCKET: 'presshouse-files', DATABASE_URL: 'ignored' });
    expect(out).toEqual({ SMTP_PORT: 587, S3_BUCKET: 'presshouse-files' });
  });

  it('names every missing or invalid variable', () => {
    try {
      env(['DATABASE_URL', 'BETTER_AUTH_SECRET', 'SEED_ADMIN_EMAIL'], { DATABASE_URL: '', BETTER_AUTH_SECRET: 'short', SEED_ADMIN_EMAIL: 'not-an-email' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const message = (e as Error).message;
      expect(message).toContain('DATABASE_URL is missing');
      expect(message).toContain('BETTER_AUTH_SECRET must be at least 32 characters');
      expect(message).toContain('SEED_ADMIN_EMAIL');
      // values are never echoed back
      expect(message).not.toContain('short');
    }
  });

  it('allows an empty S3 endpoint for AWS', () => {
    expect(env(['S3_ENDPOINT'], { S3_ENDPOINT: '' })).toEqual({ S3_ENDPOINT: '' });
  });
});
