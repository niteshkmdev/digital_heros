import { checkUpload, type FilePurpose } from './files';

/**
 * Browser side of an upload (D34): ask the API for a signed link, send the file straight to
 * S3 (it never passes through our API), then ask the API to confirm it. Screens call
 * `uploadFile()` and get back the saved file or a message fit to show the customer.
 */
export type UploadedFile = {
  id: string;
  purpose: FilePurpose;
  status: 'pending' | 'ready' | 'rejected';
  name: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

export class UploadError extends Error {
  constructor(
    message: string,
    public readonly code = 'upload_failed',
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

type Envelope<T> = { data: T } | { error: { code: string; message: string } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch {
    throw new UploadError('We could not reach the server. Check your connection and try again.', 'network');
  }
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (body && 'data' in body) return body.data;
  throw new UploadError(
    body && 'error' in body ? body.error.message : 'Something went wrong. Try again.',
    body && 'error' in body ? body.error.code : 'unknown',
  );
}

/** PUT with XMLHttpRequest, because fetch cannot report upload progress. */
function putToStorage(url: string, headers: Record<string, string>, file: File, onProgress?: (fraction: number) => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError('The upload did not finish. Try again.', 'storage_error')));
    xhr.onerror = () => reject(new UploadError('The upload was interrupted. Check your connection and try again.', 'network'));
    xhr.onabort = () => reject(new UploadError('Upload cancelled.', 'aborted'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export async function uploadFile(
  file: File,
  purpose: FilePurpose,
  opts: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<UploadedFile> {
  // quick answer before anything is sent; the server runs the same checks again
  const check = checkUpload(purpose, file.name, file.type, file.size);
  if (!check.ok) throw new UploadError(check.message, 'invalid_file');

  const started = await api<{ file: UploadedFile; upload: { url: string; headers: Record<string, string> } }>('/api/v1/files', {
    method: 'POST',
    body: JSON.stringify({ purpose, fileName: file.name, mimeType: file.type, sizeBytes: file.size }),
  });

  try {
    await putToStorage(started.upload.url, started.upload.headers, file, opts.onProgress, opts.signal);
    return await api<UploadedFile>(`/api/v1/files/${started.file.id}/confirm`, { method: 'POST' });
  } catch (error) {
    // leave nothing half-finished behind (a rejected file is already gone on the server)
    if (!(error instanceof UploadError && error.code === 'file_rejected')) {
      void fetch(`/api/v1/files/${started.file.id}`, { method: 'DELETE' }).catch(() => undefined);
    }
    throw error;
  }
}

/** Asks for a short-lived link to a file and returns it. Open it or set it as an image source. */
export async function fileLink(fileId: string, disposition: 'inline' | 'attachment' = 'attachment'): Promise<string> {
  const out = await api<{ url: string }>(`/api/v1/files/${fileId}/download?disposition=${disposition}`);
  return out.url;
}
