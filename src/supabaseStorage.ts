import { requireSupabase } from './supabase';

const envBuckets = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const SUPABASE_BUCKETS = {
  references: envBuckets.VITE_SUPABASE_REFERENCES_BUCKET || 'brief-references',
  deliverables: envBuckets.VITE_SUPABASE_DELIVERABLES_BUCKET || 'deliverables',
  paymentProofs: envBuckets.VITE_SUPABASE_PAYMENT_PROOFS_BUCKET || 'payment-proofs',
  blogMedia: envBuckets.VITE_SUPABASE_BLOG_MEDIA_BUCKET || 'blog-media',
} as const;

export function resolveStorageLocation(
  storagePath: string,
  defaultBucket: string
): { bucket: string; path: string } {
  const cleaned = storagePath.trim().replace(/^\/+/, '');
  const knownBuckets = [
    SUPABASE_BUCKETS.references,
    SUPABASE_BUCKETS.deliverables,
    SUPABASE_BUCKETS.paymentProofs,
    SUPABASE_BUCKETS.blogMedia,
    'brief-references',
    'deliverables',
    'payment-proofs',
    'blog-media',
  ];
  for (const bucket of knownBuckets) {
    if (cleaned.startsWith(`${bucket}/`)) {
      return { bucket, path: cleaned.slice(bucket.length + 1) };
    }
  }
  return { bucket: defaultBucket, path: cleaned };
}

/** Uploads files into private Supabase Storage buckets; metadata must be written separately. */
export async function uploadPrivateFile(bucket: string, path: string, file: File) {
  const client = requireSupabase();
  const { error } = await client.storage.from(bucket).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw error;
  return { bucket, path, sizeBytes: file.size, contentType: file.type || 'application/octet-stream' };
}
export async function createPrivateDownloadUrl(bucket: string, path: string, expiresIn = 300) {
  const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
export async function removePrivateFile(bucket: string, path: string) {
  const { error } = await requireSupabase().storage.from(bucket).remove([path]);
  if (error) throw error;
}

export async function uploadPublicBlogImage(
  path: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{
  bucket: string;
  path: string;
  publicUrl: string;
  sizeBytes: number;
  contentType: string;
}> {
  const client = requireSupabase();
  const bucket = SUPABASE_BUCKETS.blogMedia;
  const contentType = file.type || 'application/octet-stream';
  onProgress?.(20);
  const { error } = await client.storage.from(bucket).upload(path, file, {
    contentType,
    upsert: false,
    cacheControl: '3600',
  });
  if (error) throw error;
  onProgress?.(80);
  const { data } = client.storage.from(bucket).getPublicUrl(path);
  const publicUrl = data?.publicUrl || '';
  if (!publicUrl) {
    throw new Error('Image uploaded, but public URL could not be resolved.');
  }
  onProgress?.(100);
  return {
    bucket,
    path,
    publicUrl,
    sizeBytes: file.size,
    contentType,
  };
}

export function extractBlogMediaObjectPath(
  urlOrPath: string,
  bucket: string = SUPABASE_BUCKETS.blogMedia
): string {
  const trimmed = (urlOrPath || '').trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    const cleaned = trimmed.replace(/^\/+/, '');
    if (cleaned.startsWith(`${bucket}/`)) return cleaned.slice(bucket.length + 1);
    return cleaned;
  }
  try {
    const parsed = new URL(trimmed);
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return '';
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length)).replace(/^\/+/, '');
  } catch {
    return '';
  }
}

export async function removePublicBlogImage(
  urlOrPath: string,
  bucket: string = SUPABASE_BUCKETS.blogMedia
): Promise<boolean> {
  const objectPath = extractBlogMediaObjectPath(urlOrPath, bucket);
  if (!objectPath) return false;
  const { error } = await requireSupabase().storage.from(bucket).remove([objectPath]);
  if (error) throw error;
  return true;
}
