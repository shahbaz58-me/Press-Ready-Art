import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { DownloadAuthorizationError, authorizeFinalFileDownload } from './downloadBroker.js';

const PROJECT_ID = 'round-benefit-5zp2g';
const DATABASE_ID = 'ai-studio-7913c6fb-2aa9-4386-acf7-210eb4b17b26';
const BUCKET = 'round-benefit-5zp2g.firebasestorage.app';
const REGION = 'asia-southeast1';
const URL_TTL_MS = 2 * 60 * 1000;

const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
const db = getFirestore(app, DATABASE_ID);
const bucket = getStorage(app).bucket(BUCKET);

export const getFinalFileDownloadUrl = onCall({
  region: REGION,
  maxInstances: 10,
  enforceAppCheck: false,
}, async (request) => {
  try {
    const deliverable = await authorizeFinalFileDownload(
      db,
      request.auth ? {
        uid: request.auth.uid,
        email: typeof request.auth.token.email === 'string' ? request.auth.token.email : undefined,
        emailVerified: request.auth.token.email_verified === true,
        claims: request.auth.token,
      } : null,
      String(request.data?.briefId || ''),
      String(request.data?.fileId || '')
    );
    const expiresAt = Date.now() + URL_TTL_MS;
    const safeName = deliverable.fileName.replace(/[\r\n"\\]/g, '_').slice(0, 180);
    const [url] = await bucket.file(deliverable.storagePath).getSignedUrl({
      action: 'read',
      version: 'v4',
      expires: expiresAt,
      responseDisposition: `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      responseType: deliverable.contentType,
      queryParams: { 'response-cache-control': 'private, no-store, max-age=0' },
    });
    return { url, expiresAt };
  } catch (error) {
    if (error instanceof DownloadAuthorizationError) {
      throw new HttpsError(error.code, error.message);
    }
    console.error('Final-file authorization failed.', error);
    throw new HttpsError('internal', 'Unable to authorize this download.');
  }
});

