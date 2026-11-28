import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildClientAcceptDeliveryPayload,
  buildClientPaymentConfirmationMessage,
  buildClientRevisionUpdatePayload,
  CANONICAL_BRIEFS_COLLECTION,
  canDownloadFinalFiles,
  computeRevisionAllowance,
  isClientRecordOwner,
  isDeliveryAccepted,
  isOrderPaymentVerified,
  isReviewStageStatus,
  isRevisionStageStatus,
  isValidExternalHttpsUrl,
  isVerifiedClientIdentity,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_REVISION_NOTE_LENGTH,
  MIN_REVISION_NOTE_LENGTH,
  normalizeWorkflowStatus,
  resolveFinalFilesUrl,
  resolveExternalPaymentUrl,
  resolveProofPreviewUrl,
  resolveQuotedPrice,
  sanitizePaymentConfirmationInput,
  sanitizeRevisionNote,
  SHARED_FIREBASE_PROJECT_ID,
  SHARED_FIRESTORE_DATABASE_ID,
  shouldShowQuotePaymentPanel,
  validateClientUploadFile,
} from './clientWorkflow';
import { buildBriefFirestorePayload } from './briefFormShared';
import { getEmailJsConfigurationStatus } from './emailjsService';

const WORKSPACE_ROOT = process.cwd();

test('shared Admin Firebase database config and canonical /briefs path are aligned', () => {
  const configPath = path.join(WORKSPACE_ROOT, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };

  assert.equal(parsed.projectId, SHARED_FIREBASE_PROJECT_ID);
  assert.equal(parsed.firestoreDatabaseId, SHARED_FIRESTORE_DATABASE_ID);
  assert.equal(CANONICAL_BRIEFS_COLLECTION, 'briefs');

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');
  assert.match(portalSrc, /getFirestore\(app,\s*firebaseConfig\.firestoreDatabaseId\)/);
  assert.match(adminSrc, /getFirestore\(app,\s*firebaseConfig\.firestoreDatabaseId\)/);
  assert.match(portalSrc, /collection\(db,\s*'briefs'\)/);
  assert.match(adminSrc, /collection\(db,\s*'briefs'\)/);
});

test('public unauthenticated tracking page and tracking-token lookup are completely removed', () => {
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'track.html')), false);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'src/track.ts')), false);

  const viteConfig = fs.readFileSync(path.join(WORKSPACE_ROOT, 'vite.config.ts'), 'utf8');
  assert.equal(viteConfig.includes('track.html'), false);
  assert.equal(viteConfig.includes('src/track.ts'), false);

  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.equal(adminSrc.includes('trackingToken'), false);
  assert.equal(portalSrc.includes('trackingToken'), false);
});

test('client ownership requires verified email, matching clientUid, and case-insensitive matching clientEmail', () => {
  const verifiedUser = {
    uid: 'client-uid-1',
    email: 'Client@Example.com',
    emailVerified: true,
  };
  const unverifiedUser = {
    uid: 'client-uid-1',
    email: 'Client@Example.com',
    emailVerified: false,
  };
  const otherUser = {
    uid: 'client-uid-2',
    email: 'other@example.com',
    emailVerified: true,
  };

  assert.equal(isVerifiedClientIdentity(null), false);
  assert.equal(isVerifiedClientIdentity(unverifiedUser), false);
  assert.equal(isVerifiedClientIdentity(verifiedUser), true);

  const ownedRecord = {
    clientUid: 'client-uid-1',
    clientEmail: 'client@example.com',
  };

  assert.equal(isClientRecordOwner(ownedRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(ownedRecord, unverifiedUser), false);
  assert.equal(isClientRecordOwner(ownedRecord, otherUser), false);
  assert.equal(
    isClientRecordOwner(
      { clientUid: 'client-uid-1', clientEmail: 'someoneelse@example.com' },
      verifiedUser
    ),
    false
  );
  assert.equal(isClientRecordOwner({ clientUid: 'client-uid-1', clientEmail: '' }, verifiedUser), false);
});

test('brief creation payload sets Brief Submitted and omits admin-only commercial, file, and tracking fields', () => {
  const payload = buildBriefFirestorePayload({
    clientUid: 'client-uid-1',
    clientName: 'Studio Client',
    clientEmail: 'client@example.com',
    title: 'Packaging Vector Clean-Up',
    description: 'Clean vectors for spot color screen printing.',
    serviceCategory: 'Vector Conversion',
    printMethod: 'Screen Print',
    specs: '300 DPI CMYK + Pantone',
    numberOfItems: 3,
    artworkComplexity: 'Medium',
  }) as Record<string, unknown>;

  assert.equal(payload.status, 'Brief Submitted');
  assert.equal(payload.clientUid, 'client-uid-1');
  assert.equal(payload.clientEmail, 'client@example.com');

  const forbiddenClientCreationFields = [
    'paid',
    'paymentVerified',
    'paymentStatus',
    'quotedPrice',
    'quoteAmount',
    'currency',
    'paymentLink',
    'deliveryTime',
    'numberOfRevisions',
    'proofApproved',
    'proofApprovedAt',
    'proofImageUrl',
    'proofUrl',
    'finalFileUrl',
    'finalFilesUrl',
    'trackingToken',
    'revisionFeedback',
    'revisionNote',
  ];
  for (const field of forbiddenClientCreationFields) {
    assert.equal(field in payload, false, `Unexpected admin field ${field} in brief creation payload`);
  }
});

test('workflow status normalization and stage helpers map all finalized status aliases', () => {
  assert.equal(normalizeWorkflowStatus('Brief Received'), 'Brief Submitted');
  assert.equal(normalizeWorkflowStatus('Brief Under Review'), 'Brief Reviewed');
  assert.equal(normalizeWorkflowStatus('In Progress'), 'Order In Progress');
  assert.equal(normalizeWorkflowStatus('Delivered'), 'Order Delivered');
  assert.equal(normalizeWorkflowStatus('Revision Requested'), 'Revision');
  assert.equal(normalizeWorkflowStatus('Completed'), 'Order Completed');

  assert.equal(isReviewStageStatus('Delivered'), true);
  assert.equal(isReviewStageStatus('Ready for Review'), true);
  assert.equal(isReviewStageStatus('Order Delivered'), true);
  assert.equal(isRevisionStageStatus('Revision'), true);
  assert.equal(isRevisionStageStatus('Revision Requested'), true);
  assert.equal(isRevisionStageStatus('In Revision'), true);
  assert.equal(isRevisionStageStatus('Delivered'), false);
  assert.equal(isDeliveryAccepted({ status: 'Completed', proofApproved: false }), true);
});

test('client Pay Now URL validator accepts external HTTPS URLs only', () => {
  assert.equal(isValidExternalHttpsUrl('https://checkout.stripe.com/c/pay/cs_test_123'), true);
  assert.equal(isValidExternalHttpsUrl('https://payments.example-payments.io/checkout/session_abc'), true);
  assert.equal(resolveExternalPaymentUrl('  https://payments.example-payments.io/checkout/session_abc  '), 'https://payments.example-payments.io/checkout/session_abc');
  assert.equal(resolveExternalPaymentUrl('http://payments.example-payments.io/checkout'), '');
  assert.equal(resolveExternalPaymentUrl('javascript:alert(1)'), '');
  assert.equal(resolveExternalPaymentUrl('https://'), '');

  assert.equal(isValidExternalHttpsUrl('http://checkout.stripe.com/pay'), false);
  assert.equal(isValidExternalHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidExternalHttpsUrl('https://user:pass@checkout.stripe.com/pay'), false);
  assert.equal(isValidExternalHttpsUrl('https://localhost/pay'), false);
  assert.equal(isValidExternalHttpsUrl(''), false);
  assert.equal(isValidExternalHttpsUrl(null), false);
});

test('client Pay Now opens the stored HTTPS payment URL safely and explains missing links', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  assert.match(portalSrc, /payNowButton\\.href = externalPaymentUrl/);
  assert.match(portalSrc, /payNowButton\\.target = '_blank'/);
  assert.match(portalSrc, /payNowButton\\.rel = 'noopener noreferrer'/);
  assert.match(portalSrc, /payNowButton\\.removeAttribute\\('href'\\)[\\s\\S]{0,160}payNowButton\\.classList\\.add\\('hidden'\\)/);
  assert.match(portalSrc, /valid external HTTPS payment link is not available yet/i);
  assert.match(briefHtml, /id="clientPayNowBtn" href="#" target="_blank" rel="noopener noreferrer"/);
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');
  assert.doesNotMatch(adminSrc, /payoneer/i);
  assert.match(adminSrc, /isValidExternalHttpsUrl\\(targetPaymentLink\\)/);
  assert.match(adminSrc, /updatePayload\\.paymentLink = targetPaymentLink/);
});

test('quote and payment verification helpers never mark unpaid orders as paid', () => {
  const quoted = resolveQuotedPrice({ quotedPrice: 145.5, currency: 'usd' });
  assert.equal(quoted.amount, 145.5);
  assert.equal(quoted.currency, 'USD');
  assert.equal(quoted.formatted, '$145.50');

  assert.equal(isOrderPaymentVerified({ paid: false, paymentVerified: false, paymentStatus: 'pending' }), false);
  assert.equal(isOrderPaymentVerified({ paid: true }), true);
  assert.equal(isOrderPaymentVerified({ paymentVerified: true }), true);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'paid' }), true);

  assert.equal(
    shouldShowQuotePaymentPanel({
      status: 'Quote Ready',
      quotedPrice: 150,
      paymentLink: 'https://checkout.stripe.com/pay/1',
      paid: false,
    }),
    true
  );
  assert.equal(
    shouldShowQuotePaymentPanel({
      status: 'Payment Pending',
      paid: false,
    }),
    true
  );
  assert.equal(
    shouldShowQuotePaymentPanel({
      status: 'Order In Progress',
      quotedPrice: 150,
      paymentLink: 'https://checkout.stripe.com/pay/1',
      paid: true,
    }),
    false
  );
});

test('final files require both verified payment and delivery acceptance', () => {
  const finalUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/final-print-pack.zip';
  const proofUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/proof.png';

  const matrix = [
    { status: 'Order Delivered', paid: false, proofApproved: false, expected: false },
    { status: 'Ready for Review', paid: false, proofApproved: false, expected: false },
    { status: 'Order Completed', paid: false, proofApproved: true, expected: false },
    { status: 'Files Delivered', paid: false, proofApproved: true, expected: false },
    { status: 'Order Delivered', paid: true, proofApproved: false, expected: false },
    { status: 'Order Completed', paymentStatus: 'paid', acceptanceStatus: 'accepted', expected: true },
    { status: 'Order Completed', paid: true, proofApproved: true, expected: true },
    { status: 'Files Delivered', paymentVerified: true, proofApproved: false, expected: false },
    { status: 'Completed', paymentStatus: 'Paid', acceptanceStatus: 'accepted', expected: true },
  ];

  for (const row of matrix) {
    assert.equal(canDownloadFinalFiles(row), row.expected);
    assert.equal(
      resolveFinalFilesUrl({
        ...row,
        finalFilesUrl: finalUrl,
        finalFileUrl: finalUrl,
      }),
      row.expected ? finalUrl : ''
    );
  }

  assert.equal(isReviewStageStatus('Order Delivered'), true);
  assert.equal(isReviewStageStatus('Ready for Review'), true);
  assert.equal(isReviewStageStatus('Order In Progress'), false);
  assert.equal(isDeliveryAccepted({ status: 'Order Delivered', proofApproved: false }), false);
  assert.equal(resolveProofPreviewUrl({ proofUrl, proofImageUrl: '' }), proofUrl);
});

test('revision note validation, payload scoping, and revision allowance decrement safely', () => {
  const tooShort = sanitizeRevisionNote('fix');
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.error, new RegExp(String(MIN_REVISION_NOTE_LENGTH)));

  const oversized = sanitizeRevisionNote('x'.repeat(MAX_REVISION_NOTE_LENGTH + 250));
  assert.equal(oversized.valid, true);
  assert.equal(oversized.note.length, MAX_REVISION_NOTE_LENGTH);

  const revPayload = buildClientRevisionUpdatePayload('Adjust Pantone 186C stroke weight on back');
  assert.deepEqual(Object.keys(revPayload).sort(), [
    'lastUpdateSummary',
    'proofApproved',
    'revisionFeedback',
    'revisionNote',
    'status',
  ]);
  assert.equal(revPayload.status, 'Revision');
  assert.equal(revPayload.proofApproved, false);

  const acceptPayload = buildClientAcceptDeliveryPayload(false);
  assert.deepEqual(Object.keys(acceptPayload).sort(), [
    'acceptanceStatus',
    'lastUpdateSummary',
    'proofApproved',
    'status',
  ]);
  assert.equal(acceptPayload.status, 'Order Completed');
  assert.equal(acceptPayload.proofApproved, true);
  assert.equal(acceptPayload.acceptanceStatus, 'accepted');
  assert.equal(isDeliveryAccepted({ acceptanceStatus: 'accepted' }), true);
  assert.equal(isDeliveryAccepted({ acceptanceStatus: 'pending' }), false);

  const firstLeft = computeRevisionAllowance('2 Revisions', 0, false);
  assert.equal(firstLeft.remaining, 2);
  assert.equal(firstLeft.canRequestRevision, true);

  const afterOne = computeRevisionAllowance('2 Revisions', 1, false);
  assert.equal(afterOne.remaining, 1);
  assert.equal(afterOne.canRequestRevision, true);

  const exhausted = computeRevisionAllowance('2 Revisions', 2, false);
  assert.equal(exhausted.remaining, 0);
  assert.equal(exhausted.canRequestRevision, false);

  const unlimited = computeRevisionAllowance('Unlimited', 5, true);
  assert.equal(unlimited.isUnlimited, true);
  assert.equal(unlimited.canRequestRevision, true);
});

test('client file upload and payment confirmation helpers validate inputs without modifying payment flags', () => {
  assert.equal(validateClientUploadFile({ name: 'artwork.pdf', size: 1024, type: 'application/pdf' }).valid, true);
  assert.equal(validateClientUploadFile({ name: 'vector.ai', size: 2048 }).valid, true);
  assert.equal(validateClientUploadFile({ name: 'empty.png', size: 0, type: 'image/png' }).valid, false);
  assert.equal(
    validateClientUploadFile({ name: 'huge.zip', size: MAX_CLIENT_UPLOAD_BYTES + 1, type: 'application/zip' }).valid,
    false
  );
  assert.equal(validateClientUploadFile({ name: 'payload.exe', size: 512, type: 'application/octet-stream' }).valid, false);
  assert.equal(validateClientUploadFile({ name: 'script.html', size: 512, type: 'text/html' }).valid, false);
  assert.equal(
    validateClientUploadFile({ name: 'receipt.pdf', size: 1024, type: 'application/pdf' }, { allowedKinds: 'receipt' }).valid,
    true
  );
  assert.equal(
    validateClientUploadFile({ name: 'archive.zip', size: 1024, type: 'application/zip' }, { allowedKinds: 'receipt' }).valid,
    false
  );

  assert.equal(sanitizePaymentConfirmationInput('', '', false).valid, false);
  const validPayConfirm = sanitizePaymentConfirmationInput(' TXN-99482 ', ' Paid via Stripe ', false);
  assert.equal(validPayConfirm.valid, true);
  assert.equal(validPayConfirm.reference, 'TXN-99482');
  assert.equal(validPayConfirm.note, 'Paid via Stripe');

  const msg = buildClientPaymentConfirmationMessage('TXN-99482', 'Paid via Stripe');
  assert.match(msg.messageText, /awaiting manual admin verification/i);
  assert.match(msg.lastUpdateSummary, /TXN-99482/);
});

test('client portal and rules block public tracking and client direct deliverable reads', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'storage.rules'), 'utf8');

  assert.equal(portalSrc.includes('admin.html'), false);
  assert.equal(portalSrc.includes('imageDeliverable?.downloadUrl'), false);
  assert.match(portalSrc, /where\('category', '==', 'reference'\)/);
  assert.match(portalSrc, /where\('category', '==', 'proof_preview'\)/);
  assert.match(portalSrc, /where\('category', '==', 'deliverable'\)/);
  assert.match(portalSrc, /syncDeliverablesSubscription/);

  assert.match(firestoreRules, /function isBriefDeliverableUnlocked\(briefId\)/);

  assert.match(firestoreRules, /allow get: if isAdmin\(\) && isValidTrackingToken\(trackingToken\);/);
  assert.doesNotMatch(firestoreRules, /allow get: if isValidTrackingToken\(trackingToken\)\s*&&/);
  const deliverableStorageBlock = storageRules.match(
    /match \/briefs\/\{clientUid\}\/\{briefId\}\/deliverables\/\{fileName\} \{[\s\S]*?\n    \}/
  )?.[0];
  assert.ok(deliverableStorageBlock);
  assert.match(deliverableStorageBlock, /allow read: if isAdmin\(\);/);
  assert.doesNotMatch(deliverableStorageBlock, /request\.auth\.uid == clientUid/);
  assert.match(firestoreRules, /brief\.paymentStatus == 'paid' \|\| brief\.paymentStatus == 'Paid'/);
});

test('notification configuration reports missing EmailJS keys safely without fabricating secrets', () => {
  const status = getEmailJsConfigurationStatus();
  assert.equal(typeof status.configured, 'boolean');
  assert.ok(Array.isArray(status.missingKeys));
  if (!status.configured) {
    assert.ok(status.missingKeys.includes('VITE_EMAILJS_SERVICE_ID'));
    assert.ok(status.missingKeys.includes('VITE_EMAILJS_TEMPLATE_ID'));
    assert.ok(status.missingKeys.includes('VITE_EMAILJS_PUBLIC_KEY'));
  }
});

