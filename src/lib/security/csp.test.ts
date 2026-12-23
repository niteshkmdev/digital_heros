import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, storageOrigins } from './csp';

describe('content security policy', () => {
  it('allows both AWS link styles for the bucket', () => {
    expect(storageOrigins({ S3_REGION: 'ap-south-1', S3_BUCKET: 'media' })).toEqual([
      'https://s3.ap-south-1.amazonaws.com',
      'https://media.s3.ap-south-1.amazonaws.com',
    ]);
  });
  it('uses only the endpoint for a compatible server', () => {
    expect(storageOrigins({ S3_ENDPOINT: 'http://localhost:9000/x', S3_REGION: 'us-east-1' })).toEqual(['http://localhost:9000']);
  });
  it('allows eval only in development', () => {
    expect(contentSecurityPolicy({})).not.toContain('unsafe-eval');
    expect(contentSecurityPolicy({}, true)).toContain('unsafe-eval');
  });
});
