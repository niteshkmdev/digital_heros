import type { NextConfig } from 'next';
import { contentSecurityPolicy } from './src/lib/security/csp';

// Sent with every response. The S3 hosts in the policy are read when the app is built,
// so a bucket change needs a new build.
const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy(process.env, process.env.NODE_ENV === 'development') },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig: NextConfig = {
  // Cache Components: data is dynamic by default and cached only where we say so
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // the print engine reads the font files from public/fonts on the server; on Vercel they must be
  // packed into the functions that need them (D58)
  outputFileTracingIncludes: { '/api/v1/admin/outputs/**': ['./public/fonts/**/*'] },
  // pdfkit loads its own data files at run time, so it stays outside the bundle
  serverExternalPackages: ['pdfkit', 'svg-to-pdfkit', 'sharp'],
  experimental: {
    // forbidden() and unauthorized() for pages that need a role (section 04)
    authInterrupts: true,
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};

export default nextConfig;
