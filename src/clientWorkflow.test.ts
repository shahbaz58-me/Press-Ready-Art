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

test('final files require BOTH payment verification and delivery acceptance', () => {
  const finalUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/final-print-pack.zip';
  const proofUrl = 'https://storage.googleapis.com/round-benefit-5zp2g.appspot.com/proof.png';

  const matrix = [
    { status: 'Order Delivered', paid: false, proofApproved: false, expected: false },
    { status: 'Ready for Review', paid: true, proofApproved: false, expected: false },
    { status: 'Order Completed', paid: false, proofApproved: true, expected: false },
    { status: 'Files Delivered', paid: false, proofApproved: true, expected: false },
    { status: 'Order Completed', paid: true, proofApproved: true, expected: true },
    { status: 'Files Delivered', paymentVerified: true, proofApproved: false, expected: true },
    { status: 'Order Completed', paymentStatus: 'paid', proofApproved: false, expected: true },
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

test('brief.html Payment Pending UI has no Already Paid duplicate and routes Accept Delivery through modal', () => {
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  assert.equal(briefHtml.includes('Already paid'), false);
  assert.equal(briefHtml.includes('togglePaymentConfirmBtn'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmForm'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmedNotice'), false);

  assert.ok(
    briefHtml.includes(
      'After making your payment, please send a screenshot of your payment confirmation in the order chat so our team can verify it.'
    )
  );
  assert.match(briefHtml, /id="clientPayNowBtn"/);
  assert.match(briefHtml, /id="clientPaymentOrderMeta"/);
  assert.match(briefHtml, /id="acceptDeliveryModal"/);
  assert.match(briefHtml, /enables final file downloads/i);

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
