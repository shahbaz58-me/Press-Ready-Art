/**
 * Static security regression checks for rules deployed to the named Firestore DB.
 * These are executable source checks, not Firebase Emulator authorization tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const firestoreRules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));

test('Firestore deployment targets only the unified named database', () => {
  assert.deepEqual(
    firebaseConfig.firestore.map((target: { database: string }) => target.database),
    ['ai-studio-7913c6fb-2aa9-4386-acf7-210eb4b17b26']
  );
});

test('anonymous order tracking reads are denied', () => {
  const trackingRule = firestoreRules.match(/match \/orderTracking\/\{trackingToken\} \{([\s\S]*?)\n    \}/)?.[1];
  assert.ok(trackingRule, 'orderTracking has an explicit rule');
  assert.match(trackingRule, /allow get: if isAdmin\(\)/);
  assert.doesNotMatch(trackingRule, /allow get: if isValidTrackingToken\(trackingToken\)/);
});

test('deliverable metadata requires both server-controlled payment and acceptance state', () => {
  const unlockRule = firestoreRules.match(/function isBriefDeliverableUnlocked\(briefId\) \{([\s\S]*?)\n    \}/)?.[1];
  assert.ok(unlockRule, 'deliverable unlock helper exists');
  assert.match(unlockRule, /brief\.paymentVerified == true/);
  assert.match(unlockRule, /brief\.paymentStatus == 'paid' \|\| brief\.paymentStatus == 'Paid'/);
  assert.match(unlockRule, /brief\.acceptanceStatus == 'accepted'/);
  assert.doesNotMatch(unlockRule, /brief\.status == 'Files Delivered'/);
});

test('Storage deliverable objects do not allow client owner reads', () => {
  const deliverableRule = storageRules.match(
    /match \/briefs\/\{clientUid\}\/\{briefId\}\/deliverables\/\{fileName\} \{([\s\S]*?)\n    \}/
  )?.[1];
  assert.ok(deliverableRule, 'deliverable path has an explicit rule');
  assert.match(deliverableRule, /allow read: if isAdmin\(\);/);
  assert.doesNotMatch(deliverableRule, /request\.auth\.uid == clientUid/);
});

test('client brief queries include authenticated UID and verified email ownership filters', () => {
  const clientSource = fs.readFileSync(path.join(root, 'src/portal.ts'), 'utf8');
  assert.match(clientSource, /where\('clientUid', '==', currentUser\.uid\)[\s\S]{0,120}where\('clientEmail', '==', currentUser\.email\)/);
  assert.match(clientSource, /where\('clientUid', '==', user\.uid\)[\s\S]{0,120}where\('clientEmail', '==', user\.email\)/);
});

test('client brief reads reject parent documents containing bearer delivery URLs', () => {
  assert.match(firestoreRules, /function isSafeBriefParent\(data\)/);
  assert.match(firestoreRules, /existing\(\)\.clientUid == request\.auth\.uid && isSafeBriefParent\(existing\(\)\)/);
  assert.match(firestoreRules, /resource\.data\.clientUid == request\.auth\.uid && isSafeBriefParent\(resource\.data\)/);
});

test('admin uploads do not persist Firebase download tokens for deliverables', () => {
  const adminSource = fs.readFileSync(path.join(root, 'src/admin.ts'), 'utf8');
  const uploadHandler = adminSource.match(/\/\/ Upload Deliverable([\s\S]*?)\/\/ Upload Watermarked Proof Preview Image/)?.[1] || adminSource;
  assert.match(uploadHandler, /downloadUrl: ''/);
  assert.doesNotMatch(uploadHandler, /getDownloadURL\(fileRef\)/);
});

