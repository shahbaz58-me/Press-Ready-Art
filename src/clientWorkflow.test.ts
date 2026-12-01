import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import {
  buildClientAcceptDeliveryPayload,
  buildClientPaymentConfirmationMessage,
  buildClientRevisionUpdatePayload,
  buildNormalizedChatMessagePayload,
  CANONICAL_BRIEFS_COLLECTION,
  canDownloadFinalFiles,
  computeRevisionAllowance,
  describeFirebaseActionError,
  ensureVerifiedClientTokenClaims,
  extractMessageText,
  isClientRecordOwner,
  isDeliveryAccepted,
  isImageAttachment,
  isOrderPaymentVerified,
  isReviewStageStatus,
  isRevisionStageStatus,
  isValidExternalHttpsUrl,
  isVerifiedClientIdentity,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_REVISION_NOTE_LENGTH,
  MIN_REVISION_NOTE_LENGTH,
  normalizeChatMessageRecord,
  normalizeWorkflowStatus,
  resolveFinalFilesUrl,
  resolvePaymentBadgeState,
  resolveProofPreviewUrl,
  resolveQuotedPrice,
  sanitizePaymentConfirmationInput,
  sanitizeRevisionNote,
  SHARED_FIREBASE_PROJECT_ID,
  SHARED_FIRESTORE_DATABASE_ID,
  shouldShowQuotePaymentPanel,
  stripSensitiveInternalFields,
  validateClientUploadFile,
} from './clientWorkflow';
import {
  evaluateFinalFilesBackendAccess,
  isSafePublicHttpsDownloadUrl,
  verifyFirebaseIdTokenString,
} from './backendVerification';
import { createApp } from '../server';
import { buildBriefFirestorePayload } from './briefFormShared';
import { getEmailJsConfigurationStatus } from './emailjsService';
import {
  formatCompactMessageNotification,
  isIncomingChatMessage,
  isIncomingMessageNotification,
} from './notificationService';
import { IncomingMessageSoundController } from './notificationSound';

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

test('client ownership requires verified email and case-insensitive matching clientEmail across UID or admin-created records', () => {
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
  const adminCreatedUnclaimedRecord = {
    clientUid: '',
    userId: '',
    clientEmail: 'Client@Example.com',
    clientEmailLower: 'client@example.com',
  };
  const mismatchedUidSameEmailRecord = {
    clientUid: 'legacy-admin-placeholder-uid',
    clientEmail: 'client@example.com',
  };

  assert.equal(isClientRecordOwner(ownedRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(adminCreatedUnclaimedRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(mismatchedUidSameEmailRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(ownedRecord, unverifiedUser), false);
  assert.equal(isClientRecordOwner(adminCreatedUnclaimedRecord, unverifiedUser), false);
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
  assert.equal(payload.userId, 'client-uid-1');
  assert.equal(payload.clientEmail, 'client@example.com');
  assert.equal(payload.clientEmailLower, 'client@example.com');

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
  assert.equal(isReviewStageStatus('Files Delivered'), true);
  assert.equal(isRevisionStageStatus('Revision'), true);
  assert.equal(isRevisionStageStatus('Revision Requested'), true);
  assert.equal(isRevisionStageStatus('In Revision'), true);
  assert.equal(isRevisionStageStatus('Delivered'), false);
  assert.equal(isDeliveryAccepted({ status: 'Completed', proofApproved: false }), true);
});

test('client Pay Now URL validator accepts external HTTPS URLs only', () => {
  assert.equal(isValidExternalHttpsUrl('https://checkout.stripe.com/c/pay/cs_test_123'), true);
  assert.equal(isValidExternalHttpsUrl('https://link.payoneer.com/Token?p=123'), true);

  assert.equal(isValidExternalHttpsUrl('http://checkout.stripe.com/pay'), false);
  assert.equal(isValidExternalHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidExternalHttpsUrl('https://user:pass@checkout.stripe.com/pay'), false);
  assert.equal(isValidExternalHttpsUrl('https://localhost/pay'), false);
  assert.equal(isValidExternalHttpsUrl(''), false);
  assert.equal(isValidExternalHttpsUrl(null), false);
});

test('quote and payment verification helpers never mark unpaid orders as paid', () => {
  const quoted = resolveQuotedPrice({ quotedPrice: 145.5, currency: 'usd' });
  assert.equal(quoted.amount, 145.5);
  assert.equal(quoted.currency, 'USD');
  assert.equal(quoted.formatted, '$145.50');

  assert.equal(isOrderPaymentVerified({ paymentStatus: 'pending' }), false);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'none' }), false);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'verified' }), true);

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
      paymentStatus: 'verified',
    }),
    false
  );
});

test('final files require BOTH payment verification and delivery acceptance', () => {
  const finalUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/final-print-pack.zip';
  const proofUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/proof.png';

  const matrix = [
    { status: 'Order Delivered', paymentStatus: 'none', proofApproved: false, expected: false },
    { status: 'Ready for Review', paymentStatus: 'verified', proofApproved: false, expected: false },
    { status: 'Order Completed', paymentStatus: 'none', proofApproved: true, expected: false },
    { status: 'Files Delivered', paymentStatus: 'none', proofApproved: true, expected: false },
    { status: 'Order Completed', paymentStatus: 'verified', proofApproved: true, expected: true },
    { status: 'Files Delivered', paymentStatus: 'verified', proofApproved: false, expected: true },
    { status: 'Order Completed', paymentStatus: 'verified', proofApproved: false, expected: true },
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

test('client portal enforces Admin UI separation, backend-gated deliverable downloads, and admin-only deliverable storage rules', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'storage.rules'), 'utf8');

  assert.equal(portalSrc.includes('admin.html'), false);
  assert.equal(portalSrc.includes('imageDeliverable?.downloadUrl'), false);
  assert.match(portalSrc, /where\('category', '==', 'reference'\)/);
  assert.match(portalSrc, /where\('category', '==', 'proof_preview'\)/);
  assert.match(portalSrc, /where\('category', '==', 'deliverable'\)/);
  assert.match(portalSrc, /syncDeliverablesSubscription/);
  assert.match(portalSrc, /verifyBackendFinalFilesAccess/);
  assert.match(portalSrc, /triggerAuthorizedBackendDownload/);
  assert.match(portalSrc, /\/api\/orders\/\$\{encodeURIComponent\(/);

  assert.match(firestoreRules, /function isBriefDeliverableUnlocked\(briefId\)/);
  assert.match(firestoreRules, /match \/internal\/\{internalId\}\s*\{\s*allow read, write: if isAdmin\(\)/);
  assert.match(firestoreRules, /match \/revisions\/\{revisionId\}/);

  assert.match(
    storageRules,
    /match \/briefs\/\{clientUid\}\/\{briefId\}\/deliverables\/\{fileName\}\s*\{\s*allow read: if isAdmin\(\);/
  );
  assert.match(storageRules, /request\.auth\.uid == clientUid/);
});

test('chat message extractor reads text/content/message/body safely and detects screenshot images', () => {
  assert.equal(extractMessageText({ text: 'Hello from studio' }), 'Hello from studio');
  assert.equal(extractMessageText({ text: '', content: 'Payment verified, starting production.' }), 'Payment verified, starting production.');
  assert.equal(extractMessageText({ text: '   ', content: 'Proof uploaded!' }), 'Proof uploaded!');
  assert.equal(extractMessageText({ message: 'Please review the attached proof.' }), 'Please review the attached proof.');
  assert.equal(extractMessageText({ body: { text: 'Nested body content' } }), 'Nested body content');
  assert.equal(extractMessageText({ caption: 'Receipt screenshot' }), 'Receipt screenshot');
  assert.equal(extractMessageText({}), '');
  assert.equal(extractMessageText(null), '');

  assert.equal(isImageAttachment('payment-receipt.png', ''), true);
  assert.equal(
    isImageAttachment(
      'attachment',
      'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.appspot.com/o/receipt.webp?alt=media&token=abc'
    ),
    true
  );
  assert.equal(isImageAttachment('final-artwork.zip', 'https://example.com/final-artwork.zip'), false);
  assert.equal(isImageAttachment('invoice.pdf', 'https://example.com/invoice.pdf'), false);
});

test('brief.html Payment Pending UI has single payment status badge, shorter instruction, and routes Accept Delivery through modal', () => {
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  assert.equal(briefHtml.includes('Already paid'), false);
  assert.equal(briefHtml.includes('togglePaymentConfirmBtn'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmForm'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmedNotice'), false);
  assert.equal(briefHtml.includes('detailBriefPaymentBadge'), false);
  assert.equal(briefHtml.includes('detailBriefQuoteAmount'), false);
  assert.equal(briefHtml.includes('detailBriefPaymentStatusText'), false);
  assert.equal(
    briefHtml.includes(
      'After making your payment, please send a screenshot of your payment confirmation in the order chat so our team can verify it.'
    ),
    false
  );

  assert.ok(
    briefHtml.includes('After payment, send your confirmation screenshot in the order chat.')
  );
  assert.match(briefHtml, /id="clientPayNowBtn"/);
  assert.match(briefHtml, /id="clientPaymentOrderMeta"/);
  assert.match(briefHtml, /id="clientPaymentPanelStatusLabel"/);
  assert.match(briefHtml, /id="acceptDeliveryModal"/);
  assert.match(briefHtml, /enables final file downloads/i);

  // Payment Pending badge in brief header is hidden when Payment Card displays it
  assert.match(
    portalSrc,
    /if \(\s*showPayment &&\s*\(brief\.status === 'Payment Pending' \|\| brief\.status === 'Quote Ready'\)\s*\)\s*\{\s*detailStatusBadgeEl\.className = 'hidden';/
  );
  assert.match(
    portalSrc,
    /proofApproveUnlockBtn\?\.addEventListener\('click',\s*\(\)\s*=>\s*\{[\s\S]*?openAcceptDeliveryModal\(brief\)/
  );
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

test('stale email_verified ID token claim triggers reload + forced token refresh before brief creation', async () => {
  let tokenClaimVerified = false;
  let reloadCount = 0;
  let forceRefreshCount = 0;

  const userWithStaleToken = {
    uid: 'client-uid-stale',
    email: 'client@example.com',
    emailVerified: false,
    async reload() {
      reloadCount += 1;
      userWithStaleToken.emailVerified = true;
    },
    async getIdToken(forceRefresh?: boolean) {
      if (forceRefresh) {
        forceRefreshCount += 1;
        tokenClaimVerified = true;
      }
      return 'mock-jwt';
    },
    async getIdTokenResult() {
      return { claims: { email_verified: tokenClaimVerified } };
    },
  };

  const result = await ensureVerifiedClientTokenClaims(userWithStaleToken);
  assert.equal(result.verified, true);
  assert.equal(result.refreshed, true);
  assert.ok(reloadCount >= 1);
  assert.equal(forceRefreshCount, 1);

  const persistentlyUnverifiedUser = {
    uid: 'client-uid-unverified',
    email: 'client@example.com',
    emailVerified: true,
    async reload() {},
    async getIdToken() {
      return 'mock-jwt';
    },
    async getIdTokenResult() {
      return { claims: { email_verified: false } };
    },
  };

  const unverifiedResult = await ensureVerifiedClientTokenClaims(persistentlyUnverifiedUser);
  assert.equal(unverifiedResult.verified, false);
  assert.equal(unverifiedResult.reason, 'unverified_token_claim');

  const offlineUser = {
    uid: 'client-uid-offline',
    email: 'client@example.com',
    emailVerified: true,
    async getIdTokenResult() {
      throw new Error('auth/network-request-failed');
    },
  };
  const offlineResult = await ensureVerifiedClientTokenClaims(offlineUser);
  assert.equal(offlineResult.verified, false);
  assert.equal(offlineResult.reason, 'token_check_failed');
});

test('brief creation payload aligns with firestore.rules allow create schema, ownership, and fallback error handling', () => {
  const payload = buildBriefFirestorePayload({
    clientUid: ' client-uid-123 ',
    clientName: '  Alex Rivera  ',
    clientEmail: '  alex@studio.example  ',
    title: '  CMYK Packaging Dieline Cleanup  ',
    description: '  Prepare spot color layers and 3mm bleed for offset press.  ',
    serviceCategory: 'Print Production Ready',
    printMethod: 'Offset',
    specs: '300 DPI CMYK',
    numberOfItems: 2,
    artworkComplexity: 'Premium',
  }) as Record<string, unknown>;

  assert.equal(payload.clientUid, 'client-uid-123');
  assert.equal(payload.clientName, 'Alex Rivera');
  assert.equal(payload.clientEmail, 'alex@studio.example');
  assert.match(String(payload.clientEmail), /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.equal(payload.status, 'Brief Submitted');
  assert.equal(payload.numberOfItems, 2);
  assert.equal(payload.artworkComplexity, 'Premium');

  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  assert.match(firestoreRules, /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\)\s*&&[\s\S]*?request\.auth\.token\.email_verified == true[\s\S]*?request\.auth\.token\.email_verified == 'true'/);
  assert.match(firestoreRules, /allow create: if isVerifiedUser\(\) &&[\s\S]*?incoming\(\)\.clientUid == request\.auth\.uid/);

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /ensureVerifiedClientTokenClaims\(auth\.currentUser \|\| user\)/);
  assert.match(portalSrc, /ensureVerifiedClientTokenClaims\(activeUser\)/);
  assert.match(portalSrc, /handleFirestoreError\(error,\s*OperationType\.CREATE,\s*briefPath\)/);
});

test('optional reference upload failure does not fail saved brief, and owner/admin listeners expose created briefs', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  // Optional reference upload errors are caught after setDoc without rolling back brief creation
  assert.match(portalSrc, /catch \(storageErr\)\s*\{[\s\S]*?storageWarning =/);
  assert.match(portalSrc, /catch \(fileErr\)\s*\{[\s\S]*?modalStorageWarning =/);

  // Owner visibility: client portal subscribes in real time to /briefs explicitly filtered by normalized lowercase clientEmail
  assert.match(portalSrc, /const normalizedEmail = activeUser\.email\.toLowerCase\(\)\.trim\(\);/);
  assert.match(portalSrc, /const q = query\(briefsCol,\s*where\('clientEmail',\s*'==',\s*normalizedEmail\)\);/);
  assert.equal(portalSrc.includes("where('userId'"), false);
  assert.equal(portalSrc.includes("where('clientEmailLower'"), false);
  assert.match(portalSrc, /onSnapshot\(/);
  assert.match(portalSrc, /if \(!isClientRecordOwner\(docRecord,\s*activeUser\)\) return;/);

  // Admin visibility: admin workbench listens to /briefs on shared named DB and normalizes statuses
  assert.match(adminSrc, /const briefsCol = collection\(db,\s*'briefs'\)/);
  assert.match(adminSrc, /status:\s*normalizeWorkflowStatus\(d\.status\)/);
  assert.match(adminSrc, /const activeBriefs = allBriefs\.filter\(\(b\) => !b\.clientDeletedAt\)/);
});

test('ensureVerifiedClientTokenClaims accepts Apple OAuth string claim "true"', async () => {
  const appleUser = {
    uid: '001234.abcdef567890.1234',
    email: 'client@privaterelay.appleid.com',
    emailVerified: true,
    async reload() {},
    async getIdToken() {
      return 'apple-mock-jwt';
    },
    async getIdTokenResult() {
      return { claims: { email_verified: 'true' } };
    },
  };

  const result = await ensureVerifiedClientTokenClaims(appleUser);
  assert.equal(result.verified, true);
});

test('firestore.rules schema regex accepts Apple UIDs with dots and colons', () => {
  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  assert.match(firestoreRules, /function isValidId\(id\)\s*\{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\\\\.:\]\+\$'\);/);
  assert.match(firestoreRules, /function isValidNumberOfItems\(n\)\s*\{\s*return \(n is int \|\| \(n is float && n == int\(n\)\)\) && n >= 1 && n <= 100000;\s*\}/);
});

test('incoming message notification filters exclude self-messages and non-message status alerts', () => {
  const adminToClientMsg = {
    briefId: 'brief_1',
    actorUid: 'admin-uid-1',
    actorRole: 'admin' as const,
    recipientRole: 'client' as const,
    recipientUid: 'client-uid-1',
    type: 'message' as const,
  };
  assert.equal(isIncomingMessageNotification(adminToClientMsg, 'client-uid-1', 'client'), true);
  assert.equal(isIncomingMessageNotification(adminToClientMsg, 'admin-uid-1', 'admin'), false);

  const clientSelfMsg = {
    briefId: 'brief_1',
    actorUid: 'client-uid-1',
    actorRole: 'client' as const,
    recipientRole: 'client' as const,
    recipientUid: 'client-uid-1',
    type: 'message' as const,
  };
  assert.equal(isIncomingMessageNotification(clientSelfMsg, 'client-uid-1', 'client'), false);

  const clientToAdminMsg = {
    briefId: 'brief_1',
    actorUid: 'client-uid-1',
    actorRole: 'client' as const,
    recipientRole: 'admin' as const,
    recipientUid: 'studio_admin',
    type: 'file_upload' as const,
  };
  assert.equal(isIncomingMessageNotification(clientToAdminMsg, 'admin-uid-1', 'admin'), true);
  assert.equal(isIncomingMessageNotification(clientToAdminMsg, 'client-uid-1', 'client'), false);

  const paymentPendingNotif = {
    ...adminToClientMsg,
    type: 'payment_pending' as const,
  };
  assert.equal(isIncomingMessageNotification(paymentPendingNotif, 'client-uid-1', 'client'), false);

  assert.equal(
    isIncomingChatMessage({ senderUid: 'client-uid-1', senderRole: 'client' }, 'client-uid-1', 'client'),
    false
  );
  assert.equal(
    isIncomingChatMessage({ senderUid: 'admin-uid-1', senderRole: 'admin' }, 'client-uid-1', 'client'),
    true
  );
  assert.equal(
    isIncomingChatMessage({ senderUid: 'admin-uid-1', senderRole: 'admin' }, 'admin-uid-1', 'admin'),
    false
  );
  assert.equal(
    isIncomingChatMessage({ senderUid: 'client-uid-1', senderRole: 'client' }, 'admin-uid-1', 'admin'),
    true
  );
});

test('formatCompactMessageNotification outputs compact PRA brand, order ID, sender name, and short preview', () => {
  const formatted = formatCompactMessageNotification({
    briefId: 'brief_abc123',
    briefTitle: 'Very Long Packaging Artwork Brief Title That Should Not Bloat Notification',
    actorName: 'Press Ready Art',
    actorRole: 'admin',
    title: 'PRA-7421',
    body: '“Very Long Packaging Artwork Brief Title That Should Not Bloat Notification”: Your proof is ready for review, please let us know if colors match.',
  });

  assert.equal(formatted.brandLabel, 'PRA');
  assert.equal(formatted.orderNumber, 'PRA-7421');
  assert.equal(formatted.senderName, 'Press Ready Art');
  assert.equal(formatted.preview.includes('Very Long Packaging Artwork Brief Title'), false);
  assert.ok(formatted.preview.startsWith('Your proof is ready for review'));
  assert.ok(formatted.preview.length <= 96);
});

test('IncomingMessageSoundController plays once per new incoming message and ignores self or stale messages', () => {
  let playCount = 0;
  const controller = new IncomingMessageSoundController(() => {
    playCount += 1;
    return true;
  });

  const now = 1_750_000_000_000;

  // Self-message must never play sound
  assert.equal(
    controller.evaluateAndPlay({
      eventId: 'msg_self',
      briefId: 'brief_1',
      preview: 'Sent my screenshot',
      senderUid: 'client_1',
      senderRole: 'client',
      currentUserUid: 'client_1',
      viewerRole: 'client',
      createdAtMs: now - 500,
      nowMs: now,
    }),
    false
  );
  assert.equal(playCount, 0);

  // Stale/historical message older than 60s on refresh must not play sound
  assert.equal(
    controller.evaluateAndPlay({
      eventId: 'msg_old',
      briefId: 'brief_1',
      preview: 'Old message',
      senderUid: 'admin_1',
      senderRole: 'admin',
      currentUserUid: 'client_1',
      viewerRole: 'client',
      createdAtMs: now - 90_000,
      nowMs: now,
    }),
    false
  );
  assert.equal(playCount, 0);

  // Fresh incoming message from admin plays once
  assert.equal(
    controller.evaluateAndPlay({
      eventId: 'notif_1',
      briefId: 'brief_1',
      preview: 'Payment verified, starting production.',
      senderUid: 'admin_1',
      senderRole: 'admin',
      currentUserUid: 'client_1',
      viewerRole: 'client',
      createdAtMs: now - 200,
      nowMs: now,
    }),
    true
  );
  assert.equal(playCount, 1);

  // Duplicate trigger for the same message (e.g. from /messages listener) within 5s is suppressed
  assert.equal(
    controller.evaluateAndPlay({
      eventId: 'msg_1',
      briefId: 'brief_1',
      preview: 'Payment verified, starting production.',
      senderUid: 'admin_1',
      senderRole: 'admin',
      currentUserUid: 'client_1',
      viewerRole: 'client',
      createdAtMs: now - 100,
      nowMs: now + 300,
    }),
    false
  );
  assert.equal(playCount, 1);

  // Different incoming message plays again
  assert.equal(
    controller.evaluateAndPlay({
      eventId: 'msg_2',
      briefId: 'brief_1',
      preview: 'Proof preview uploaded!',
      senderUid: 'admin_1',
      senderRole: 'admin',
      currentUserUid: 'client_1',
      viewerRole: 'client',
      createdAtMs: now + 6000,
      nowMs: now + 6100,
    }),
    true
  );
  assert.equal(playCount, 2);
});

test('bell-only incoming message notifications exist in client and admin panels without floating remote message toasts', () => {
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  assert.match(adminHtml, /id="adminNotifSlot"/);
  assert.match(adminSrc, /function initAdminNotifications\(/);
  assert.match(adminSrc, /where\('recipientRole',\s*'==',\s*'admin'\)/);
  assert.match(adminSrc, /isIncomingMessageNotification\(item,\s*user\.uid,\s*'admin'\)/);
  assert.match(adminSrc, /extractMessageText\(d\)/);
  assert.equal(adminSrc.includes('&middot;'), false);

  assert.equal(portalSrc.includes('briefUpdatesWatcherUnsub'), false);
  assert.match(portalSrc, /isIncomingMessageNotification\(item,\s*user\.uid,\s*'client'\)/);
});

test('status normalization handles aliases, casing, and separates Order Status from Payment Status', () => {
  assert.equal(normalizeWorkflowStatus('Order in Progress'), 'Order In Progress');
  assert.equal(normalizeWorkflowStatus('in_progress'), 'Order In Progress');
  assert.equal(normalizeWorkflowStatus('PAYMENT_PENDING'), 'Payment Pending');
  assert.equal(normalizeWorkflowStatus('ready-for-review'), 'Ready for Review');
  assert.equal(normalizeWorkflowStatus('completed'), 'Order Completed');

  assert.equal(isOrderPaymentVerified({ paymentStatus: 'verified' }), true);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'pending' }), false);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'none' }), false);

  const pendingCard = resolvePaymentBadgeState({
    status: 'Order In Progress',
    paymentStatus: 'pending',
    quotedPrice: 50,
    paymentLink: 'https://pay.payoneer.com/demo',
  });
  assert.equal(pendingCard.verified, false);
  assert.equal(pendingCard.showCard, true);
  assert.equal(pendingCard.badgeLabel, 'Payment Pending');

  const quoteOnlyCard = resolvePaymentBadgeState({
    status: 'Quote Ready',
    paymentStatus: 'none',
    quotedPrice: 50,
    paymentLink: '',
  });
  assert.equal(quoteOnlyCard.verified, false);
  assert.equal(quoteOnlyCard.showCard, true);
  assert.equal(quoteOnlyCard.badgeLabel, 'Quote Ready');

  const verifiedCard = resolvePaymentBadgeState({
    status: 'Order In Progress',
    paymentStatus: 'verified',
    quotedPrice: 50,
    paymentLink: '',
  });
  assert.equal(verifiedCard.verified, true);
  assert.equal(verifiedCard.showCard, false);
  assert.equal(verifiedCard.badgeLabel, 'Paid');
});

test('client Payment Card clears & hides completely on verification while Admin preserves payment records & verification history', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  assert.match(portalSrc, /paymentPanel\.hidden = true;/);
  assert.match(portalSrc, /paymentPanel\.setAttribute\('aria-hidden',\s*'true'\);/);
  assert.match(portalSrc, /if \(paymentQuoteEl\) paymentQuoteEl\.textContent = '';/);

  assert.match(adminHtml, /id="adminPaymentRecordBox"/);
  assert.match(adminHtml, /id="wbPaymentHistoryText"/);
  assert.match(adminHtml, /<option value="Order In Progress">Order In Progress<\/option>/);
  assert.equal(adminHtml.includes('Order In Progress (Paid)'), false);

  assert.match(adminSrc, /paymentVerifiedAt:\s*serverTimestamp\(\)/);
  assert.match(adminSrc, /paymentVerifiedBy:\s*\(currentUser\.email \|\| currentUser\.uid\)\.slice\(0,\s*180\)/);
  assert.match(adminSrc, /const isBriefSwitch = brief\.id !== subscribedAdminBriefId;/);
  assert.match(adminSrc, /if \(isBriefSwitch \|\| !isAdminStatusFormDirty\)/);
  assert.match(adminSrc, /if \(isBriefSwitch\) \{\s*subscribedAdminBriefId = brief\.id;/);
});

test('Studio Chat decouples attachments & brief summaries from text sends and maps accurate Firebase errors', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');
  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');

  assert.equal(
    portalSrc.includes('Could not send message or upload attachment. Please check your connection and try again.'),
    false
  );
  assert.match(portalSrc, /describeFirebaseActionError\(err,\s*'send message'\)/);
  assert.match(portalSrc, /console\.warn\('Message sent, but brief summary sync was skipped:'/);

  assert.match(adminHtml, /id="adminMessageAttachment"/);
  assert.match(adminHtml, /id="adminMessageError"/);
  assert.match(adminSrc, /describeFirebaseActionError\(err,\s*'send message'\)/);
  assert.match(adminSrc, /uploadedByRole:\s*'admin'/);

  assert.match(
    describeFirebaseActionError({ code: 'permission-denied' }, 'send message'),
    /Permission denied/i
  );
  assert.match(
    describeFirebaseActionError({ code: 'storage/unauthorized' }, 'upload attachment'),
    /storage\/unauthorized/i
  );
  assert.match(
    describeFirebaseActionError({ code: 'unauthenticated' }, 'send message'),
    /Authentication required/i
  );

  // Brief updates (e.g., lastUpdateSummary on Tier 2E) are not blocked by lingering paymentLink on non-Payment Pending orders
  assert.equal(
    firestoreRules.includes("data.paymentLink == '' || data.status == 'Payment Pending' || data.status == 'Quote Ready'"),
    false
  );
  assert.match(firestoreRules, /'paymentVerifiedAt'/);
  assert.match(firestoreRules, /'paymentVerifiedBy'/);
});

test('Your Orders real-time sync supports normalized lowercase clientEmail and admin-created briefs end to end', () => {
  const mixedEmailPayload = buildBriefFirestorePayload({
    clientUid: 'uid_abc',
    clientName: 'Taylor Print',
    clientEmail: '  Taylor.Print@Gmail.COM  ',
    title: 'Packaging Label Prep',
    description: 'Spot color layers and dieline setup for bottle labels.',
    serviceCategory: 'Print Production Ready',
    numberOfItems: 1,
    artworkComplexity: 'Basic',
  }) as Record<string, unknown>;

  assert.equal(mixedEmailPayload.clientEmail, 'taylor.print@gmail.com');
  assert.equal(mixedEmailPayload.clientEmailLower, 'taylor.print@gmail.com');
  assert.equal(mixedEmailPayload.userId, 'uid_abc');

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'firebase-blueprint.json'), 'utf8')) as {
    entities?: {
      Brief?: { properties?: Record<string, unknown> };
      BriefMessage?: { properties?: Record<string, unknown> };
    };
  };

  assert.ok(blueprint.entities?.Brief?.properties?.userId);
  assert.ok(blueprint.entities?.Brief?.properties?.clientEmailLower);
  assert.ok(blueprint.entities?.BriefMessage?.properties?.clientEmail);

  // Outstanding payment lookup filters explicitly by normalized clientEmail + status
  assert.match(
    portalSrc,
    /query\(\s*briefsCol,\s*where\('clientEmail',\s*'==',\s*normalizedEmail\),\s*where\('status',\s*'==',\s*'Payment Pending'\)\s*\)/
  );

  // Every client message write includes lowercase clientEmail for direct rule evaluation
  const messageWriteMatches = portalSrc.match(/collection|doc\(db,\s*'briefs',\s*(?:brief\.id|briefId|orderId),\s*'messages',\s*msgId\)[\s\S]*?\}\);/g) || [];
  const messageSetPayloads = portalSrc.match(/(?:setDoc|batch\.set)\(doc\(db,\s*'briefs',\s*(?:brief\.id|briefId|orderId),\s*'messages',\s*msgId\),\s*\{[\s\S]*?\}\);/g) || [];
  assert.equal(messageSetPayloads.length, 6);
  for (const payloadBlock of messageSetPayloads) {
    assert.match(payloadBlock, /clientEmail:/);
  }
  assert.ok(messageWriteMatches.length >= 1);

  // Confirm & Accept Delivery only updates allowed client fields and never sets paymentStatus/fee/proofUrl/finalFilesUrl
  const acceptPayload = buildClientAcceptDeliveryPayload(false) as Record<string, unknown>;
  for (const protectedField of ['paymentStatus', 'fee', 'quotedPrice', 'proofUrl', 'finalFilesUrl']) {
    assert.equal(protectedField in acceptPayload, false);
    assert.equal(protectedField in mixedEmailPayload, false);
  }

  // Subcollection listeners rely on parent brief ownership rather than requiring matching resource clientUid
  assert.equal(portalSrc.includes("where('clientUid', '==', currentUser.uid), where('category'"), false);

  // Firestore rules allow verified email get/list on messages directly and client brief queries by clientEmail
  assert.match(firestoreRules, /function isBriefOwnerDoc\(data\)/);
  assert.match(firestoreRules, /function isParentBriefOwner\(briefId\)/);
  assert.match(firestoreRules, /resource\.data\.clientEmail == request\.auth\.token\.email\.lower\(\)/);
  assert.match(firestoreRules, /'clientEmail' in resource\.data/);
  assert.match(firestoreRules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['clientUid',\s*'userId',\s*'clientEmailLower',\s*'updatedAt'\]\)/);
  assert.match(firestoreRules, /isAdmin\(\) &&\s*\(!\('clientEmailLower' in incoming\(\)\)/);
});

test('client subcollection listeners handle empty lists by orderId and Accept Delivery uses isolated updateDoc without admin-locked fields', () => {
  assert.equal(normalizeWorkflowStatus('Complete'), 'Order Completed');
  assert.equal(isDeliveryAccepted({ status: 'Complete' }), true);
  assert.equal(isDeliveryAccepted({ approvalStatus: 'approved' }), true);

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  // Subcollection queries explicitly match briefs/{orderId}/files and briefs/{orderId}/messages
  assert.match(portalSrc, /const orderId = \(brief\.id \|\| ''\)\.trim\(\);[\s\S]*?collection\(db, 'briefs', orderId, 'files'\)/);
  assert.match(portalSrc, /const msgsCol = collection\(db, 'briefs', orderId, 'messages'\);/);

  // Both reference files and messages listeners handle snap.empty gracefully without stalling loaders
  assert.match(portalSrc, /if \(!snap\.empty\)/);
  assert.match(portalSrc, /if \(snap\.empty\) \{\s*messageNodeMap\.clear\(\);/);
  assert.match(portalSrc, /querySelector\('\[data-loading-messages\]'\)\?\.remove\(\)/);
  assert.match(portalSrc, /No reference files uploaded yet\./);

  // selectBrief delegates listener attachment through renderSelectedBriefDetail instead of double-subscribing
  const selectBriefMatch = portalSrc.match(/function selectBrief\([\s\S]*?\n  \}/);
  assert.ok(selectBriefMatch);
  assert.equal(selectBriefMatch[0].includes('subscribeToBriefFilesAndMessages'), false);

  // Confirm & Accept Delivery uses isolated updateDoc on briefs/{orderId} without admin-locked fields
  const acceptHandlerMatch = portalSrc.match(/acceptModalForm\?\.addEventListener\('submit'[\s\S]*?catch \(err\)/);
  assert.ok(acceptHandlerMatch);
  const acceptBlock = acceptHandlerMatch[0];
  assert.match(acceptBlock, /await updateDoc\(doc\(db, 'briefs', orderId\), \{[\s\S]*?\.\.\.buildClientAcceptDeliveryPayload\(isPaid\),/);
  assert.equal(acceptBlock.includes('writeBatch('), false);
  for (const lockedField of ['paymentStatus', 'fee', 'quotedPrice', 'proofUrl', 'finalFilesUrl']) {
    assert.equal(acceptBlock.includes(`${lockedField}:`), false);
  }

  // Review snapshot & submission handle errors safely without triggering Tier 2E rejection on Order Completed orders
  const reviewSubmitMatch = portalSrc.match(/if \(reviewForm\) \{[\s\S]*?finally \{\s*if \(reviewSubmitBtn\)/);
  assert.ok(reviewSubmitMatch);
  assert.match(reviewSubmitMatch[0], /if \(brief\.status !== 'Order Completed'\)/);
  assert.match(reviewSubmitMatch[0], /logSnapshotErrorSafely\(err, OperationType\.WRITE/);
});

function createSignedTestFirebaseJwt(params: {
  privateKeyPem: string;
  kid: string;
  uid: string;
  email: string;
  emailVerified?: boolean;
  projectId?: string;
  nowSec?: number;
  expOffsetSec?: number;
}): string {
  const nowSec = params.nowSec ?? 1_800_000_000;
  const projectId = params.projectId ?? SHARED_FIREBASE_PROJECT_ID;
  const header = { alg: 'RS256', typ: 'JWT', kid: params.kid };
  const payload = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    auth_time: nowSec - 60,
    iat: nowSec - 60,
    exp: nowSec + (params.expOffsetSec ?? 3600),
    sub: params.uid,
    user_id: params.uid,
    email: params.email,
    email_verified: params.emailVerified ?? true,
  };
  const encode = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const signingInput = `${encode(header)}.${encode(payload)}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(params.privateKeyPem).toString('base64url');
  return `${signingInput}.${signature}`;
}

test('two-client cross-access isolation blocks clientB from clientA briefs, files, revisions, reviews, and private fields', async () => {
  const clientA = { uid: 'client-a-uid', email: 'alice@studio-a.example', emailVerified: true };
  const clientB = { uid: 'client-b-uid', email: 'bob@studio-b.example', emailVerified: true };
  const briefA = {
    id: 'brief_client_a',
    clientUid: clientA.uid,
    clientEmail: clientA.email,
    clientEmailLower: clientA.email,
    status: 'Order Completed',
    paymentStatus: 'verified',
    proofApproved: true,
    acceptanceStatus: 'accepted',
    adminNotes: 'VIP client discount only',
    internalNotes: 'Margin calculation 42%',
    internalActivityLogs: [{ action: 'manual_verify', by: 'txrespect6@gmail.com' }],
    paymentVerifiedAt: '2026-11-01T00:00:00Z',
    paymentVerifiedBy: 'txrespect6@gmail.com',
    privateFilePath: 'briefs/client-a-uid/brief_client_a/deliverables/final.zip',
    storagePath: 'briefs/client-a-uid/brief_client_a/deliverables/final.zip',
    trackingToken: 'secret_token_should_not_exist',
  };

  assert.equal(isClientRecordOwner(briefA, clientA), true);
  assert.equal(isClientRecordOwner(briefA, clientB), false);

  const stripped = stripSensitiveInternalFields(briefA);
  for (const sensitiveKey of [
    'adminNotes',
    'internalNotes',
    'internalActivityLogs',
    'paymentVerifiedAt',
    'paymentVerifiedBy',
    'privateFilePath',
    'storagePath',
    'trackingToken',
  ]) {
    assert.equal(sensitiveKey in stripped, false, `Sensitive field ${sensitiveKey} must be stripped`);
  }
  assert.equal(stripped.status, 'Order Completed');

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /stripSensitiveInternalFields\(/);
  assert.match(portalSrc, /ensureVerifiedClientTokenClaims\(activeUser\)/);
  assert.match(portalSrc, /isClientRecordOwner\(brief,\s*currentUser\)/);

  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  assert.match(firestoreRules, /match \/files\/\{fileId\}[\s\S]*?allow get:[\s\S]*?isParentBriefOwner\(briefId\)/);
  assert.match(firestoreRules, /match \/reviews\/\{reviewId\}[\s\S]*?allow get:[\s\S]*?isParentBriefOwner\(briefId\)/);
  assert.match(firestoreRules, /match \/revisions\/\{revisionId\}[\s\S]*?allow get, list:[\s\S]*?isParentBriefOwner\(briefId\)/);
  assert.match(firestoreRules, /match \/internal\/\{internalId\}[\s\S]*?allow read, write: if isAdmin\(\)/);
});

test('chat normalization aligns client and admin message schemas with read receipts and clientEmail validation', () => {
  const clientPayload = buildNormalizedChatMessagePayload(
    {
      briefId: 'brief_chat_1',
      clientUid: 'client-a-uid',
      clientEmail: 'Alice@Studio-A.example',
      senderUid: 'client-a-uid',
      senderName: 'Alice',
      senderRole: 'client',
      kind: 'message',
      text: 'Attached payment screenshot',
      attachmentName: 'receipt.png',
      attachmentUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/receipt.png',
      attachmentContentType: 'image/png',
      attachmentSizeBytes: 2048,
    },
    'SERVER_TS'
  );

  assert.equal(clientPayload.clientEmail, 'alice@studio-a.example');
  assert.equal(clientPayload.senderUid, 'client-a-uid');
  assert.equal(clientPayload.senderId, 'client-a-uid');
  assert.equal(clientPayload.senderRole, 'client');
  assert.equal(clientPayload.text, 'Attached payment screenshot');
  assert.equal(clientPayload.content, 'Attached payment screenshot');
  assert.equal(clientPayload.createdAt, 'SERVER_TS');
  assert.equal(clientPayload.updatedAt, 'SERVER_TS');
  assert.ok(Array.isArray(clientPayload.attachments) && clientPayload.attachments.length === 1);
  assert.deepEqual(clientPayload.readReceipts, {
    clientUid: 'client-a-uid',
    clientReadAt: 'SERVER_TS',
    adminReadAt: null,
  });

  // Legacy Admin Panel message missing senderId/content/attachments/readReceipts still normalizes cleanly
  const normalizedAdminLegacy = normalizeChatMessageRecord(
    'msg_admin_1',
    {
      briefId: 'brief_chat_1',
      clientUid: 'client-a-uid',
      senderUid: 'admin-uid-1',
      senderName: 'Press Ready Art',
      senderRole: 'admin',
      kind: 'delivery_note',
      text: 'Watermarked proof is ready.',
      attachmentName: 'proof.png',
      attachmentUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/proof.png',
      internalNotes: 'must be stripped',
    },
    'brief_chat_1',
    'client-a-uid'
  );

  assert.equal(normalizedAdminLegacy.senderId, 'admin-uid-1');
  assert.equal(normalizedAdminLegacy.content, 'Watermarked proof is ready.');
  assert.equal(normalizedAdminLegacy.attachments.length, 1);
  assert.equal('internalNotes' in normalizedAdminLegacy, false);

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /buildNormalizedChatMessagePayload\(/);
  assert.match(portalSrc, /normalizeChatMessageRecord\(/);
  assert.match(portalSrc, /'readReceipts\.clientUid': activeUser\.uid/);
  assert.match(portalSrc, /'readReceipts\.clientReadAt': serverTimestamp\(\)/);
});

test('revision requests, explicit authenticated acceptance, and public tracking sanitization enforce strict rules', () => {
  const revPayload = buildClientRevisionUpdatePayload('Increase bleed margin on label edges by 2mm.');
  assert.equal(revPayload.status, 'Revision');
  assert.equal(revPayload.proofApproved, false);

  const acceptPayload = buildClientAcceptDeliveryPayload(true, 'client-a-uid');
  assert.equal(acceptPayload.status, 'Order Completed');
  assert.equal(acceptPayload.proofApproved, true);
  assert.equal(acceptPayload.acceptanceStatus, 'accepted');
  assert.equal(acceptPayload.acceptedByUid, 'client-a-uid');

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.equal((portalSrc.match(/doc\(db, 'briefs', brief\.id, 'revisions', revId\)/g) || []).length, 2);
  assert.match(portalSrc, /acceptedAt: serverTimestamp\(\)/);

  const blueprint = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'firebase-blueprint.json'), 'utf8')) as {
    entities?: {
      OrderTracking?: { properties?: Record<string, unknown> };
      InternalBriefAdminData?: { properties?: Record<string, unknown> };
      BriefRevisionRequest?: { properties?: Record<string, unknown> };
    };
  };
  assert.ok(blueprint.entities?.InternalBriefAdminData?.properties?.internalNotes);
  assert.ok(blueprint.entities?.BriefRevisionRequest?.properties?.note);

  const trackingProps = blueprint.entities?.OrderTracking?.properties || {};
  for (const forbiddenPublicField of [
    'finalFilesUrl',
    'finalFileUrl',
    'proofUrl',
    'proofImageUrl',
    'paymentLink',
    'paid',
    'paymentStatus',
    'revisionNote',
  ]) {
    assert.equal(
      forbiddenPublicField in trackingProps,
      false,
      `OrderTracking must not expose ${forbiddenPublicField}`
    );
  }

  const firestoreRules = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
  const orderTrackingFnMatch = firestoreRules.match(/function isValidOrderTracking\(data, tokenId\)[\s\S]*?\n    \}/);
  assert.ok(orderTrackingFnMatch);
  assert.match(orderTrackingFnMatch[0], /data\.keys\(\)\.hasOnly\(/);
  for (const forbiddenRuleField of ['finalFilesUrl', 'finalFileUrl', 'proofUrl', 'proofImageUrl', 'paymentLink', 'paid', 'paymentStatus']) {
    assert.equal(orderTrackingFnMatch[0].includes(forbiddenRuleField), false);
  }
});

test('backend verification API enforces RS256 Firebase JWT, owner isolation, payment + acceptance gating, SSRF blocking, and private downloads', async () => {
  assert.equal(isSafePublicHttpsDownloadUrl('https://firebasestorage.googleapis.com/v0/b/x/o/y.zip?alt=media'), true);
  assert.equal(isSafePublicHttpsDownloadUrl('https://127.0.0.1/secret.zip'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://10.0.0.5/internal.zip'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://service.internal/file.zip'), false);

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const nowSec = 1_800_000_000;
  const certsOverride = { 'test-kid-1': publicKey };

  const tokenClientA = createSignedTestFirebaseJwt({
    privateKeyPem: privateKey,
    kid: 'test-kid-1',
    uid: 'client-a-uid',
    email: 'alice@example.com',
    emailVerified: true,
    nowSec,
  });
  const tokenClientB = createSignedTestFirebaseJwt({
    privateKeyPem: privateKey,
    kid: 'test-kid-1',
    uid: 'client-b-uid',
    email: 'bob@example.com',
    emailVerified: true,
    nowSec,
  });
  const tokenUnverifiedA = createSignedTestFirebaseJwt({
    privateKeyPem: privateKey,
    kid: 'test-kid-1',
    uid: 'client-a-uid',
    email: 'alice@example.com',
    emailVerified: false,
    nowSec,
  });

  const verifiedA = await verifyFirebaseIdTokenString(tokenClientA, SHARED_FIREBASE_PROJECT_ID, {
    certsOverride,
    nowSec,
  });
  assert.equal(verifiedA.uid, 'client-a-uid');
  assert.equal(verifiedA.email, 'alice@example.com');

  await assert.rejects(
    verifyFirebaseIdTokenString(tokenUnverifiedA, SHARED_FIREBASE_PROJECT_ID, { certsOverride, nowSec }),
    /Verified email address is required/i
  );

  // Mock Firestore REST + Storage upstream responses for end-to-end HTTP verification
  const dbFixtures: Record<
    string,
    {
      briefFields: Record<string, unknown>;
      deliverableUrl: string;
    }
  > = {
    order_unpaid_accepted: {
      briefFields: {
        clientUid: { stringValue: 'client-a-uid' },
        clientEmail: { stringValue: 'alice@example.com' },
        status: { stringValue: 'Order Completed' },
        paymentStatus: { stringValue: 'pending' },
        proofApproved: { booleanValue: true },
        acceptanceStatus: { stringValue: 'accepted' },
      },
      deliverableUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/final-a.zip',
    },
    order_paid_unaccepted: {
      briefFields: {
        clientUid: { stringValue: 'client-a-uid' },
        clientEmail: { stringValue: 'alice@example.com' },
        status: { stringValue: 'Ready for Review' },
        paymentStatus: { stringValue: 'verified' },
        proofApproved: { booleanValue: false },
        acceptanceStatus: { stringValue: 'pending' },
      },
      deliverableUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/final-b.zip',
    },
    order_deleted: {
      briefFields: {
        clientUid: { stringValue: 'client-a-uid' },
        clientEmail: { stringValue: 'alice@example.com' },
        status: { stringValue: 'Order Completed' },
        paymentStatus: { stringValue: 'verified' },
        proofApproved: { booleanValue: true },
        clientDeletedAt: { timestampValue: '2026-11-01T00:00:00Z' },
      },
      deliverableUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/final-c.zip',
    },
    order_unlocked: {
      briefFields: {
        clientUid: { stringValue: 'client-a-uid' },
        clientEmail: { stringValue: 'alice@example.com' },
        status: { stringValue: 'Order Completed' },
        paymentStatus: { stringValue: 'verified' },
        proofApproved: { booleanValue: true },
        acceptanceStatus: { stringValue: 'accepted' },
        finalFilesUrl: {
          stringValue: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/pack.zip',
        },
      },
      deliverableUrl: 'https://firebasestorage.googleapis.com/v0/b/round-benefit-5zp2g.firebasestorage.app/o/final-unlocked.pdf',
    },
  };

  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('https://firestore.googleapis.com/')) {
      for (const [id, fixture] of Object.entries(dbFixtures)) {
        if (url.endsWith(`/documents/briefs/${id}`)) {
          return new Response(JSON.stringify({ fields: fixture.briefFields }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url.endsWith(`/documents/briefs/${id}:runQuery`)) {
          return new Response(
            JSON.stringify([
              {
                document: {
                  name: `projects/p/databases/d/documents/briefs/${id}/files/file_deliv_1`,
                  fields: {
                    category: { stringValue: 'deliverable' },
                    name: { stringValue: 'Print-Ready-Master.pdf' },
                    contentType: { stringValue: 'application/pdf' },
                    sizeBytes: { integerValue: '12' },
                    storagePath: { stringValue: 'briefs/client-a-uid/hidden/path.pdf' },
                    downloadUrl: { stringValue: fixture.deliverableUrl },
                  },
                },
              },
            ]),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      }
      return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
    }
    if (url.startsWith('https://firebasestorage.googleapis.com/')) {
      return new Response('PDF-BINARY-OK', {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      });
    }
    return new Response('Not found', { status: 404 });
  };

  const app = createApp({
    fetchImpl: mockFetch,
    certsOverride,
    nowSec: () => nowSec,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Missing token -> 401
    const resNoAuth = await fetch(`${baseUrl}/api/orders/order_unlocked/final-files/verify`);
    assert.equal(resNoAuth.status, 401);

    // 2. Unverified email claim -> 403
    const resUnverified = await fetch(`${baseUrl}/api/orders/order_unlocked/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenUnverifiedA}` },
    });
    assert.equal(resUnverified.status, 403);
    assert.equal(((await resUnverified.json()) as { reason: string }).reason, 'unverified_email');

    // 3. Cross-client access (Client B requesting Client A's unlocked order) -> 403 forbidden_not_owner
    const resCrossClient = await fetch(`${baseUrl}/api/orders/order_unlocked/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenClientB}` },
    });
    assert.equal(resCrossClient.status, 403);
    assert.equal(((await resCrossClient.json()) as { reason: string }).reason, 'forbidden_not_owner');

    const resCrossDownload = await fetch(
      `${baseUrl}/api/orders/order_unlocked/final-files/download?fileId=file_deliv_1`,
      { headers: { Authorization: `Bearer ${tokenClientB}` } }
    );
    assert.equal(resCrossDownload.status, 403);

    // 4. Unpaid + accepted -> 403 payment_required
    const resUnpaid = await fetch(`${baseUrl}/api/orders/order_unpaid_accepted/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenClientA}` },
    });
    assert.equal(resUnpaid.status, 403);
    assert.equal(((await resUnpaid.json()) as { reason: string }).reason, 'payment_required');

    // 5. Paid + unaccepted -> 403 acceptance_required
    const resUnaccepted = await fetch(`${baseUrl}/api/orders/order_paid_unaccepted/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenClientA}` },
    });
    assert.equal(resUnaccepted.status, 403);
    assert.equal(((await resUnaccepted.json()) as { reason: string }).reason, 'acceptance_required');

    // 6. Soft-deleted order -> 403 order_deleted
    const resDeleted = await fetch(`${baseUrl}/api/orders/order_deleted/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenClientA}` },
    });
    assert.equal(resDeleted.status, 403);
    assert.equal(((await resDeleted.json()) as { reason: string }).reason, 'order_deleted');

    // 7. Paid + accepted + owner -> 200 unlocked with zero private source URLs or storagePath leaked
    const resUnlocked = await fetch(`${baseUrl}/api/orders/order_unlocked/final-files/verify`, {
      headers: { Authorization: `Bearer ${tokenClientA}` },
    });
    assert.equal(resUnlocked.status, 200);
    const unlockedBody = (await resUnlocked.json()) as {
      unlocked: boolean;
      files: Array<Record<string, unknown>>;
      hasDirectFinalLink: boolean;
      directDownloadEndpoint: string;
    };
    assert.equal(unlockedBody.unlocked, true);
    assert.equal(unlockedBody.files.length, 1);
    assert.equal('sourceUrl' in unlockedBody.files[0], false);
    assert.equal('storagePath' in unlockedBody.files[0], false);
    assert.equal('downloadUrl' in unlockedBody.files[0], false);
    assert.equal(
      unlockedBody.files[0].downloadEndpoint,
      '/api/orders/order_unlocked/final-files/download?fileId=file_deliv_1'
    );
    assert.equal(unlockedBody.hasDirectFinalLink, true);
    assert.equal(unlockedBody.directDownloadEndpoint, '/api/orders/order_unlocked/final-files/download?direct=1');

    // 8. Authenticated final file download streams payload with no-store private cache headers
    const resDownload = await fetch(
      `${baseUrl}/api/orders/order_unlocked/final-files/download?fileId=file_deliv_1`,
      { headers: { Authorization: `Bearer ${tokenClientA}` } }
    );
    assert.equal(resDownload.status, 200);
    assert.equal(resDownload.headers.get('cache-control'), 'private, no-store, max-age=0');
    assert.match(resDownload.headers.get('content-disposition') || '', /attachment; filename="Print-Ready-Master\.pdf"/);
    assert.equal(await resDownload.text(), 'PDF-BINARY-OK');

    // 9. Pure decision helper sanity check
    const pureDecision = evaluateFinalFilesBackendAccess({
      briefId: 'order_unlocked',
      briefDoc: {
        clientUid: 'client-a-uid',
        clientEmail: 'alice@example.com',
        paymentStatus: 'verified',
        proofApproved: true,
      },
      deliverableDocs: [],
      caller: verifiedA,
    });
    assert.equal(pureDecision.allowed, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('brief save error handlers surface permission, quota, auth, and network errors accurately via describeFirebaseActionError', () => {
  assert.match(
    describeFirebaseActionError({ code: 'resource-exhausted', message: 'Quota exceeded.' }, 'save your brief'),
    /quota exceeded/i
  );
  assert.match(
    describeFirebaseActionError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }, 'save your brief'),
    /Permission denied/i
  );
  assert.match(
    describeFirebaseActionError({ code: 'unavailable', message: 'Network unavailable' }, 'save your brief'),
    /Network connection interrupted/i
  );

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.equal(
    portalSrc.includes('Could not save your brief. Please check your connection and try again.'),
    false
  );
  assert.equal(
    portalSrc.includes('Could not save brief. Please check your connection and retry.'),
    false
  );
  assert.equal(
    (portalSrc.match(/describeFirebaseActionError\([^,]+,\s*'save your brief'\)/g) || []).length,
    2
  );
});



