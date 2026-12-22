/**
 * One-time (and safe to repeat) bucket setup: creates the bucket if missing and sets the CORS
 * rules the browser needs to upload straight to it. Works for the local RustFS server and AWS.
 *   npm run s3:setup
 */
import { env } from '@/server/env';
import { ensureBucket } from '@/server/services/storage';

const { NEXT_PUBLIC_APP_URL, S3_BUCKET } = env(['NEXT_PUBLIC_APP_URL', 'S3_BUCKET']);
// the page that uploads is served from the app's own origin; localhost and 127.0.0.1 both count in development
const origins = new Set([new URL(NEXT_PUBLIC_APP_URL).origin]);
if (/localhost|127\.0\.0\.1/.test(NEXT_PUBLIC_APP_URL)) {
  origins.add('http://localhost:3000');
  origins.add('http://127.0.0.1:3000');
}

async function main() {
  const result = await ensureBucket([...origins]);
  console.log(`Bucket "${S3_BUCKET}": ${result.created ? 'created' : 'already there'}.`);
  console.log(
    result.cors === 'set' ? `CORS set for ${[...origins].join(', ')}.` : 'This server does not take CORS rules over the API; set them in its own settings.',
  );
}

main().catch((error) => {
  console.error('Bucket setup failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
