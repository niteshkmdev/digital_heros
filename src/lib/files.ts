/**
 * File rules shared by the server (which enforces them) and the browser (which uses
 * them only to give an early, friendly answer). The server never trusts the browser's copy.
 *
 * One row per purpose says what may be uploaded, how big it may be and who may fetch it
 * (D35). The content type is chosen here from the extension, not taken from the browser,
 * because browsers disagree on types like `.ai` and `.csv` (D36).
 */

const MB = 1024 * 1024;

export const EXTENSIONS = {
  pdf: { mime: 'application/pdf', accepts: ['application/pdf'] },
  // Illustrator files are PDF-compatible or PostScript; browsers report all of these
  ai: { mime: 'application/illustrator', accepts: ['application/illustrator', 'application/postscript', 'application/pdf', 'application/octet-stream', ''] },
  svg: { mime: 'image/svg+xml', accepts: ['image/svg+xml'] },
  png: { mime: 'image/png', accepts: ['image/png'] },
  jpg: { mime: 'image/jpeg', accepts: ['image/jpeg'] },
  webp: { mime: 'image/webp', accepts: ['image/webp'] },
  // Excel on Windows reports CSV as vnd.ms-excel
  csv: { mime: 'text/csv', accepts: ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain', ''] },
} as const;

export type FileExtension = keyof typeof EXTENSIONS;

/** Who may fetch a file: its owner or an admin; any signed-in user; or admins with the download permission. */
export type DownloadRule = 'owner' | 'signedIn' | 'admin';
/** Who may start an upload through the public route. `server` purposes are created by our own code only. */
export type UploadRule = 'signedIn' | 'admin' | 'server';

export type FilePolicy = {
  label: string;
  types: readonly FileExtension[];
  maxBytes: number;
  upload: UploadRule;
  download: DownloadRule;
};

export const FILE_POLICY = {
  artwork: { label: 'Artwork', types: ['pdf', 'ai', 'svg', 'png', 'jpg'], maxBytes: 50 * MB, upload: 'signedIn', download: 'owner' },
  logo: { label: 'Logo', types: ['svg', 'png', 'jpg', 'webp'], maxBytes: 10 * MB, upload: 'signedIn', download: 'owner' },
  csv: { label: 'Data file', types: ['csv'], maxBytes: 5 * MB, upload: 'signedIn', download: 'owner' },
  avatar: { label: 'Profile photo', types: ['png', 'jpg', 'webp'], maxBytes: 2 * MB, upload: 'signedIn', download: 'owner' },
  template_background: { label: 'Template background', types: ['svg', 'png', 'jpg', 'webp'], maxBytes: 10 * MB, upload: 'admin', download: 'signedIn' },
  // made by the system (automatic proofs) or uploaded by staff, then handed to the customer (section 10)
  proof: { label: 'Proof', types: ['pdf', 'png', 'jpg'], maxBytes: 50 * MB, upload: 'admin', download: 'owner' },
  invoice: { label: 'Invoice', types: ['pdf'], maxBytes: 10 * MB, upload: 'server', download: 'owner' },
  // production files: customers never receive these (PRD)
  output: { label: 'Production file', types: ['pdf', 'png', 'svg'], maxBytes: 100 * MB, upload: 'server', download: 'admin' },
} as const satisfies Record<string, FilePolicy>;

export type FilePurpose = keyof typeof FILE_POLICY;
export const FILE_PURPOSES = Object.keys(FILE_POLICY) as [FilePurpose, ...FilePurpose[]];

/** Purposes a browser may start an upload for. */
export const UPLOADABLE_PURPOSES = FILE_PURPOSES.filter((p) => FILE_POLICY[p].upload !== 'server') as [FilePurpose, ...FilePurpose[]];

/** Pending files one user may have open at a time; stops someone filling the bucket with unconfirmed uploads. */
export const MAX_PENDING_PER_USER = 25;
/** How long a signed upload or download link works. */
export const UPLOAD_URL_SECONDS = 15 * 60;
export const DOWNLOAD_URL_SECONDS = 5 * 60;
/** Unconfirmed uploads older than this are removed. */
export const PENDING_MAX_AGE_HOURS = 24;

/** `.jpeg` and `.jpg` are the same thing; everything else maps to itself. */
export function extensionOf(fileName: string): FileExtension | null {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return null;
  const raw = fileName.slice(dot + 1).toLowerCase();
  const ext = raw === 'jpeg' ? 'jpg' : raw;
  return ext in EXTENSIONS ? (ext as FileExtension) : null;
}

/**
 * Lowercase, accents removed, safe characters only (decided in 01).
 * "Café Logo (final).PNG" becomes "cafe-logo-final". The extension is handled separately.
 */
export function slugifyName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  const slug = base
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || 'file';
}

export type UploadCheck = { ok: true; ext: FileExtension; mime: string } | { ok: false; message: string };

/** The same checks the server runs before it signs anything; the browser calls this first for quick feedback. */
export function checkUpload(purpose: FilePurpose, fileName: string, declaredMime: string, sizeBytes: number): UploadCheck {
  const policy: FilePolicy = FILE_POLICY[purpose];
  const ext = extensionOf(fileName);
  if (!ext || !policy.types.includes(ext)) {
    return { ok: false, message: `${policy.label} files must be ${formatTypes(policy.types)}.` };
  }
  const accepts: readonly string[] = EXTENSIONS[ext].accepts;
  if (!accepts.includes(declaredMime.toLowerCase())) {
    return { ok: false, message: `That file does not look like a .${ext} file.` };
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) return { ok: false, message: 'That file is empty.' };
  if (sizeBytes > svgAwareLimit(ext, policy.maxBytes)) {
    return { ok: false, message: `${policy.label} files can be up to ${formatBytes(svgAwareLimit(ext, policy.maxBytes))}.` };
  }
  return { ok: true, ext, mime: EXTENSIONS[ext].mime };
}

/** SVG is read whole to scan it for scripts, so it gets a lower cap whatever the purpose allows. */
export const SVG_MAX_BYTES = 10 * MB;
const svgAwareLimit = (ext: FileExtension, max: number) => (ext === 'svg' ? Math.min(max, SVG_MAX_BYTES) : max);
export { svgAwareLimit };

export function formatTypes(types: readonly string[]): string {
  const list = types.map((t) => `.${t}`);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : (list[0] ?? '');
}

export function formatBytes(bytes: number): string {
  return bytes >= MB ? `${Math.round(bytes / MB)} MB` : `${Math.round(bytes / 1024)} KB`;
}
