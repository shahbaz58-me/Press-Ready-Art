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
  validateClientUploadFile,
} from './clientWorkflow';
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

test('client portal enforces Admin UI separation, server-gated deliverable queries, and simplified deliverable storage access', () => {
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

  assert.match(storageRules, /\/briefs\/\{clientUid\}\/\{briefId\}\/deliverables\/\{fileName\}/);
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

