import 'server-only';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '@/server/env';

/**
 * Thin wrapper over S3 (D33). The rest of the app never touches the SDK, so swapping the
 * local RustFS server for AWS is a change of environment variables only.
 *
 * Browsers upload and download with signed links made here; the file bytes never pass
 * through our API. Server code that makes files itself (proofs, invoices, print outputs)
 * uses `putObject`.
 */
let cached: { client: S3Client; bucket: string } | undefined;

function s3() {
  if (cached) return cached;
  const e = env(['S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_ENDPOINT']);
  cached = {
    bucket: e.S3_BUCKET,
    client: new S3Client({
      region: e.S3_REGION,
      credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
      // a custom endpoint means an S3-compatible server, which wants bucket-in-path URLs;
      // real AWS (no endpoint) uses its own default addressing
      ...(e.S3_ENDPOINT ? { endpoint: e.S3_ENDPOINT, forcePathStyle: true } : {}),
      // newer SDKs add checksum headers to signed URLs unless told not to; a browser PUT
      // cannot send them, so only compute checksums where S3 requires one
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    }),
  };
  return cached;
}

export type ObjectHead = { sizeBytes: number; contentType: string | undefined; etag: string | undefined };

/** Signed link the browser PUTs the file to. Content type and exact length are part of the signature. */
export async function presignUpload(
  key: string,
  contentType: string,
  sizeBytes: number,
  expiresInSeconds: number,
): Promise<{ url: string; headers: Record<string, string> }> {
  const { client, bucket } = s3();
  const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes }), {
    expiresIn: expiresInSeconds,
    signableHeaders: new Set(['content-type', 'content-length']),
  });
  // the browser sets Content-Length itself; Content-Type must match what was signed
  return { url, headers: { 'content-type': contentType } };
}

/** Signed link for reading a private object. `disposition` decides whether the browser shows or saves it. */
export async function presignDownload(
  key: string,
  opts: { fileName: string; disposition: 'inline' | 'attachment'; contentType: string; expiresInSeconds: number },
) {
  const { client, bucket } = s3();
  // quotes and control characters would break the header; our slugs never contain them, but names come from rows
  const safeName = opts.fileName.replace(/[^\w.\-]+/g, '_');
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `${opts.disposition}; filename="${safeName}"`,
      ResponseContentType: opts.contentType,
    }),
    { expiresIn: opts.expiresInSeconds },
  );
}

/** Size and type of an uploaded object, or null when it is not there (never uploaded or already removed). */
export async function headObject(key: string): Promise<ObjectHead | null> {
  const { client, bucket } = s3();
  try {
    const out = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { sizeBytes: out.ContentLength ?? 0, contentType: out.ContentType, etag: out.ETag?.replaceAll('"', '') };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** Reads part of an object (to check its first bytes without downloading all of it). */
export async function readObject(key: string, range?: { start: number; end: number }): Promise<Uint8Array> {
  const { client, bucket } = s3();
  const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, ...(range && { Range: `bytes=${range.start}-${range.end}` }) }));
  if (!out.Body) return new Uint8Array();
  return out.Body.transformToByteArray();
}

/** Server-side upload, for files our own code makes. */
export async function putObject(key: string, body: Uint8Array | string, contentType: string) {
  const { client, bucket } = s3();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

/** Deleting something that is not there is not an error. */
export async function deleteObject(key: string) {
  const { client, bucket } = s3();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

/**
 * Makes the bucket if missing and sets the CORS rules the browser needs to PUT to it.
 * Used by `npm run s3:setup`; safe to run again, and works on AWS too.
 */
export async function ensureBucket(allowedOrigins: string[]): Promise<{ created: boolean; cors: 'set' | 'unsupported' }> {
  const { client, bucket } = s3();
  let created = false;
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    if (!isNotFound(error)) throw error;
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    created = true;
  }
  try {
    await client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            { AllowedOrigins: allowedOrigins, AllowedMethods: ['PUT', 'GET', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 3000 },
          ],
        },
      }),
    );
    return { created, cors: 'set' };
  } catch (error) {
    // some S3-compatible servers set CORS from their own settings instead
    if (error instanceof S3ServiceException && (error.name === 'NotImplemented' || error.$metadata.httpStatusCode === 501))
      return { created, cors: 'unsupported' };
    throw error;
  }
}

function isNotFound(error: unknown) {
  return (
    error instanceof S3ServiceException &&
    (error.name === 'NotFound' || error.name === 'NoSuchKey' || error.name === 'NoSuchBucket' || error.$metadata.httpStatusCode === 404)
  );
}
