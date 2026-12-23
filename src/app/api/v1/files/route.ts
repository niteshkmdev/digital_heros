import { LIMITS } from '@/server/api/rate-limit';
import { z } from 'zod';
import { UPLOADABLE_PURPOSES } from '@/lib/files';
import { created, handler } from '@/server/api/handler';
import { createUpload } from '@/server/services/files';

const Body = z.object({
  purpose: z.enum(UPLOADABLE_PURPOSES),
  fileName: z.string().trim().min(1, 'Choose a file.').max(255),
  // size and type are what the browser says; the server checks them now and the real object again at confirm
  mimeType: z.string().max(127).default(''),
  sizeBytes: z.number().int().positive('That file is empty.'),
});

// POST /api/v1/files: check the request, record a pending file, return a signed link to PUT it to
export const POST = handler({ limit: LIMITS.upload, auth: 'user', body: Body }, async ({ body, user }) => created(await createUpload(user, body)));
