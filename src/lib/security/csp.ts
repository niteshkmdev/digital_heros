/**
 * Content Security Policy (section 15). Allows this site, the S3 bucket (uploads, proofs,
 * artwork) and Razorpay checkout; everything else is blocked.
 *
 * No nonce: a nonce forces every page to render per request, which conflicts with Cache
 * Components. So inline scripts stay allowed (Next.js writes its own), and the policy's job
 * is to stop scripts and data going to unknown hosts, framing and plugin content.
 */
type CspEnv = Partial<Record<string, string>>;

/** Where signed S3 links point. A custom endpoint means local RustFS or another compatible server. */
export function storageOrigins({ S3_ENDPOINT, S3_REGION, S3_BUCKET }: CspEnv): string[] {
  if (S3_ENDPOINT) return [new URL(S3_ENDPOINT).origin];
  if (!S3_REGION) return [];
  const regional = `https://s3.${S3_REGION}.amazonaws.com`;
  // AWS uses bucket-in-host links, or bucket-in-path when the bucket name has dots
  return S3_BUCKET ? [regional, `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com`] : [regional];
}

export function contentSecurityPolicy(env: CspEnv, dev = false): string {
  const s3 = storageOrigins(env);
  const razorpay = 'https://*.razorpay.com';
  const rules: Record<string, string[]> = {
    'default-src': ["'self'"],
    // dev mode needs eval for hot reload
    'script-src': ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), 'https://checkout.razorpay.com'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...s3, razorpay],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...s3, razorpay, ...(dev ? ['ws:'] : [])],
    'frame-src': [razorpay],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(rules)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
