import { createHash } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const projectId = process.env.GCLOUD_PROJECT || 'round-benefit-5zp2g';
const databaseId = 'ai-studio-7913c6fb-2aa9-4386-acf7-210eb4b17b26';
const bucketName = 'round-benefit-5zp2g.firebasestorage.app';
const apply = process.argv.includes('--apply');
const app = getApps()[0] || initializeApp({ projectId, storageBucket: bucketName });
const db = getFirestore(app, databaseId);
const bucket = getStorage(app).bucket(bucketName);

type Candidate = { ref: FirebaseFirestore.DocumentReference; field: string; url: string; purpose: 'deliverable' | 'brief-final-url' };
const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 16);

function tokenUrl(url: string): { path: string; token: string } | null {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    const token = parsed.searchParams.get('token');
    if (parsed.hostname !== 'firebasestorage.googleapis.com' || !match || match[1] !== bucketName || !token) return null;
    return { path: decodeURIComponent(match[2]), token };
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const snapshots = await db.collectionGroup('files').get();
  const briefSnapshots = await db.collection('briefs').get();
  const candidates: Candidate[] = [];
  let otherFileUrlsPreserved = 0;
  for (const snapshot of snapshots.docs) {
    const data = snapshot.data();
    if (typeof data.downloadUrl !== 'string' || !data.downloadUrl) continue;
    const storagePath = typeof data.storagePath === 'string' ? data.storagePath : '';
    const isFinalDeliverable = data.category === 'deliverable' &&
      /^briefs\/[^/]+\/[^/]+\/deliverables\/(?!proof_)[^/]+$/.test(storagePath);
    if (isFinalDeliverable) candidates.push({ ref: snapshot.ref, field: 'downloadUrl', url: data.downloadUrl, purpose: 'deliverable' });
    else otherFileUrlsPreserved += 1;
  }
  for (const snapshot of briefSnapshots.docs) {
    const data = snapshot.data();
    for (const field of ['finalFileUrl', 'finalFilesUrl']) {
      if (typeof data[field] === 'string' && data[field]) candidates.push({ ref: snapshot.ref, field, url: data[field] as string, purpose: 'brief-final-url' });
    }
  }

  const paths = new Map<string, Set<string>>();
  const revocable: Candidate[] = [];
  const manual: Candidate[] = [];
  for (const candidate of candidates) {
    const parsed = tokenUrl(candidate.url);
    if (!parsed) { manual.push(candidate); continue; }
    const [metadata] = await bucket.file(parsed.path).getMetadata().catch(() => [null]);
    const tokens = String(metadata?.metadata?.firebaseStorageDownloadTokens || '').split(',').filter(Boolean);
    if (!tokens.includes(parsed.token)) { manual.push(candidate); continue; }
    revocable.push(candidate);
    const tokenSet = paths.get(parsed.path) || new Set<string>();
    tokenSet.add(parsed.token);
    paths.set(parsed.path, tokenSet);
  }

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    databaseId,
    bucket: bucketName,
    recordsWithDownloadUrls: candidates.length,
    otherFileDownloadUrlsPreserved: otherFileUrlsPreserved,
    revocableFirebaseTokenUrls: revocable.length,
    uniqueObjectsToRevoke: paths.size,
    needsManualReview: manual.map(({ ref, field, url }) => ({ document: ref.path, field, urlHash: hash(url) })),
    revocations: [...paths.keys()].map((path) => ({ storagePath: path, tokenUrlCount: revocable.filter((item) => tokenUrl(item.url)?.path === path).length })),
  }, null, 2));

  if (!apply) return;
  for (const [path, tokens] of paths) {
    const object = bucket.file(path);
    const [before] = await object.getMetadata();
    const metadata = { ...(before.metadata || {}) };
    delete metadata.firebaseStorageDownloadTokens;
    await object.setMetadata({ metadata });
    const [after] = await object.getMetadata();
    const remaining = String(after.metadata?.firebaseStorageDownloadTokens || '').split(',').filter(Boolean);
    if (remaining.length) throw new Error(`Token revocation verification failed for ${path}`);
    const matchingDocs = revocable.filter((candidate) => tokenUrl(candidate.url)?.path === path);
    for (const candidate of matchingDocs) {
      await candidate.ref.update({
        [candidate.field]: '',
        legacyDownloadUrlHash: hash(candidate.url),
        legacyDownloadUrlRevokedAt: FieldValue.serverTimestamp(),
      });
    }
  }
  console.log('Revocation and Firestore cleanup completed. Storage objects were preserved.');
}

main().catch((error: unknown) => {
  console.error('Legacy token audit/revocation failed.', error);
  process.exitCode = 1;
});

