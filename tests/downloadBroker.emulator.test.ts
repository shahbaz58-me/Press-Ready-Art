import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import { authorizeFinalFileDownload, DownloadAuthorizationError, type BrokerFirestore } from '../functions/src/downloadBroker.js';

const projectId = 'demo-pressready';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let env: RulesTestEnvironment;

function backendFirestore(firestore: ReturnType<typeof getFirestore>): BrokerFirestore {
  return {
    doc(documentPath) {
      return {
        async get() {
          const snapshot = await getDoc(doc(firestore, documentPath));
          return { exists: snapshot.exists(), data: () => snapshot.data() as Record<string, unknown> | undefined };
        },
      };
    },
  };
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8') },
  });
});

after(async () => {
  await env?.cleanup();
});

test('server-side broker rejects unauthorized states and returns only the owned deliverable path after release', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const db = backendFirestore(firestore);
    await Promise.all([
      setDoc(doc(firestore, 'briefs/unpaid'), { clientUid: 'owner', clientEmail: 'owner@example.com', status: 'Order Completed', acceptanceStatus: 'accepted' }),
      setDoc(doc(firestore, 'briefs/unaccepted'), { clientUid: 'owner', clientEmail: 'owner@example.com', status: 'Order Delivered', paymentVerified: true }),
      setDoc(doc(firestore, 'briefs/released'), { clientUid: 'owner', clientEmail: 'owner@example.com', status: 'Order Completed', paymentVerified: true, acceptedAt: serverTimestamp() }),
      setDoc(doc(firestore, 'briefs/wrong-owner'), { clientUid: 'victim', clientEmail: 'victim@example.com', status: 'Order Completed', paymentVerified: true, acceptanceStatus: 'accepted' }),
      setDoc(doc(firestore, 'briefs/legacy-token'), { clientUid: 'owner', clientEmail: 'owner@example.com', status: 'Order Completed', paymentVerified: true, acceptanceStatus: 'accepted' }),
      setDoc(doc(firestore, 'briefs/admin-preview'), { clientUid: 'owner', clientEmail: 'owner@example.com', status: 'Order Delivered' }),
    ]);
    await Promise.all(['unpaid', 'unaccepted', 'released', 'wrong-owner', 'legacy-token', 'admin-preview'].map((briefId) =>
      setDoc(doc(firestore, `briefs/${briefId}/files/file`), {
        category: 'deliverable',
        clientUid: briefId === 'wrong-owner' ? 'victim' : 'owner',
        name: 'final.zip',
        contentType: 'application/zip',
        storagePath: `briefs/${briefId === 'wrong-owner' ? 'victim' : 'owner'}/${briefId}/deliverables/final.zip`,
        downloadUrl: briefId === 'legacy-token' ? 'https://firebasestorage.googleapis.com/v0/b/bucket/o/final.zip?alt=media&token=old-token' : '',
      })
    ));

    const client = { uid: 'owner', email: 'owner@example.com', emailVerified: true };
    await assert.rejects(
      authorizeFinalFileDownload(db, null, 'released', 'file'),
      (error: unknown) => error instanceof DownloadAuthorizationError && error.code === 'unauthenticated'
    );
    for (const briefId of ['unpaid', 'unaccepted']) {
      await assert.rejects(
        authorizeFinalFileDownload(db, client, briefId, 'file'),
        (error: unknown) => error instanceof DownloadAuthorizationError && error.code === 'permission-denied'
      );
    }
    await assert.rejects(
      authorizeFinalFileDownload(db, { uid: 'attacker', email: 'attacker@example.com', emailVerified: true }, 'wrong-owner', 'file'),
      (error: unknown) => error instanceof DownloadAuthorizationError && error.code === 'permission-denied'
    );
    await assert.rejects(
      authorizeFinalFileDownload(db, client, 'legacy-token', 'file'),
      (error: unknown) => error instanceof DownloadAuthorizationError && error.code === 'failed-precondition'
    );

    const allowed = await authorizeFinalFileDownload(db, client, 'released', 'file');
    assert.equal(allowed.storagePath, 'briefs/owner/released/deliverables/final.zip');
    assert.equal(allowed.fileName, 'final.zip');

    const adminAccess = await authorizeFinalFileDownload(db, {
      uid: 'studio-admin', email: 'admin@example.com', emailVerified: true, claims: { admin: true },
    }, 'admin-preview', 'file');
    assert.equal(adminAccess.storagePath, 'briefs/owner/admin-preview/deliverables/final.zip');
  });
});

