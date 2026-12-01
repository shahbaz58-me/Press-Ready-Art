import { requireSupabase } from './supabase';

const envBuckets = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const SUPABASE_BUCKETS = {
  references: envBuckets.VITE_SUPABASE_REFERENCES_BUCKET || 'brief-references',
  deliverables: envBuckets.VITE_SUPABASE_DELIVERABLES_BUCKET || 'deliverables',
  paymentProofs: envBuckets.VITE_SUPABASE_PAYMENT_PROOFS_BUCKET || 'payment-proofs',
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
    'brief-references',
    'deliverables',
    'payment-proofs',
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
