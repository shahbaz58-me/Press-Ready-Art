import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectId = 'demo-pressready';
const bucket = 'round-benefit-5zp2g.firebasestorage.app';
const brief = (patch: Record<string, unknown> = {}) => ({
  clientUid: 'owner',
  clientEmail: 'owner@example.com',
  title: 'Emulator fixture',
  description: 'Emulator fixture description',
  serviceCategory: 'Artwork',
  printMethod: 'Digital',
  specs: '',
  status: 'Order Delivered',
  lastUpdateSummary: 'fixture',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...patch,
});

let env: RulesTestEnvironment;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8') },
    storage: { rules: fs.readFileSync(path.join(root, 'storage.rules'), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'briefs/unpaid'), brief()),
      setDoc(doc(db, 'briefs/unaccepted'), brief({ paymentVerified: true })),
      setDoc(doc(db, 'briefs/released'), brief({ paymentVerified: true, acceptanceStatus: 'accepted', status: 'Order Completed' })),
      setDoc(doc(db, 'briefs/other-client'), brief({ clientUid: 'other', clientEmail: 'other@example.com', paymentVerified: true, acceptanceStatus: 'accepted', status: 'Order Completed' })),
      setDoc(doc(db, 'briefs/acceptance-transition'), brief({ paymentVerified: true })),
      setDoc(doc(db, 'briefs/admin-payment'), brief()),
      setDoc(doc(db, 'briefs/unpaid/files/file'), { clientUid: 'owner', category: 'deliverable', downloadUrl: '', storagePath: 'briefs/owner/unpaid/deliverables/final.zip' }),
      setDoc(doc(db, 'briefs/unaccepted/files/file'), { clientUid: 'owner', category: 'deliverable', downloadUrl: '', storagePath: 'briefs/owner/unaccepted/deliverables/final.zip' }),
      setDoc(doc(db, 'briefs/released/files/file'), { clientUid: 'owner', category: 'deliverable', downloadUrl: '', storagePath: 'briefs/owner/released/deliverables/final.zip' }),
      setDoc(doc(db, 'briefs/released/files/legacy'), { clientUid: 'owner', category: 'deliverable', downloadUrl: 'https://firebasestorage.googleapis.com/v0/b/bucket/o/file?alt=media&token=legacy', storagePath: 'briefs/owner/released/deliverables/legacy.zip' }),
      setDoc(doc(db, 'briefs/other-client/files/file'), { clientUid: 'other', category: 'deliverable', downloadUrl: '', storagePath: 'briefs/other/other-client/deliverables/final.zip' }),
      setDoc(doc(db, 'orderTracking/public-token'), { trackingToken: 'public-token', orderNumber: 'PRA-001' }),
    ]);
    await uploadBytes(ref(context.storage(`gs://${bucket}`), 'briefs/owner/released/deliverables/final.zip'), new Uint8Array([1, 2, 3]));
  });
});

after(async () => {
  await env?.cleanup();
});

test('unauthenticated Firestore and Storage requests cannot read tracking or deliverables', async () => {
  const guest = env.unauthenticatedContext();
  await assert.rejects(getDoc(doc(guest.firestore(), 'orderTracking/public-token')));
  await assert.rejects(getBytes(ref(guest.storage(`gs://${bucket}`), 'briefs/owner/released/deliverables/final.zip')));
});

test('wrong client cannot read another client brief or its delivery metadata', async () => {
  const wrongOwner = env.authenticatedContext('attacker', { email: 'attacker@example.com', email_verified: true });
  await assert.rejects(getDoc(doc(wrongOwner.firestore(), 'briefs/other-client')));
  await assert.rejects(getDoc(doc(wrongOwner.firestore(), 'briefs/other-client/files/file')));
});

test('client cannot write payment verification or admin payment link fields', async () => {
  const owner = env.authenticatedContext('owner', { email: 'owner@example.com', email_verified: true });
  const briefRef = doc(owner.firestore(), 'briefs/unpaid');
  for (const [field, value] of Object.entries({
    paid: true,
    paymentVerified: true,
    paymentStatus: 'paid',
    paymentLink: 'https://payments.example-payments.io/checkout/session_abc',
  })) {
    await assert.rejects(updateDoc(briefRef, { [field]: value, updatedAt: serverTimestamp() }), `${field} must remain admin-only`);
  }
});

test('owner can complete the accepted-delivery transition', async () => {
  const owner = env.authenticatedContext('owner', { email: 'owner@example.com', email_verified: true });
  await updateDoc(doc(owner.firestore(), 'briefs/acceptance-transition'), {
    status: 'Order Completed',
    proofApproved: true,
    acceptanceStatus: 'accepted',
    proofApprovedAt: serverTimestamp(),
    lastUpdateSummary: 'Client accepted delivered files',
    updatedAt: serverTimestamp(),
  });
});

test('authorized admin can set a generic external HTTPS payment link', async () => {
  const admin = env.authenticatedContext('admin-user', {
    email: 'txrespect6@gmail.com',
    email_verified: true,
  });
  await updateDoc(doc(admin.firestore(), 'briefs/admin-payment'), {
    status: 'Payment Pending',
    paymentLink: 'https://payments.example-payments.io/checkout/session_abc',
    updatedAt: serverTimestamp(),
  });
});

test('owner cannot read deliverable metadata before payment or acceptance', async () => {
  const owner = env.authenticatedContext('owner', { email: 'owner@example.com', email_verified: true });
  await assert.rejects(getDoc(doc(owner.firestore(), 'briefs/unpaid/files/file')));
  await assert.rejects(getDoc(doc(owner.firestore(), 'briefs/unaccepted/files/file')));
});

test('owner can read released metadata but cannot read the Storage object directly', async () => {
  const owner = env.authenticatedContext('owner', { email: 'owner@example.com', email_verified: true });
  await getDoc(doc(owner.firestore(), 'briefs/released/files/file'));
  await assert.rejects(getBytes(ref(owner.storage(`gs://${bucket}`), 'briefs/owner/released/deliverables/final.zip')));
  await assert.rejects(getDoc(doc(owner.firestore(), 'briefs/released/files/legacy')));
});

test('authorized admin can read deliverable objects directly', async () => {
  const admin = env.authenticatedContext('admin-user', {
    email: 'txrespect6@gmail.com',
    email_verified: true,
  });
  const bytes = await getBytes(ref(admin.storage(`gs://${bucket}`), 'briefs/owner/released/deliverables/final.zip'));
  assert.deepEqual([...new Uint8Array(bytes)], [1, 2, 3]);
});

