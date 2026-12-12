import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import ts from 'typescript';
import {
  buildClientAcceptDeliveryPayload,
  buildClientPaymentConfirmationMessage,
  buildClientRevisionUpdatePayload,
  buildNormalizedChatMessagePayload,
  CANONICAL_BRIEFS_TABLE,
  canDownloadFinalFiles,
  computeRevisionAllowance,
  describeSupabaseActionError,
  extractMessageText,
  extractOAuthCallbackErrorFromUrl,
  extractSupabaseErrorDetails,
  formatOAuthCallbackErrorMessage,
  getOAuthRedirectUrl,
  isAbortedOrTeardownError,
  isClientRecordOwner,
  isDeliveryAccepted,
  isImageAttachment,
  isOrderPaymentVerified,
  isPortalPagePath,
  isRealtimeConnectingStatus,
  isReviewStageStatus,
  isRevisionStageStatus,
  isTransientBriefFetchError,
  isValidExternalHttpsUrl,
  isVerifiedClientIdentity,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_REVISION_NOTE_LENGTH,
  MIN_REVISION_NOTE_LENGTH,
  normalizeChatMessageRecord,
  normalizeWorkflowStatus,
  resolveBriefsPanelViewState,
  resolveFinalFilesUrl,
  resolvePaymentBadgeState,
  resolveProofPreviewUrl,
  resolveQuotedPrice,
  sanitizePaymentConfirmationInput,
  sanitizeRevisionNote,
  shouldShowQuotePaymentPanel,
  stripSensitiveInternalFields,
  SUPABASE_PROJECT_ID,
  SUPABASE_PROJECT_URL,
  validateClientUploadFile,
} from './clientWorkflow';
import {
  resolveOAuthAuthorizationUrl,
  resolveProxiedSupabaseUrl,
  resolveSupabaseClientStorageKey,
  shouldUseSameOriginSupabaseProxy,
  supabaseBrowserFetch,
} from './supabase';
import {
  evaluateFinalFilesAccess,
  isSafePublicHttpsDownloadUrl,
} from './backendVerification';
import { createApp } from '../server';
import { buildBriefPayload, buildSupabaseBriefInsertPayload } from './briefFormShared';
import { getEmailJsConfigurationStatus } from './emailjsService';
import {
  formatCompactMessageNotification,
  isIncomingChatMessage,
  isIncomingMessageNotification,
} from './notificationService';
import { IncomingMessageSoundController } from './notificationSound';
import { SUPABASE_BUCKETS, resolveStorageLocation } from './supabaseStorage';

const WORKSPACE_ROOT = process.cwd();

test('Supabase remains the canonical portal backend and browser modules avoid Firebase dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  assert.ok(pkg.dependencies?.['@supabase/supabase-js']);

  assert.equal(SUPABASE_PROJECT_ID, 'gjafmjbsnkkoofxhybky');
  assert.equal(SUPABASE_PROJECT_URL, 'https://gjafmjbsnkkoofxhybky.supabase.co');
  assert.equal(CANONICAL_BRIEFS_TABLE, 'briefs');

  const supabaseSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/supabase.ts'), 'utf8');
  const workflowSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/supabaseWorkflow.ts'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  assert.match(supabaseSrc, /VITE_SUPABASE_URL/);
  assert.match(supabaseSrc, /VITE_SUPABASE_ANON_KEY/);
  assert.match(workflowSrc, /\.from\('briefs'\)/);
  assert.match(workflowSrc, /\.rpc\('is_admin'\)/);
  assert.match(workflowSrc, /\.rpc\('client_request_revision'/);
  assert.match(workflowSrc, /\.rpc\('client_accept_delivery'/);
  assert.match(portalSrc, /subscribeClientBriefs\(/);
  assert.match(adminSrc, /subscribeAllBriefsAdmin\(/);

  for (const [name, content] of [
    ['src/supabase.ts', supabaseSrc],
    ['src/supabaseWorkflow.ts', workflowSrc],
    ['src/portal.ts', portalSrc],
    ['src/admin.ts', adminSrc],
  ]) {
    assert.equal(/\bfirebase\b|\bfirestore\b/i.test(content), false, `Found Firebase reference in ${name}`);
  }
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

test('client ownership requires verified email and case-insensitive matching client_email/clientEmail across UID or admin-created records', () => {
  const verifiedUser = {
    uid: 'client-uid-1',
    email: 'Client@Example.com',
    emailVerified: true,
  };
  const verifiedViaSupabaseTimestamp = {
    id: 'client-uid-1',
    email: 'Client@Example.com',
    email_confirmed_at: '2026-11-01T00:00:00Z',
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
  assert.equal(isVerifiedClientIdentity(verifiedViaSupabaseTimestamp), true);

  const ownedSupabaseRow = {
    client_id: 'client-uid-1',
    client_email: 'client@example.com',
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

  assert.equal(isClientRecordOwner(ownedSupabaseRow, verifiedUser), true);
  assert.equal(isClientRecordOwner(ownedSupabaseRow, verifiedViaSupabaseTimestamp), true);
  assert.equal(isClientRecordOwner(adminCreatedUnclaimedRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(mismatchedUidSameEmailRecord, verifiedUser), true);
  assert.equal(isClientRecordOwner(ownedSupabaseRow, unverifiedUser), false);
  assert.equal(isClientRecordOwner(adminCreatedUnclaimedRecord, unverifiedUser), false);
  assert.equal(isClientRecordOwner(ownedSupabaseRow, otherUser), false);
  assert.equal(
    isClientRecordOwner(
      { client_id: 'client-uid-1', client_email: 'someoneelse@example.com' },
      verifiedUser
    ),
    false
  );
  assert.equal(isClientRecordOwner({ client_id: 'client-uid-1', client_email: '' }, verifiedUser), false);
});

test('brief creation payloads set Brief Submitted and omit admin-only commercial, payment, delivery, and tracking fields', () => {
  const sharedPayload = buildBriefPayload({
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

  assert.equal(sharedPayload.status, 'Brief Submitted');
  assert.equal(sharedPayload.clientUid, 'client-uid-1');
  assert.equal(sharedPayload.userId, 'client-uid-1');
  assert.equal(sharedPayload.clientEmail, 'client@example.com');
  assert.equal(sharedPayload.clientEmailLower, 'client@example.com');

  const supabaseInsert = buildSupabaseBriefInsertPayload('brief_test_1', {
    clientUid: ' client-uid-1 ',
    clientName: '  Alex Rivera  ',
    clientEmail: '  Alex@Studio.example  ',
    title: '  CMYK Packaging Dieline Cleanup  ',
    description: '  Prepare spot color layers and 3mm bleed for offset press.  ',
    serviceCategory: 'Print Production Ready',
    printMethod: 'Offset',
    specs: '300 DPI CMYK',
    numberOfItems: 2,
    artworkComplexity: 'Premium',
  });

  assert.equal(supabaseInsert.id, 'brief_test_1');
  assert.equal(supabaseInsert.client_id, 'client-uid-1');
  assert.equal(supabaseInsert.client_name, 'Alex Rivera');
  assert.equal(supabaseInsert.client_email, 'alex@studio.example');
  assert.equal(supabaseInsert.status, 'Brief Submitted');
  assert.equal(supabaseInsert.brief_data.numberOfItems, 2);
  assert.equal(supabaseInsert.brief_data.artworkComplexity, 'Premium');

  const forbiddenClientCreationFields = [
    'paid',
    'paymentVerified',
    'paymentStatus',
    'payment_status',
    'payment_verified_at',
    'payment_verified_by',
    'quotedPrice',
    'quoteAmount',
    'quote_amount',
    'currency',
    'paymentLink',
    'payment_link',
    'deliveryTime',
    'delivery_time',
    'numberOfRevisions',
    'number_of_revisions',
    'proofApproved',
    'accepted_at',
    'accepted_by',
    'proofImageUrl',
    'proofUrl',
    'finalFileUrl',
    'finalFilesUrl',
    'trackingToken',
    'revisionFeedback',
    'revisionNote',
    'revision_note',
    'admin_notes',
  ];
  for (const field of forbiddenClientCreationFields) {
    assert.equal(field in sharedPayload, false, `Unexpected admin field ${field} in shared payload`);
    assert.equal(field in (supabaseInsert as Record<string, unknown>), false, `Unexpected admin field ${field} in Supabase insert`);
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
  assert.equal(isDeliveryAccepted({ accepted_at: '2026-11-01T00:00:00Z' }), true);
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
  assert.equal(isOrderPaymentVerified({ payment_status: 'pending' }), false);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'none' }), false);
  assert.equal(isOrderPaymentVerified({ paymentStatus: 'verified' }), true);
  assert.equal(isOrderPaymentVerified({ payment_status: 'verified' }), true);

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
  const finalUrl = 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/deliverables/final-print-pack.zip';
  const proofUrl = 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/deliverables/proof.png';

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

test('client portal separates proof previews from unlocked deliverables and resolves private Supabase storage buckets', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  assert.equal(portalSrc.includes('admin.html'), false);
  assert.match(portalSrc, /syncDeliverablesSubscription\(brief\)/);
  assert.match(portalSrc, /row\.is_preview === true/);
  assert.match(portalSrc, /row\.is_preview !== true/);
  assert.match(portalSrc, /createPrivateDownloadUrl\(/);
  assert.match(portalSrc, /evaluateFinalFilesAccess\(/);

  assert.match(adminSrc, /checkIsAdmin\(\)/);
  assert.match(adminSrc, /is_preview:\s*true/);
  assert.match(adminSrc, /is_preview:\s*false/);

  assert.deepEqual(
    resolveStorageLocation('brief-references/client-1/brief-1/ref.png', SUPABASE_BUCKETS.deliverables),
    { bucket: 'brief-references', path: 'client-1/brief-1/ref.png' }
  );
  assert.deepEqual(
    resolveStorageLocation('deliverables/client-1/brief-1/final.zip', SUPABASE_BUCKETS.references),
    { bucket: 'deliverables', path: 'client-1/brief-1/final.zip' }
  );
  assert.deepEqual(
    resolveStorageLocation('client-1/brief-1/plain.pdf', SUPABASE_BUCKETS.deliverables),
    { bucket: 'deliverables', path: 'client-1/brief-1/plain.pdf' }
  );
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
      'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/brief-references/receipt.webp?token=abc'
    ),
    true
  );
  assert.equal(isImageAttachment('final-artwork.zip', 'https://example.com/final-artwork.zip'), false);
  assert.equal(isImageAttachment('invoice.pdf', 'https://example.com/invoice.pdf'), false);
});

test('brief.html Payment Pending UI has single payment status badge, concise instruction, and routes Accept Delivery & Revisions through Supabase RPCs', () => {
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  assert.equal(briefHtml.includes('Already paid'), false);
  assert.equal(briefHtml.includes('togglePaymentConfirmBtn'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmForm'), false);
  assert.equal(briefHtml.includes('clientPaymentConfirmedNotice'), false);
  assert.equal(briefHtml.includes('detailBriefPaymentBadge'), false);
  assert.equal(briefHtml.includes('detailBriefQuoteAmount'), false);
  assert.equal(briefHtml.includes('detailBriefPaymentStatusText'), false);

  assert.match(briefHtml, /id="portalGoogleSignInBtn"/);
  assert.match(briefHtml, /id="portalLinkedInSignInBtn"/);
  assert.match(briefHtml, /id="clientPayNowBtn"/);
  assert.match(briefHtml, /id="clientPaymentOrderMeta"/);
  assert.match(briefHtml, /id="clientPaymentPanelStatusLabel"/);
  assert.match(briefHtml, /id="acceptDeliveryModal"/);
  assert.match(briefHtml, /enables final file downloads/i);

  assert.match(
    portalSrc,
    /if \(\s*showPayment &&\s*\(brief\.status === 'Payment Pending' \|\| brief\.status === 'Quote Ready'\)\s*\)\s*\{\s*detailStatusBadgeEl\.className = 'hidden';/
  );
  assert.match(
    portalSrc,
    /proofApproveUnlockBtn\?\.addEventListener\('click',\s*\(\)\s*=>\s*\{[\s\S]*?openAcceptDeliveryModal\(brief\)/
  );
  assert.match(portalSrc, /await acceptLatestDelivery\(orderId\)/);
  assert.match(portalSrc, /await requestClientRevision\(brief\.id,\s*sanitized\.note\)/);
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

test('optional reference upload failure does not fail saved brief, and client/admin panels stay synced with Supabase', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  assert.match(portalSrc, /catch \(storageErr\)\s*\{[\s\S]*?storageWarning =/);
  assert.match(portalSrc, /catch \(fileErr\)\s*\{[\s\S]*?modalStorageWarning =/);

  assert.match(portalSrc, /subscribeClientBriefs\(/);
  assert.match(portalSrc, /if \(!isClientRecordOwner\(row,\s*activeUser\)\) continue;/);
  assert.match(portalSrc, /await createBrief\(/);

  assert.match(adminSrc, /subscribeAllBriefsAdmin\(/);
  assert.match(adminSrc, /normalizeWorkflowStatus\(/);
  assert.match(adminSrc, /const activeBriefs = allBriefs\.filter\(\(b\) => !b\.clientDeletedAt\)/);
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
  assert.match(adminSrc, /subscribeNotifications\(\s*user\.uid/);
  assert.match(adminSrc, /isIncomingMessageNotification\(item,\s*user\.uid,\s*'admin'\)/);
  assert.match(adminSrc, /extractMessageText\(row/);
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

test('client Payment Card clears & hides on verification while Admin preserves payment_verified_at & payment_verified_by', () => {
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

  assert.match(adminSrc, /payment_verified_at:\s*nowIso/);
  assert.match(adminSrc, /payment_verified_by:\s*currentUser\.uid/);
  assert.match(adminSrc, /paymentVerifiedBy:\s*\(currentUser\.email \|\| currentUser\.uid\)\.slice\(0,\s*180\)/);
  assert.match(adminSrc, /const isBriefSwitch = brief\.id !== subscribedAdminBriefId;/);
  assert.match(adminSrc, /if \(isBriefSwitch \|\| !isAdminStatusFormDirty\)/);
  assert.match(adminSrc, /if \(isBriefSwitch\) \{\s*subscribedAdminBriefId = brief\.id;/);
});

test('Studio Chat decouples attachments from text sends, reconciles immediately via listMessages, and maps Supabase error codes', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  assert.match(portalSrc, /describeSupabaseActionError\(err,\s*'send message'\)/);
  assert.equal(portalSrc.includes('Message sent, but brief summary sync was skipped'), false);

  assert.match(adminHtml, /id="adminMessageAttachment"/);
  assert.match(adminHtml, /id="adminMessageError"/);
  assert.match(adminSrc, /describeSupabaseActionError\(err,\s*'send message'\)/);
  assert.match(adminSrc, /const latestRows = await listMessages\(brief\.id\)/);

  assert.match(
    describeSupabaseActionError({ code: '42501', message: 'new row violates row-level security policy' }, 'send message'),
    /Permission denied/i
  );
  assert.match(
    describeSupabaseActionError({ code: 'permission-denied' }, 'accept delivery'),
    /Permission denied/i
  );
  assert.match(
    describeSupabaseActionError({ status: 401, code: 'PGRST301', message: 'JWT expired' }, 'send message'),
    /Authentication required/i
  );
  assert.match(
    describeSupabaseActionError({ status: 413, message: 'Payload too large' }, 'upload attachment'),
    /exceeds storage size limits/i
  );
  assert.match(
    describeSupabaseActionError({ status: 429, message: 'Rate limit exceeded' }, 'save your brief'),
    /Too many verification requests/i
  );
  assert.match(
    describeSupabaseActionError(new Error('Failed to fetch'), 'save your brief'),
    /Network connection interrupted/i
  );
  assert.match(
    describeSupabaseActionError(new Error('Supabase is not configured'), 'load briefs'),
    /VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY/
  );
});

test('two-client cross-access isolation blocks clientB from clientA briefs, private fields, and deliverable previews', () => {
  const clientA = { uid: 'client-a-uid', email: 'alice@studio-a.example', emailVerified: true };
  const clientB = { uid: 'client-b-uid', email: 'bob@studio-b.example', emailVerified: true };
  const briefA = {
    id: 'brief_client_a',
    client_id: clientA.uid,
    client_email: clientA.email,
    status: 'Order Completed',
    payment_status: 'verified',
    accepted_at: '2026-11-01T00:00:00Z',
    adminNotes: 'VIP client discount only',
    admin_notes: 'Margin calculation 42%',
    internalNotes: 'Do not leak to client',
    internalActivityLogs: [{ action: 'manual_verify', by: 'studio@example.com' }],
    paymentVerifiedAt: '2026-11-01T00:00:00Z',
    payment_verified_at: '2026-11-01T00:00:00Z',
    paymentVerifiedBy: 'studio@example.com',
    payment_verified_by: 'studio@example.com',
    privateFilePath: 'deliverables/client-a-uid/brief_client_a/final.zip',
    storagePath: 'deliverables/client-a-uid/brief_client_a/final.zip',
    storage_path: 'deliverables/client-a-uid/brief_client_a/final.zip',
    trackingToken: 'secret_token_should_not_exist',
  };

  assert.equal(isClientRecordOwner(briefA, clientA), true);
  assert.equal(isClientRecordOwner(briefA, clientB), false);

  const stripped = stripSensitiveInternalFields(briefA);
  for (const sensitiveKey of [
    'adminNotes',
    'admin_notes',
    'internalNotes',
    'internalActivityLogs',
    'paymentVerifiedAt',
    'payment_verified_at',
    'paymentVerifiedBy',
    'payment_verified_by',
    'privateFilePath',
    'storagePath',
    'storage_path',
    'trackingToken',
  ]) {
    assert.equal(sensitiveKey in stripped, false, `Sensitive field ${sensitiveKey} must be stripped`);
  }
  assert.equal(stripped.status, 'Order Completed');

  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /stripSensitiveInternalFields\(/);
  assert.match(portalSrc, /isClientRecordOwner\(brief,\s*currentUser\)/);
});

test('chat normalization aligns client and admin message schemas with read receipts and lowercase clientEmail', () => {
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
      attachmentUrl: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/brief-references/receipt.png',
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
  assert.ok(Array.isArray(clientPayload.attachments) && clientPayload.attachments.length === 1);
  assert.deepEqual(clientPayload.readReceipts, {
    clientUid: 'client-a-uid',
    clientReadAt: 'SERVER_TS',
    adminReadAt: null,
  });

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
      attachmentUrl: 'https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/deliverables/proof.png',
      internalNotes: 'must be stripped',
    },
    'brief_chat_1',
    'client-a-uid'
  );

  assert.equal(normalizedAdminLegacy.senderId, 'admin-uid-1');
  assert.equal(normalizedAdminLegacy.content, 'Watermarked proof is ready.');
  assert.equal(normalizedAdminLegacy.attachments.length, 1);
  assert.equal('internalNotes' in normalizedAdminLegacy, false);
});

test('evaluateFinalFilesAccess and server /api/health enforce gating rules, SSRF safety, and preview exclusion', async () => {
  assert.equal(
    isSafePublicHttpsDownloadUrl('https://gjafmjbsnkkoofxhybky.supabase.co/storage/v1/object/sign/deliverables/file.zip'),
    true
  );
  assert.equal(isSafePublicHttpsDownloadUrl('https://127.0.0.1/secret.zip'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://10.0.0.5/internal.zip'), false);
  assert.equal(isSafePublicHttpsDownloadUrl('https://service.internal/file.zip'), false);

  const callerA = { uid: 'client-a-uid', email: 'alice@example.com', emailVerified: true };
  const callerB = { uid: 'client-b-uid', email: 'bob@example.com', emailVerified: true };
  const callerUnverified = { uid: 'client-a-uid', email: 'alice@example.com', emailVerified: false };

  const sampleDeliverables = [
    {
      id: 'preview_1',
      data: {
        is_preview: true,
        name: 'watermarked-proof.png',
        size_bytes: 1024,
        content_type: 'image/png',
        storage_path: 'deliverables/client-a-uid/order_unlocked/watermarked-proof.png',
      },
    },
    {
      id: 'final_1',
      data: {
        is_preview: false,
        name: 'Print-Ready-Master.pdf',
        size_bytes: 4096,
        content_type: 'application/pdf',
        storage_path: 'deliverables/client-a-uid/order_unlocked/Print-Ready-Master.pdf',
      },
    },
  ];

  // 1. Unauthenticated -> 401
  const noAuth = evaluateFinalFilesAccess({
    briefId: 'order_unlocked',
    briefDoc: { client_id: 'client-a-uid', client_email: 'alice@example.com' },
    deliverableDocs: sampleDeliverables,
    caller: null,
  });
  assert.equal(noAuth.allowed, false);
  assert.equal(noAuth.statusCode, 401);
  assert.equal(noAuth.reason, 'unauthenticated');

  // 2. Unverified email -> 403
  const unverified = evaluateFinalFilesAccess({
    briefId: 'order_unlocked',
    briefDoc: { client_id: 'client-a-uid', client_email: 'alice@example.com' },
    deliverableDocs: sampleDeliverables,
    caller: callerUnverified,
  });
  assert.equal(unverified.allowed, false);
  assert.equal(unverified.statusCode, 403);
  assert.equal(unverified.reason, 'unverified_email');

  // 3. Cross-client access -> 403 forbidden_not_owner
  const crossClient = evaluateFinalFilesAccess({
    briefId: 'order_unlocked',
    briefDoc: {
      client_id: 'client-a-uid',
      client_email: 'alice@example.com',
      payment_status: 'verified',
      accepted_at: '2026-11-01T00:00:00Z',
    },
    deliverableDocs: sampleDeliverables,
    caller: callerB,
  });
  assert.equal(crossClient.allowed, false);
  assert.equal(crossClient.statusCode, 403);
  assert.equal(crossClient.reason, 'forbidden_not_owner');

  // 4. Soft-deleted order -> 403 order_deleted
  const deleted = evaluateFinalFilesAccess({
    briefId: 'order_deleted',
    briefDoc: {
      client_id: 'client-a-uid',
      client_email: 'alice@example.com',
      payment_status: 'verified',
      accepted_at: '2026-11-01T00:00:00Z',
      clientDeletedAt: '2026-11-02T00:00:00Z',
    },
    deliverableDocs: sampleDeliverables,
    caller: callerA,
  });
  assert.equal(deleted.allowed, false);
  assert.equal(deleted.statusCode, 403);
  assert.equal(deleted.reason, 'order_deleted');

  // 5. Unpaid + accepted -> 403 payment_required
  const unpaid = evaluateFinalFilesAccess({
    briefId: 'order_unpaid',
    briefDoc: {
      client_id: 'client-a-uid',
      client_email: 'alice@example.com',
      payment_status: 'pending',
      accepted_at: '2026-11-01T00:00:00Z',
    },
    deliverableDocs: sampleDeliverables,
    caller: callerA,
  });
  assert.equal(unpaid.allowed, false);
  assert.equal(unpaid.statusCode, 403);
  assert.equal(unpaid.reason, 'payment_required');

  // 6. Paid + unaccepted -> 403 acceptance_required
  const unaccepted = evaluateFinalFilesAccess({
    briefId: 'order_unaccepted',
    briefDoc: {
      client_id: 'client-a-uid',
      client_email: 'alice@example.com',
      payment_status: 'verified',
      status: 'Ready for Review',
      proofApproved: false,
    },
    deliverableDocs: sampleDeliverables,
    caller: callerA,
  });
  assert.equal(unaccepted.allowed, false);
  assert.equal(unaccepted.statusCode, 403);
  assert.equal(unaccepted.reason, 'acceptance_required');

  // 7. Paid + accepted + owner -> 200 unlocked, excludes is_preview === true files
  const unlocked = evaluateFinalFilesAccess({
    briefId: 'order_unlocked',
    briefDoc: {
      client_id: 'client-a-uid',
      client_email: 'alice@example.com',
      payment_status: 'verified',
      accepted_at: '2026-11-01T00:00:00Z',
    },
    deliverableDocs: sampleDeliverables,
    caller: callerA,
  });
  assert.equal(unlocked.allowed, true);
  assert.equal(unlocked.statusCode, 200);
  assert.equal(unlocked.files.length, 1);
  assert.equal(unlocked.files[0].id, 'final_1');
  assert.equal(unlocked.files[0].name, 'Print-Ready-Master.pdf');

  // 8. Express health endpoint reports Supabase backend
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; backend: string };
    assert.equal(body.ok, true);
    assert.equal(body.backend, 'supabase');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('client interface enforces Email OTP + Google + LinkedIn modal order, removes Apple & password fields, preserves legal pages & client scope', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const privacyPolicyHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'privacy-policy.html'), 'utf8');
  const termsOfServiceHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'terms-of-service.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'server.ts'), 'utf8');
  const viteConfigSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'vite.config.ts'), 'utf8');

  // Zero admin login links or buttons on client pages
  for (const [name, content] of [
    ['index.html', indexHtml],
    ['brief.html', briefHtml],
    ['privacy-policy.html', privacyPolicyHtml],
    ['terms-of-service.html', termsOfServiceHtml],
  ]) {
    assert.equal(
      /admin\.html|admin login|admin sign in/i.test(content),
      false,
      `Unexpected admin link found in ${name}`
    );
  }

  // Legal pages routes, builds, and global footer links
  assert.match(serverSrc, /\/privacy-policy/);
  assert.match(serverSrc, /\/terms-of-service/);
  assert.match(viteConfigSrc, /privacy-policy\.html/);
  assert.match(viteConfigSrc, /terms-of-service\.html/);
  assert.doesNotMatch(viteConfigSrc, /admin:\s*path\.resolve\(__dirname,\s*['"]admin\.html['"]\)/);

  assert.match(privacyPolicyHtml, /txrespect6@gmail\.com/);
  assert.match(
    privacyPolicyHtml,
    /<!--email_off-->\s*<a href="mailto:txrespect6@gmail\.com"[\s\S]*?>txrespect6@gmail\.com<\/a>\s*<!--\/email_off-->/,
    'Privacy Policy contact email must be excluded from Cloudflare Email Address Obfuscation'
  );
  assert.match(
    termsOfServiceHtml,
    /<!--email_off-->\s*<a href="mailto:txrespect6@gmail\.com"[\s\S]*?>txrespect6@gmail\.com<\/a>\s*<!--\/email_off-->/,
    'Terms contact email must be excluded from Cloudflare Email Address Obfuscation'
  );
  assert.match(privacyPolicyHtml, /Payoneer/i);
  assert.match(privacyPolicyHtml, /Supabase/i);
  // Public payment claims must match the implemented quote -> Payoneer link/proof -> manual verification flow.
  assert.match(indexHtml, /Payment details after quote approval/);
  assert.doesNotMatch(indexHtml, /Stripe|PayPal/i, 'Homepage must not advertise unsupported Stripe or PayPal checkout');
  const paymentFaqAnswer = 'Digital proofs are shared inside Your Order for review. This website does not process payments or collect card or bank credentials. After quote approval, our team adds payment instructions or an external payment link to Your Order where applicable; the current portal supports Payoneer payment links. We manually verify payment confirmation before production proceeds and final files are released.';
  assert.equal(indexHtml.split(paymentFaqAnswer).length - 1, 2, 'Visible FAQ and FAQ schema must share the same payment explanation');
  assert.match(privacyPolicyHtml, /external payment link[\s\S]*?current client portal supports Payoneer links/i);
  assert.match(privacyPolicyHtml, /manually verifies the confirmation/i);
  assert.doesNotMatch(privacyPolicyHtml, /Stripe|PayPal|PCI-compliant|multiple gateways/i);
  assert.match(termsOfServiceHtml, /current portal supports Payoneer links/i);
  assert.match(termsOfServiceHtml, /manually verifies payment before production proceeds/i);
  assert.doesNotMatch(termsOfServiceHtml, /Stripe|PayPal|Multi-Gateway/i);
  assert.match(termsOfServiceHtml, /Vector Conversion|Vector Tracing/i);
  assert.match(termsOfServiceHtml, /Digitizing/i);
  assert.match(termsOfServiceHtml, /Revision Policy/i);
  assert.match(termsOfServiceHtml, /Quote-to-Pay/i);
  assert.match(termsOfServiceHtml, /Ownership/i);

  for (const [name, content] of [
    ['index.html', indexHtml],
    ['brief.html', briefHtml],
    ['privacy-policy.html', privacyPolicyHtml],
    ['terms-of-service.html', termsOfServiceHtml],
  ]) {
    assert.match(content, /href="\/privacy-policy"/, `Missing /privacy-policy link in ${name}`);
    assert.match(content, /href="\/terms-of-service"/, `Missing /terms-of-service link in ${name}`);
  }

  // Exact Login/Signup modal order: (1) Top Email + 6-digit OTP -> (2) OR CONTINUE WITH -> (3) Google & LinkedIn; Zero Apple or password fields
  assert.match(portalSrc, /signInWithOtp\(/);
  assert.match(portalSrc, /verifyOtp\(\{\s*email:\s*cleanEmail,\s*token:\s*cleanToken,\s*type:\s*'email'/);
  assert.match(portalSrc, /signInWithOAuth\(\{\s*provider:\s*'google'/);
  assert.match(portalSrc, /signInWithOAuth\(\{\s*provider:\s*'linkedin_oidc'/);

  assert.match(
    portalSrc,
    /id="modalEmailOtpForm"[\s\S]*?Send 6-Digit OTP[\s\S]*?id="modalOtpVerifyForm"[\s\S]*?id="modalOtpCodeInput"[\s\S]*?OR CONTINUE WITH[\s\S]*?id="modalGoogleSignInBtn"[\s\S]*?Continue with Google[\s\S]*?id="modalLinkedInSignInBtn"[\s\S]*?Continue with LinkedIn/
  );
  assert.match(briefHtml, /id="portalGoogleSignInBtn"[\s\S]*?Continue with Google/);
  assert.equal(/Magic Link|magic link/i.test(portalSrc), false, 'Email login UI must be OTP-only');
  assert.match(briefHtml, /id="portalLinkedInSignInBtn"[\s\S]*?Continue with LinkedIn/);

  assert.equal(/triggerAppleSignIn|modalAppleSignInBtn|portalAppleSignInBtn|provider:\s*'apple'/i.test(portalSrc), false);
  assert.equal(/portalAppleSignInBtn|Continue with Apple/i.test(briefHtml), false);
  assert.equal(/type=["']password["']/i.test(portalSrc + briefHtml + indexHtml), false);

  // Client Scope: only view own orders, submit new briefs, send messages in order chat, request revisions, accept delivery
  assert.match(portalSrc, /subscribeClientBriefs\(/);
  assert.match(portalSrc, /isClientRecordOwner\(row,\s*activeUser\)/);
  assert.match(portalSrc, /buildSupabaseBriefInsertPayload\(/);
  assert.match(portalSrc, /await createBrief\(/);
  assert.match(portalSrc, /await addMessage\(/);
  assert.match(portalSrc, /await requestClientRevision\(/);
  assert.match(portalSrc, /await acceptLatestDelivery\(/);
});




test('authentication errors explain production 401, OTP rate-limit, expired OTP, and OAuth errors accurately', () => {
  const invalidProductionKey = describeSupabaseActionError(
    { status: 401, message: 'Unauthorized' },
    'send email OTP and code'
  );
  assert.match(invalidProductionKey, /production sign-in request/i);

  const rateLimitedOtp = describeSupabaseActionError(
    { status: 429, code: 'over_email_send_rate_limit', message: 'Too many requests' },
    'send email OTP and code'
  );
  assert.match(rateLimitedOtp, /too many verification requests/i);

  const expiredOtp = describeSupabaseActionError(
    { code: 'otp_expired', message: 'Token has expired' },
    'verify email code'
  );
  assert.match(expiredOtp, /verification code has expired or is invalid/i);

  const oauthError = describeSupabaseActionError(
    { code: 'oauth_error', message: 'Provider error' },
    'sign in with Google'
  );
  assert.match(oauthError, /social sign-in could not complete/i);

  // Distinct auth error codes must NOT collapse into "expired or invalid"
  const badOtp = describeSupabaseActionError(
    { status: 403, code: 'bad_otp', message: 'Invalid OTP' },
    'verify email code'
  );
  assert.match(badOtp, /does not match/i);

  const flowStateExpired = describeSupabaseActionError(
    { status: 400, code: 'flow_state_not_found', message: 'Flow state not found' },
    'verify email code'
  );
  assert.match(flowStateExpired, /verification session expired/i);

  const signupDisabled = describeSupabaseActionError(
    { status: 422, code: 'signup_disabled', message: 'Signups not allowed for otp' },
    'send email OTP and code'
  );
  assert.match(signupDisabled, /signups via email otp are currently disabled/i);

  const otpDisabled = describeSupabaseActionError(
    { status: 422, code: 'email_provider_disabled', message: 'Email logins are disabled' },
    'send email OTP and code'
  );
  assert.match(otpDisabled, /email otp sign-in is disabled/i);

  const serverError = describeSupabaseActionError(
    { status: 503, message: 'Service Unavailable' },
    'verify email code'
  );
  assert.match(serverError, /HTTP 503/);

  const parsed = extractSupabaseErrorDetails({
    status: 403,
    error_code: 'otp_expired',
    msg: 'Token has expired or is invalid',
  });
  assert.deepEqual(parsed, {
    code: 'otp_expired',
    status: 403,
    message: 'Token has expired or is invalid',
  });
});

test('portal OTP flow prevents duplicate requests, preserves leading-zero string tokens, and captures safe diagnostics', () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /isSendingEmailOtp/);
  assert.match(portalSrc, /isVerifyingEmailOtp/);
  assert.match(portalSrc, /otpSendRequestCount/);
  assert.match(portalSrc, /export function getLastAuthDiagnostics/);
  assert.match(portalSrc, /shouldCreateUser:\s*true/);
  assert.doesNotMatch(portalSrc, /signInWithOtp\(\{[\s\S]*?emailRedirectTo/);
  assert.match(portalSrc, /String\(token \?\? ''\)\.replace\(\/\\s\+\/g,\s*''\)\.trim\(\)/);
});

test('client website interaction styles and scripts cover all client pages without touching admin panel', () => {
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const privacyPolicyHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'privacy-policy.html'), 'utf8');
  const termsHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'terms-of-service.html'), 'utf8');
  const privacyHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'privacy.html'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');

  for (const [name, html] of [
    ['index.html', indexHtml],
    ['brief.html', briefHtml],
    ['privacy-policy.html', privacyPolicyHtml],
    ['terms-of-service.html', termsHtml],
    ['privacy.html', privacyHtml],
  ]) {
    assert.match(html, /<html[^>]*data-pra-client="true"/, `${name} must opt into scoped client interactions`);
    assert.match(html, /src="\/agency-animations\.js"/, `${name} must load /agency-animations.js`);
  }

  assert.doesNotMatch(adminHtml, /data-pra-client="true"/);
  assert.doesNotMatch(adminHtml, /agency-animations\.js/);
  assert.doesNotMatch(indexHtml, /<footer[\s\S]*hover:text-white/);

  assert.match(cssSrc, /html\[data-pra-client="true"\]/);
  assert.match(cssSrc, /:focus-visible/);
  assert.match(cssSrc, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(cssSrc, /\.pra-pressed/);
  assert.match(cssSrc, /\.pra-ripple-layer/);
  assert.match(cssSrc, /\.pra-ripple-wave/);
  assert.match(cssSrc, /\.pra-dropzone-active/);
  assert.match(cssSrc, /touch-action:\s*manipulation/);
  assert.match(cssSrc, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.pra-ripple-wave[\s\S]*display:\s*none !important/);

  assert.match(animSrc, /function initInteractiveFeedback\(/);
  assert.match(animSrc, /prefers-reduced-motion: reduce/);
  assert.match(animSrc, /pointerdown/);
  assert.match(animSrc, /keydown/);
});

test('interactive feedback engine applies pressed state & non-clipping ripple, skips disabled/labels, and respects reduced motion', () => {
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  class MockClassList {
    private tokens = new Set<string>();
    constructor(initial = '') {
      initial.split(/\s+/).filter(Boolean).forEach((t) => this.tokens.add(t));
    }
    add(...items: string[]) {
      items.forEach((i) => this.tokens.add(i));
    }
    remove(...items: string[]) {
      items.forEach((i) => this.tokens.delete(i));
    }
    toggle(item: string, force?: boolean) {
      if (force === undefined) {
        if (this.tokens.has(item)) this.tokens.delete(item);
        else this.tokens.add(item);
      } else if (force) {
        this.tokens.add(item);
      } else {
        this.tokens.delete(item);
      }
    }
    contains(item: string) {
      return this.tokens.has(item);
    }
    toString() {
      return Array.from(this.tokens).join(' ');
    }
  }

  class MockEl {
    nodeType = 1;
    tagName: string;
    id = '';
    classList: MockClassList;
    attributes = new Map<string, string>();
    dataset: Record<string, string> = {};
    style: Record<string, string> = {};
    children: MockEl[] = [];
    parent: MockEl | null = null;
    private selectorMatches: Set<string>;

    constructor(tagName: string, classes = '', matches: string[] = []) {
      this.tagName = tagName.toUpperCase();
      this.classList = new MockClassList(classes);
      this.selectorMatches = new Set(matches);
    }
    get className() {
      return this.classList.toString();
    }
    set className(v: string) {
      this.classList = new MockClassList(v);
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, v);
      if (k === 'id') this.id = v;
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    appendChild(child: MockEl) {
      child.parent = this;
      this.children.push(child);
      return child;
    }
    remove() {
      if (!this.parent) return;
      this.parent.children = this.parent.children.filter((c) => c !== this);
      this.parent = null;
    }
    getBoundingClientRect() {
      return { left: 10, top: 10, width: 140, height: 42 };
    }
    matches(sel: string) {
      return sel
        .split(',')
        .map((s) => s.trim())
        .some((part) => {
          if (this.selectorMatches.has(part)) return true;
          if (part.startsWith('#') && this.id === part.slice(1)) return true;
          if (part === 'button' && this.tagName === 'BUTTON') return true;
          if (part === '[role="option"]' && this.getAttribute('role') === 'option') return true;
          if (part === 'label[for]' && this.tagName === 'LABEL' && this.hasAttribute('for')) return true;
          return false;
        });
    }
    closest(sel: string): MockEl | null {
      const parts = sel.split(',').map((s) => s.trim());
      for (const p of parts) {
        if (this.matches(p)) return this;
      }
      return null;
    }
    querySelector(sel: string): MockEl | null {
      if (sel === ':scope > .pra-ripple-layer') {
        return this.children.find((c) => c.classList.contains('pra-ripple-layer')) || null;
      }
      return null;
    }
    querySelectorAll() {
      return [];
    }
    addEventListener() {}
    contains(other: MockEl | null) {
      return other === this;
    }
  }

  let reducedMotion = false;
  const docListeners = new Map<string, Array<(evt: unknown) => void>>();
  const docEl = new MockEl('html');
  const bodyEl = new MockEl('body');

  const btn = new MockEl('button', 'px-5 py-2.5 rounded-full btn-emerald-gradient', ['button']);
  const disabledBtn = new MockEl('button', 'px-5 py-2.5 rounded-full btn-emerald-gradient', ['button']);
  disabledBtn.setAttribute('disabled', '');
  const plainLabel = new MockEl('label', 'block text-xs font-semibold', ['label[for]']);
  plainLabel.setAttribute('for', 'briefTitleInput');
  const dropzone = new MockEl('label', 'px-4 py-3 rounded-xl cursor-pointer', ['#briefFileDropzone', 'label[for]']);
  dropzone.id = 'briefFileDropzone';
  const dropdownOpt = new MockEl('li', 'px-4 py-2.5 text-xs cursor-pointer', ['[role="option"]']);
  dropdownOpt.setAttribute('role', 'option');

  const mockDocument = {
    readyState: 'complete',
    documentElement: docEl,
    body: bodyEl,
    activeElement: null as MockEl | null,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag: string) => new MockEl(tag),
    addEventListener: (evt: string, fn: (e: unknown) => void) => {
      const list = docListeners.get(evt) || [];
      list.push(fn);
      docListeners.set(evt, list);
    },
  };

  const timers: Array<() => void> = [];
  const mockWindow: Record<string, unknown> = {
    location: { pathname: '/brief.html', origin: 'https://pressreadyart.com', search: '' },
    matchMedia: (q: string) => ({
      matches: q.includes('prefers-reduced-motion: reduce') ? reducedMotion : false,
    }),
    getComputedStyle: () => ({ display: 'inline-flex', position: 'static' }),
    addEventListener: () => {},
    setTimeout: (fn: () => void) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimeout: () => {},
    requestAnimationFrame: () => 1,
  };

  vm.runInNewContext(animSrc, {
    document: mockDocument,
    window: mockWindow,
    Event: class {},
    URLSearchParams,
    console,
    setTimeout: mockWindow.setTimeout,
  });

  const emit = (type: string, eventObj: Record<string, unknown>) => {
    for (const fn of docListeners.get(type) || []) {
      fn(eventObj);
    }
  };

  // 1. Primary button pointerdown sets .pra-pressed and spawns isolated .pra-ripple-layer
  emit('pointerdown', { button: 0, pointerType: 'mouse', target: btn, clientX: 40, clientY: 25 });
  assert.equal(btn.classList.contains('pra-pressed'), true);
  assert.equal(btn.classList.contains('pra-ripple-rel'), true);
  const rippleLayer = btn.children.find((c) => c.classList.contains('pra-ripple-layer'));
  assert.ok(rippleLayer, 'Expected isolated .pra-ripple-layer inside clicked button');
  assert.equal(rippleLayer.children.length, 1, 'Expected ripple wave child');

  // Releasing pointer and flushing timers clears .pra-pressed and removes ripple overlay
  emit('pointerup', {});
  while (timers.length) {
    const fn = timers.shift();
    if (fn) fn();
  }
  assert.equal(btn.classList.contains('pra-pressed'), false);
  assert.equal(btn.classList.contains('pra-ripple-rel'), false);

  // 2. Disabled buttons and plain form labels are never animated
  emit('pointerdown', { button: 0, pointerType: 'mouse', target: disabledBtn, clientX: 20, clientY: 20 });
  assert.equal(disabledBtn.classList.contains('pra-pressed'), false);
  assert.equal(disabledBtn.children.length, 0);

  emit('pointerdown', { button: 0, pointerType: 'mouse', target: plainLabel, clientX: 20, clientY: 20 });
  assert.equal(plainLabel.classList.contains('pra-pressed'), false);
  assert.equal(plainLabel.children.length, 0);

  // 3. Keyboard Enter / Space triggers feedback on focused interactive element (e.g., dropdown option)
  mockDocument.activeElement = dropdownOpt;
  emit('keydown', { key: 'Enter' });
  assert.equal(dropdownOpt.classList.contains('pra-pressed'), true);
  assert.ok(dropdownOpt.children.some((c) => c.classList.contains('pra-ripple-layer')));

  // 4. Dropzone dragover / drop toggles .pra-dropzone-active cleanly
  emit('dragover', { target: dropzone });
  assert.equal(dropzone.classList.contains('pra-dropzone-active'), true);
  emit('drop', { target: dropzone });
  assert.equal(dropzone.classList.contains('pra-dropzone-active'), false);

  // 5. Reduced motion suppresses pressed scale & ripples cleanly
  reducedMotion = true;
  const freshBtn = new MockEl('button', 'px-5 py-2.5 rounded-full', ['button']);
  emit('pointerdown', { button: 0, pointerType: 'touch', target: freshBtn, clientX: 30, clientY: 20 });
  assert.equal(freshBtn.classList.contains('pra-pressed'), false);
  assert.equal(freshBtn.children.length, 0);
});

test('OTP safe diagnostic logger masks emails, redacts secrets, preserves leading-zero string tokens, and detects duplicates', async () => {
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const sliceStart = portalSrc.indexOf('export interface AuthActionDiagnostics');
  const sliceEnd = portalSrc.indexOf('export function showAuthModal(');
  assert.ok(sliceStart > 0 && sliceEnd > sliceStart, 'Could not locate OTP diagnostic slice in src/portal.ts');

  const otpSliceTs = `
type PortalUser = { id: string; email: string | null };
let currentUser: PortalUser | null = null;
function applyPortalAuthState(user: { id: string; email?: string | null } | null) {
  currentUser = user ? { id: user.id, email: user.email ?? null } : null;
  syncOuterUser(currentUser);
}
export function getSliceCurrentUser() {
  return currentUser;
}
${portalSrc.slice(sliceStart, sliceEnd)}
`;
  const transpiled = ts.transpileModule(otpSliceTs, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const signInCalls: Array<Record<string, unknown>> = [];
  const verifyCalls: Array<Record<string, unknown>> = [];
  const infoLogs: unknown[][] = [];
  const warnLogs: unknown[][] = [];
  let outerUser: { id: string; email: string | null } | null = null;
  let releasePendingSend: (() => void) | null = null;
  let nextVerifyError: Record<string, unknown> | null = null;

  const mockExports: Record<string, unknown> = {};
  const mockModule = { exports: mockExports };
  const mockRequire = (id: string) => {
    if (id === 'node:test') return test;
    return {};
  };

  vm.runInNewContext(
    transpiled,
    {
      exports: mockExports,
      module: mockModule,
      require: mockRequire,
      window: { location: { origin: 'https://pressreadyart.com' } },
      console: {
        info: (...args: unknown[]) => infoLogs.push(args),
        warn: (...args: unknown[]) => warnLogs.push(args),
      },
      getSupabaseProjectHost: () => 'gjafmjbsnkkoofxhybky.supabase.co',
      extractSupabaseErrorDetails,
      describeSupabaseActionError,
      extractOAuthCallbackErrorFromUrl,
      formatOAuthCallbackErrorMessage,
      getOAuthRedirectUrl,
      syncOuterUser: (user: { id: string; email: string | null } | null) => {
        outerUser = user;
      },
      requireSupabase: () => ({
        auth: {
          signInWithOtp: (payload: Record<string, unknown>) => {
            signInCalls.push(payload);
            if (releasePendingSend === null && signInCalls.length === 1) {
              return new Promise((resolve) => {
                releasePendingSend = () => resolve({ error: null });
              });
            }
            return Promise.resolve({ error: null });
          },
          verifyOtp: async (payload: Record<string, unknown>) => {
            verifyCalls.push(payload);
            if (nextVerifyError) {
              const err = nextVerifyError;
              nextVerifyError = null;
              return { data: null, error: err };
            }
            return {
              data: {
                user: { id: 'user-123', email: String(payload.email) },
                session: {
                  access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secretpayload.signaturepart',
                  refresh_token: 'super-secret-refresh-token-value',
                },
              },
              error: null,
            };
          },
        },
      }),
    },
    { filename: 'portal-otp-slice.js' }
  );

  const mod = mockModule.exports as {
    maskEmailForDiagnostics: (email: string) => string;
    sendEmailOtp: (email: string) => Promise<boolean>;
    verifyEmailOtpCode: (email: string, token: string) => Promise<{ id: string; email: string | null } | null>;
    getOtpDiagnosticHistory: () => Array<Record<string, unknown>>;
    getLastAuthNotice: () => string | null;
    getSliceCurrentUser: () => { id: string; email: string | null } | null;
  };

  assert.equal(mod.maskEmailForDiagnostics('txrespect6@gmail.com'), 'tx***@gmail.com');
  assert.equal(mod.maskEmailForDiagnostics('ab@company.com'), 'a*@company.com');
  assert.equal(mod.maskEmailForDiagnostics('a@company.com'), '*@company.com');

  // 1. Concurrent send detection while first request is in flight
  const firstSendPromise = mod.sendEmailOtp('  TxRespect6@Gmail.com  ');
  const duplicateSendResult = await mod.sendEmailOtp('txrespect6@gmail.com');
  assert.equal(duplicateSendResult, false);
  releasePendingSend!();
  assert.equal(await firstSendPromise, true);
  assert.equal(signInCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(signInCalls[0])), {
    email: 'txrespect6@gmail.com',
    options: { shouldCreateUser: true },
  });

  // 2. Email mismatch before verifyOtp
  const mismatchRes = await mod.verifyEmailOtpCode('wrong@gmail.com', '004912');
  assert.equal(mismatchRes, null);
  assert.equal(verifyCalls.length, 0);

  // 3. Error redaction & safe diagnostic capture (never exposes raw email, OTP code, JWT, or keys)
  nextVerifyError = {
    code: 'otp_expired',
    status: 403,
    message:
      'OTP 004912 for txrespect6@gmail.com rejected with eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrstuvwx and sb_secret_testtoken123',
  };
  const failedVerify = await mod.verifyEmailOtpCode('txrespect6@gmail.com', ' 004912 ');
  assert.equal(failedVerify, null);
  assert.equal(verifyCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(verifyCalls[0])), {
    email: 'txrespect6@gmail.com',
    token: '004912',
    type: 'email',
  });
  assert.equal(typeof verifyCalls[0].token, 'string');

  // 4. Successful leading-zero verification creates session state and never logs secrets
  const verifiedUser = await mod.verifyEmailOtpCode('txrespect6@gmail.com', '004912');
  assert.deepEqual(JSON.parse(JSON.stringify(verifiedUser)), {
    id: 'user-123',
    email: 'txrespect6@gmail.com',
  });
  assert.equal(outerUser?.id, 'user-123');
  assert.equal(mod.getSliceCurrentUser()?.id, 'user-123');
  assert.equal(verifyCalls.length, 2);

  const history = mod.getOtpDiagnosticHistory();
  assert.ok(history.some((e) => e.stage === 'send_otp' && e.outcome === 'duplicate_blocked' && e.duplicateSendDetected === true));
  assert.ok(history.some((e) => e.stage === 'verify_otp' && e.outcome === 'email_mismatch' && e.emailMatchesSendRequest === false));
  assert.ok(
    history.some(
      (e) =>
        e.stage === 'verify_otp' &&
        e.outcome === 'failed' &&
        e.errorCode === 'otp_expired' &&
        e.httpStatus === 403 &&
        e.tokenIsString === true &&
        e.tokenLength === 6 &&
        e.preservesLeadingZeros === true
    )
  );
  assert.ok(history.some((e) => e.stage === 'verify_otp' && e.outcome === 'verified' && e.verifyRequestCount === 2 && e.duplicateVerifyDetected === true));

  const serializedLogs = JSON.stringify({ infoLogs, warnLogs, history });
  assert.equal(serializedLogs.includes('004912'), false, 'OTP code must NEVER appear in logs or diagnostic history');
  assert.equal(serializedLogs.includes('txrespect6@gmail.com'), false, 'Full email must NEVER appear in logs or diagnostic history');
  assert.equal(serializedLogs.includes('super-secret-refresh-token-value'), false, 'Refresh token must NEVER appear in logs');
  assert.equal(serializedLogs.includes('secretpayload'), false, 'Access token JWT must NEVER appear in logs');
  assert.equal(serializedLogs.includes('sb_secret_testtoken123'), false, 'Secret key must NEVER appear in logs');
  assert.match(portalSrc, /otpCodeInput\?\.addEventListener\('paste'/);
});

test('briefs panel view state hides errors and empty state during initial load and shows empty only after zero-record fetch', () => {
  // 1. Normal initial load pending (even if Realtime is connecting)
  assert.deepEqual(
    resolveBriefsPanelViewState({
      isInitialLoading: true,
      hasCompletedInitialFetch: false,
      visibleCount: 0,
      fetchErrorMessage: null,
      realtimeUnavailable: false,
      isOffline: false,
    }),
    {
      showLoading: true,
      showEmpty: false,
      showErrorBanner: false,
      showConnectionBanner: false,
    }
  );

  // 2. Successful fetch returning zero records -> "No briefs submitted yet"
  assert.deepEqual(
    resolveBriefsPanelViewState({
      isInitialLoading: false,
      hasCompletedInitialFetch: true,
      visibleCount: 0,
      fetchErrorMessage: null,
      realtimeUnavailable: false,
      isOffline: false,
    }),
    {
      showLoading: false,
      showEmpty: true,
      showErrorBanner: false,
      showConnectionBanner: false,
    }
  );

  // 3. Genuine initial DB fetch failure -> surfaces error banner, hides loading and empty state
  assert.deepEqual(
    resolveBriefsPanelViewState({
      isInitialLoading: false,
      hasCompletedInitialFetch: false,
      visibleCount: 0,
      fetchErrorMessage: 'Permission denied',
      realtimeUnavailable: false,
      isOffline: false,
    }),
    {
      showLoading: false,
      showEmpty: false,
      showErrorBanner: true,
      showConnectionBanner: false,
    }
  );

  // 4. Subsequent Realtime disconnect after briefs loaded -> non-destructive connection banner, keeps loaded briefs intact
  assert.deepEqual(
    resolveBriefsPanelViewState({
      isInitialLoading: false,
      hasCompletedInitialFetch: true,
      visibleCount: 3,
      fetchErrorMessage: null,
      realtimeUnavailable: true,
      isOffline: false,
    }),
    {
      showLoading: false,
      showEmpty: false,
      showErrorBanner: false,
      showConnectionBanner: true,
    }
  );

  assert.equal(isRealtimeConnectingStatus('CONNECTING'), true);
  assert.equal(isRealtimeConnectingStatus('SUBSCRIBING'), true);
  assert.equal(isRealtimeConnectingStatus('CHANNEL_ERROR'), false);
  assert.equal(isAbortedOrTeardownError({ name: 'AbortError', message: 'The user aborted a request.' }), true);
  assert.equal(isTransientBriefFetchError({ status: 503, message: 'Service Unavailable' }), true);
  assert.equal(isTransientBriefFetchError({ status: 403, code: '42501', message: 'permission denied' }), false);
});

test('subscribeClientBriefs prevents Realtime channel collisions, retries transient initial errors, ignores post-dispose callbacks, and reconciles on reconnect', async () => {
  const workflowSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/supabaseWorkflow.ts'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  // Verify auth deduplication & navigation cleanup in src/portal.ts
  assert.match(portalSrc, /const sameIdentity =/);
  assert.match(portalSrc, /window\.addEventListener\('pagehide'/);
  assert.match(portalSrc, /window\.addEventListener\('pageshow'/);
  assert.match(portalSrc, /REALTIME_UNAVAILABLE_GRACE_MS/);
  assert.match(portalSrc, /INITIAL_BRIEFS_TIMEOUT_MS/);

  const transpiled = ts.transpileModule(workflowSrc, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const createdTopics: string[] = [];
  const removedTopics: string[] = [];
  const subscribeHandlers = new Map<string, (status: string, err?: unknown) => void>();
  let fetchResponder: () => Promise<{ data: unknown[] | null; error: unknown }> = async () => ({
    data: [{ id: 'brief-1' }],
    error: null,
  });

  const mockExports: Record<string, unknown> = {};
  const mockModule = { exports: mockExports };

  vm.runInNewContext(
    transpiled,
    {
      exports: mockExports,
      module: mockModule,
      require: (id: string) => {
        if (id === './supabase') {
          return {
            requireSupabase: () => ({
              from: () => ({
                select: () => ({
                  eq: () => ({
                    order: () => fetchResponder(),
                  }),
                }),
              }),
              channel: (topic: string) => {
                createdTopics.push(topic);
                const ch = {
                  topic,
                  on: () => ch,
                  subscribe: (cb?: (status: string, err?: unknown) => void) => {
                    if (cb) subscribeHandlers.set(topic, cb);
                    return ch;
                  },
                };
                return ch;
              },
              removeChannel: async (ch: { topic?: string }) => {
                if (ch?.topic) removedTopics.push(ch.topic);
                return 'ok';
              },
            }),
          };
        }
        if (id === './clientWorkflow') {
          return {
            isAbortedOrTeardownError,
            isTransientBriefFetchError,
          };
        }
        return {};
      },
      setTimeout,
      clearTimeout,
      console,
    },
    { filename: 'supabaseWorkflow.js' }
  );

  const { subscribeClientBriefs } = mockModule.exports as {
    subscribeClientBriefs: (
      clientId: string,
      cb: (rows: unknown[]) => void,
      onError?: (err: unknown) => void,
      options?: {
        onStatusChange?: (status: string, err?: unknown) => void;
        maxInitialRetries?: number;
        fetchRetryDelayMs?: number;
      }
    ) => () => void;
  };

  // Scenario A: Transient 503 initial fetch retries automatically & transient CHANNEL_ERROR before SUBSCRIBED does NOT call onError
  let fetchCountA = 0;
  fetchResponder = async () => {
    fetchCountA += 1;
    if (fetchCountA === 1) {
      return { data: null, error: { status: 503, message: 'Service Unavailable' } };
    }
    return { data: [{ id: 'brief-101' }], error: null };
  };

  const rowsA: unknown[][] = [];
  const errorsA: unknown[] = [];
  const statusesA: string[] = [];
  const unsubA = subscribeClientBriefs(
    'user-1',
    (r) => rowsA.push(r),
    (e) => errorsA.push(e),
    {
      onStatusChange: (s) => statusesA.push(s),
      maxInitialRetries: 1,
      fetchRetryDelayMs: 60,
    }
  );

  // Wait for automatic retry to complete
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(fetchCountA, 2);
  assert.equal(errorsA.length, 0);
  assert.equal(rowsA.length, 1);

  const topicA = createdTopics[0];
  const cbA = subscribeHandlers.get(topicA)!;
  cbA('CHANNEL_ERROR', new Error('handshake blip'));
  assert.equal(errorsA.length, 0, 'Transient CHANNEL_ERROR must route to onStatusChange, not onError');
  cbA('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(fetchCountA, 3, 'Recovery to SUBSCRIBED after interruption must reconcile rows');
  assert.deepEqual(statusesA, ['CONNECTING', 'CHANNEL_ERROR', 'SUBSCRIBED']);

  // Scenario B: Unsubscribe cleans up uniquely named channel & ignores late teardown errors
  unsubA();
  cbA('CLOSED');
  cbA('CHANNEL_ERROR', new Error('late error after navigation'));
  assert.equal(errorsA.length, 0);
  assert.equal(removedTopics[0], topicA);

  // Scenario C: Rapid re-subscribe creates distinct channel topics (zero channel collision) & preserves deterministic 403 errors
  fetchResponder = async () => ({ data: null, error: { status: 403, code: '42501', message: 'RLS denied' } });
  const errorsC: unknown[] = [];
  const unsubC = subscribeClientBriefs(
    'user-1',
    () => {},
    (e) => errorsC.push(e),
    { onStatusChange: () => {}, maxInitialRetries: 1, fetchRetryDelayMs: 50 }
  );
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(errorsC.length, 1, 'Genuine 403 RLS error must surface immediately without hiding');
  assert.notEqual(createdTopics[1], createdTopics[0], 'Consecutive subscriptions must use unique Realtime channel names');
  unsubC();
});

test('client portal places chat above file attachments with unified single title, and admin panel supports viewing and downloading attachments', () => {
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'admin.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/admin.ts'), 'utf8');

  // Unified title & layout order in brief.html: Chat precedes Order Files & Deliverables
  assert.match(briefHtml, /id="portalPageHeader" class="hidden"/);
  const chatPos = briefHtml.indexOf('aria-label="Live Studio Chat"');
  const filesMatch = briefHtml.match(/Order Files &amp;(?:<\/span>\s*<span[^>]*>|\s+)Deliverables/);
  const filesPos = filesMatch?.index ?? -1;
  assert.ok(chatPos > 0 && filesPos > chatPos, 'Live Studio Chat must render above Order Files & Deliverables');

  // Client portal keeps reference files live-synced and prioritizes fresh storagePath signing
  assert.match(portalSrc, /if \(subscribedBriefId === brief\.id\)\s*\{\s*renderReferenceFilesCollection\(/);
  assert.match(portalSrc, /if \(storagePath\)\s*\{[\s\S]*?resolveSignedUrlForStoragePath\(/);

  // Admin panel has preview modal, blob download helper, View/Download buttons, and live reference file refresh
  assert.match(adminHtml, /id="adminFilePreviewModal"/);
  assert.match(adminSrc, /function openAdminFilePreviewModal\(/);
  assert.match(adminSrc, /async function triggerAdminBlobDownload\(/);
  assert.match(adminSrc, /if \(!isBriefSwitch\)\s*\{[\s\S]*?renderFilesList\(clientReferenceFilesList,\s*refFilesCount,\s*refreshedReferenceFiles,\s*false\)/);
  assert.match(adminSrc, /m\.attachmentStoragePath \|\| m\.attachmentUrl/);
});

test('homepage SEO metadata, hero conversion copy, four service headings, and vector-engineering.png asset resolution are intact', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');

  // Metadata title, description, canonical, OG, Twitter, and vector-engineering.png
  assert.match(indexHtml, /<title>Print-Ready Artwork &amp; Prepress Services \| Press Ready Art<\/title>/);
  assert.match(
    indexHtml,
    /<meta name="description" content="Manual vector tracing, Pantone color separations, apparel artwork and packaging dielines. Get print-ready files built to your printer’s specs\." \/>/
  );
  assert.match(indexHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/" \/>/);
  assert.match(indexHtml, /<meta property="og:title" content="Print-Ready Artwork &amp; Prepress Services \| Press Ready Art" \/>/);
  assert.equal((indexHtml.match(/<meta\s+[^>]*name="description"/g) || []).length, 1);
  assert.doesNotMatch(indexHtml, /data-service=/);
  assert.match(indexHtml, /<meta property="og:image" content="https:\/\/pressreadyart\.com\/assets\/vector-engineering\.png" \/>/);
  assert.match(indexHtml, /<meta name="twitter:title" content="Print-Ready Artwork &amp; Prepress Services \| Press Ready Art" \/>/);
  assert.match(indexHtml, /<meta name="twitter:image" content="https:\/\/pressreadyart\.com\/assets\/vector-engineering\.png" \/>/);
  assert.doesNotMatch(indexHtml + briefHtml, /hero-showcase\.png/);
  assert.doesNotMatch(indexHtml, /ais-pre-/);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/vector-engineering.png')), true);

  // Hero copy & CTAs
  assert.match(indexHtml, /OUTSOURCED PREPRESS &amp; VECTOR ART DEPARTMENT/);
  assert.match(
    indexHtml,
    /<h1[^>]*>\s*(?:<span[^>]*>)?Your Outsourced(?:<\/span>)?\s*(?:<span[^>]*>)?Prepress &amp; Vector Art Department\.(?:<\/span>)?\s*<\/h1>/
  );
  assert.match(indexHtml, /Submit Your Project Brief/);
  assert.match(indexHtml, /Explore Our Services/);
  assert.match(indexHtml, /Quotes within 4 business hours\./);

  // Rewritten Services section & absence of internal strategy / unverified claims
  assert.match(indexHtml, /Professional Artwork Preparation[\s\S]*?for Every Print Job/);




  assert.match(indexHtml, /Manual Vector Tracing &amp; Artwork Cleanup/);
  assert.match(indexHtml, /Color Separation &amp; Print Prepress/);
  assert.match(indexHtml, /Apparel Graphics &amp; Seamless Pattern Design/);
  assert.match(indexHtml, /Packaging Dielines &amp; Print-Ready Artwork/);
  assert.doesNotMatch(indexHtml, /(?:0[1-4])\s*[—–-]\s*(?:Manual Vector|Color Separation|Apparel Graphics|Packaging Dielines)/);
  assert.doesNotMatch(indexHtml, /Positioning Art Press Studio/);
  assert.doesNotMatch(indexHtml, /embroidery digitizing/i);
});

test('supabaseBrowserFetch safely proxies PKCE POST requests on Cloudflare Pages without Request/duplex stream errors and bypasses proxy on localhost/preview', async () => {
  assert.equal(shouldUseSameOriginSupabaseProxy('pressreadyart.com'), true);
  assert.equal(shouldUseSameOriginSupabaseProxy('www.pressreadyart.com'), true);
  assert.equal(shouldUseSameOriginSupabaseProxy('abc123.press-ready-art.pages.dev'), true);
  assert.equal(shouldUseSameOriginSupabaseProxy('localhost'), false);
  assert.equal(shouldUseSameOriginSupabaseProxy('127.0.0.1'), false);
  assert.equal(shouldUseSameOriginSupabaseProxy('ais-pre-xyz.us-central1.run.app'), false);

  assert.equal(resolveSupabaseClientStorageKey('/brief'), 'pra-client-auth-v2');
  assert.equal(resolveSupabaseClientStorageKey('/brief.html'), 'pra-client-auth-v2');
  assert.equal(resolveSupabaseClientStorageKey('/index.html'), 'pra-client-auth-v2');
  assert.equal(resolveSupabaseClientStorageKey('/admin.html'), 'pra-admin-auth-v1');
  assert.equal(resolveSupabaseClientStorageKey('/admin'), 'pra-admin-auth-v1');

  assert.equal(
    resolveProxiedSupabaseUrl(
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce',
      'https://pressreadyart.com',
      'pressreadyart.com'
    ),
    'https://pressreadyart.com/_supabase/auth/v1/token?grant_type=pkce'
  );
  assert.equal(
    resolveProxiedSupabaseUrl(
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce',
      'http://localhost:3000',
      'localhost'
    ),
    null
  );
  assert.equal(
    resolveProxiedSupabaseUrl(
      'https://accounts.google.com/o/oauth2/v2/auth',
      'https://pressreadyart.com',
      'pressreadyart.com'
    ),
    null
  );

  // OAuth navigation uses the same-origin Cloudflare proxy in production.
  const googleAuthUrl =
    'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fpressreadyart.com%2Fbrief.html';
  assert.equal(
    resolveOAuthAuthorizationUrl(
      googleAuthUrl,
      'https://pressreadyart.com',
      'pressreadyart.com'
    ),
    'https://pressreadyart.com/_supabase/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fpressreadyart.com%2Fbrief.html'
  );
  assert.equal(
    resolveOAuthAuthorizationUrl(
      googleAuthUrl,
      'http://localhost:3000',
      'localhost'
    ),
    googleAuthUrl
  );

  const originalWindow = (globalThis as Record<string, unknown>).window;
  const originalFetch = globalThis.fetch;
  const capturedCalls: Array<{ input: unknown; init?: RequestInit }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedCalls.push({ input, init });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    // 1. Production origin proxies string URL POST PKCE token request directly with string body intact
    (globalThis as Record<string, unknown>).window = {
      location: {
        origin: 'https://pressreadyart.com',
        hostname: 'pressreadyart.com',
      },
    };
    const pkceBody = JSON.stringify({ auth_code: 'code-123', code_verifier: 'verifier-abc' });
    await supabaseBrowserFetch(
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: 'anon-key' },
        body: pkceBody,
      }
    );

    assert.equal(capturedCalls.length, 1);
    assert.equal(
      capturedCalls[0].input,
      'https://pressreadyart.com/_supabase/auth/v1/token?grant_type=pkce'
    );
    assert.equal(capturedCalls[0].init?.method, 'POST');
    assert.equal(capturedCalls[0].init?.body, pkceBody);

    // 2. Request instance input converts POST body via arrayBuffer without throwing duplex TypeError
    const reqInput = new Request(
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: pkceBody,
      }
    );
    await supabaseBrowserFetch(reqInput);
    assert.equal(capturedCalls.length, 2);
    assert.equal(
      capturedCalls[1].input,
      'https://pressreadyart.com/_supabase/auth/v1/token?grant_type=pkce'
    );
    assert.ok(capturedCalls[1].init?.body instanceof ArrayBuffer);
    assert.equal(
      new TextDecoder().decode(capturedCalls[1].init?.body as ArrayBuffer),
      pkceBody
    );

    // 3. Non-Cloudflare preview/local host sends directly to Supabase without /_supabase rewrite
    (globalThis as Record<string, unknown>).window = {
      location: {
        origin: 'http://localhost:3000',
        hostname: 'localhost',
      },
    };
    await supabaseBrowserFetch(
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce',
      { method: 'POST', body: pkceBody }
    );
    assert.equal(capturedCalls.length, 3);
    assert.equal(
      capturedCalls[2].input,
      'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce'
    );
  } finally {
    (globalThis as Record<string, unknown>).window = originalWindow;
    globalThis.fetch = originalFetch;
  }
});

test('Cloudflare Pages _supabase proxy function forwards PKCE token requests, strips cookies/origin headers, and rejects unauthorized routes', async () => {
  const fnPath = path.join(WORKSPACE_ROOT, 'functions/_supabase/[[path]].js');
  const fnSrc = fs.readFileSync(fnPath, 'utf8').replace(/^export\s+/gm, '');

  const forwardedRequests: Request[] = [];
  const mockFetch = async (req: Request) => {
    forwardedRequests.push(req);
    return new Response(JSON.stringify({ access_token: 'tok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const sandbox: Record<string, unknown> = {
    URL,
    Headers,
    Request,
    Response,
    Set,
    fetch: mockFetch,
  };
  vm.runInNewContext(fnSrc, sandbox);
  const onRequest = sandbox.onRequest as (ctx: { request: Request }) => Promise<Response>;

  // Valid PKCE POST forward
  const pkceReq = new Request(
    'https://pressreadyart.com/_supabase/auth/v1/token?grant_type=pkce',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: 'test-anon',
        cookie: 'secret_session=abc',
        origin: 'https://pressreadyart.com',
        referer: 'https://pressreadyart.com/brief',
      },
      body: JSON.stringify({ auth_code: 'abc', code_verifier: 'def' }),
    }
  );
  const pkceRes = await onRequest({ request: pkceReq });
  assert.equal(pkceRes.status, 200);
  assert.equal(pkceRes.headers.get('Cache-Control'), 'no-store');
  assert.equal(forwardedRequests.length, 1);
  assert.equal(
    forwardedRequests[0].url,
    'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/token?grant_type=pkce'
  );
  assert.equal(forwardedRequests[0].headers.get('cookie'), null);
  assert.equal(forwardedRequests[0].headers.get('origin'), null);
  assert.equal(forwardedRequests[0].headers.get('referer'), null);
  assert.equal(forwardedRequests[0].headers.get('apikey'), 'test-anon');

  // Disallowed path returns 404
  const badPathRes = await onRequest({
    request: new Request('https://pressreadyart.com/_supabase/admin/secrets'),
  });
  assert.equal(badPathRes.status, 404);
  assert.equal(forwardedRequests.length, 1);

  // OPTIONS request forwards without body
  const optRes = await onRequest({
    request: new Request('https://pressreadyart.com/_supabase/auth/v1/user', {
      method: 'OPTIONS',
    }),
  });
  assert.equal(optRes.status, 200);
  assert.equal(forwardedRequests.length, 2);
  assert.equal(forwardedRequests[1].body, null);
});

test('Cloudflare OAuth authorize proxy preserves upstream provider redirects for browser navigation', async () => {
  const fnPath = path.join(WORKSPACE_ROOT, 'functions/_supabase/[[path]].js');
  const fnSrc = fs.readFileSync(fnPath, 'utf8').replace(/^export\s+/gm, '');
  const providerLocation = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test-client';

  const sandbox: Record<string, unknown> = {
    URL,
    Headers,
    Request,
    Response,
    Set,
    fetch: async (req: Request) => {
      assert.equal(
        req.url,
        'https://gjafmjbsnkkoofxhybky.supabase.co/auth/v1/authorize?provider=google'
      );
      return new Response(null, {
        status: 302,
        headers: { Location: providerLocation },
      });
    },
  };
  vm.runInNewContext(fnSrc, sandbox);
  const onRequest = sandbox.onRequest as (ctx: { request: Request }) => Promise<Response>;
  const response = await onRequest({
    request: new Request(
      'https://pressreadyart.com/_supabase/auth/v1/authorize?provider=google'
    ),
  });

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('Location'), providerLocation);
});

test('OAuth routing, callback error parsing, LinkedIn scope diagnostics, and OTP protection invariants hold', () => {
  assert.equal(isPortalPagePath('/brief'), true);
  assert.equal(isPortalPagePath('/brief/'), true);
  assert.equal(isPortalPagePath('/brief.html'), true);
  assert.equal(isPortalPagePath('/index.html'), false);
  assert.equal(isPortalPagePath('/'), false);

  assert.equal(
    getOAuthRedirectUrl('https://pressreadyart.com/'),
    'https://pressreadyart.com/brief.html'
  );

  // Query-string LinkedIn invalid_scope_error
  const linkedInErr = extractOAuthCallbackErrorFromUrl(
    'https://pressreadyart.com/brief?error=server_error&error_code=unexpected_failure&error_description=invalid_scope_error%3A+The+requested+permission+scope+is+not+valid'
  );
  assert.ok(linkedInErr);
  const linkedInMsg = formatOAuthCallbackErrorMessage(linkedInErr);
  assert.match(linkedInMsg, /LinkedIn OpenID sign-in is not yet enabled/i);

  // Hash-fragment OAuth cancellation
  const cancelErr = extractOAuthCallbackErrorFromUrl(
    'https://pressreadyart.com/brief.html#error=access_denied&error_description=User+denied+access'
  );
  assert.ok(cancelErr);
  assert.match(formatOAuthCallbackErrorMessage(cancelErr), /cancelled before completion/i);

  // Clean URL yields null
  assert.equal(
    extractOAuthCallbackErrorFromUrl('https://pressreadyart.com/brief?code=valid-pkce-code'),
    null
  );

  // flow_state_not_found distinguishes OAuth vs OTP messages cleanly
  assert.match(
    describeSupabaseActionError({ code: 'flow_state_not_found' }, 'sign in with Google'),
    /social sign-in session expired/i
  );
  assert.match(
    describeSupabaseActionError({ code: 'flow_state_not_found' }, 'verify email code'),
    /verification session expired/i
  );

  // Portal source retains Google & LinkedIn OIDC providers, callback initialize surfacing, and untouched OTP logic
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  assert.match(portalSrc, /provider:\s*'google'/);
  assert.match(portalSrc, /prompt:\s*'select_account'/);
  assert.match(portalSrc, /provider:\s*'linkedin_oidc'/);
  assert.equal((portalSrc.match(/skipBrowserRedirect:\s*true/g) || []).length, 2);
  assert.equal((portalSrc.match(/resolveOAuthAuthorizationUrl\(\s*data\.url/g) || []).length, 2);
  assert.match(portalSrc, /window\.location\.assign\(authorizationUrl\)/);
  assert.match(portalSrc, /CLIENT_OAUTH_FLOW_LOCK_KEY = 'pra-client-oauth-flow-lock-v1'/);
  assert.match(portalSrc, /CLIENT_OAUTH_FLOW_OWNER_KEY = 'pra-client-oauth-flow-owner-v1'/);
  assert.match(portalSrc, /function beginClientOAuthFlow\(\): boolean/);
  assert.match(portalSrc, /\.finally\(\(\) => \{\s*\/\/ Release only after Supabase has completed the PKCE callback exchange\.\s*clearClientOAuthFlowLockAfterCallback\(\);\s*\}\);/);
  assert.match(portalSrc, /function recoverAbandonedClientOAuthFlowOnPageReturn\(\): void/);
  assert.match(portalSrc, /if \(hasPageBeenHidden\)[\s\S]*?recoverAbandonedClientOAuthFlowOnPageReturn\(\)/);
  assert.match(portalSrc, /Also recover after a full reload on the original tab/);
  assert.match(portalSrc, /if \(isOAuthCallback\) return;[\s\S]*?const owner = window\.sessionStorage\.getItem\(CLIENT_OAUTH_FLOW_OWNER_KEY\)/);
  assert.match(portalSrc, /function startClientOAuthNavigationWatchdog\(\): void/);
  assert.equal((portalSrc.match(/startClientOAuthNavigationWatchdog\(\);/g) || []).length, 2);
  assert.match(portalSrc, /window\.setTimeout\([\s\S]*?15_000/);
  assert.match(portalSrc, /window\.addEventListener\('pagehide'[\s\S]*?window\.clearTimeout\(oauthNavigationWatchdog\)/);
  assert.equal((portalSrc.match(/if \(!navigationStarted\) releaseClientOAuthFlow\(\);/g) || []).length, 2);
  assert.match(portalSrc, /Keep the lock while the browser is at Google/);
  assert.match(portalSrc, /All OAuth providers share one PKCE verifier/);
  assert.match(portalSrc, /extractOAuthCallbackErrorFromUrl\(/);
  assert.match(portalSrc, /supabase\.auth\s*\.initialize\(\)/);
  assert.match(portalSrc, /isPortalPagePath\(window\.location\.pathname\)/);
  assert.match(portalSrc, /combinedGivenFamily/);

  // Strict OTP untouched check
  assert.match(portalSrc, /signInWithOtp\(\{\s*email:\s*cleanEmail,\s*options:\s*\{\s*shouldCreateUser:\s*true,\s*\}/);
  assert.match(portalSrc, /verifyOtp\(\{\s*email:\s*cleanEmail,\s*token:\s*cleanToken,\s*type:\s*'email',/);
});

test('homepage sections order, anchor validity, unique IDs, and Deliverables cards styling are strictly intact', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');

  // 1. Verify verified section order:
  // 1. Hero (#home), 2. What You Receive (#deliverables), 3. Production Services (#services),
  // 4. Submit Project Brief (#contact), 5. How It Works (#about), 6. B2B Packages (#packages),
  // 7. FAQs (#faq), 8. Footer (footer)
  const homeIdx = indexHtml.indexOf('id="home"');
  const deliverablesIdx = indexHtml.indexOf('id="deliverables"');
  const servicesIdx = indexHtml.indexOf('id="services"');
  const contactIdx = indexHtml.indexOf('id="contact"');
  const aboutIdx = indexHtml.indexOf('id="about"');
  const packagesIdx = indexHtml.indexOf('id="packages"');
  const faqIdx = indexHtml.indexOf('id="faq"');
  const footerIdx = indexHtml.indexOf('<footer');

  assert.ok(homeIdx > 0, 'Hero section (#home) exists');
  assert.ok(deliverablesIdx > homeIdx, 'What You Receive (#deliverables) is below Hero');
  assert.ok(servicesIdx > deliverablesIdx, 'Services (#services) is below What You Receive');
  assert.ok(contactIdx > servicesIdx, 'Submit Brief (#contact) is below Services');
  assert.ok(aboutIdx > contactIdx, 'How It Works (#about) is below Submit Brief');
  assert.ok(packagesIdx > aboutIdx, 'Packages (#packages) is below How It Works');
  assert.ok(faqIdx > packagesIdx, 'FAQs (#faq) is below Packages');
  assert.ok(footerIdx > faqIdx, 'Footer is below FAQs');

  // 2. Deliverables card structure: five consistent title/icon rows with aligned descriptions and no extension pills.
  const deliverablesMarkup = indexHtml.slice(deliverablesIdx, servicesIdx);
  const deliverableCards = deliverablesMarkup.match(/<article class="pra-deliverable-card[\s\S]*?<\/article>/g) || [];
  assert.equal(deliverableCards.length, 5, 'All five production file-format cards remain present');
  assert.equal((deliverablesMarkup.match(/class="pra-format-icon"/g) || []).length, 5, 'Each format card has one icon beside its title');
  assert.equal((deliverablesMarkup.match(/class="pra-format-title"/g) || []).length, 5, 'Each format card has one title');
  assert.equal((deliverablesMarkup.match(/class="pra-format-description/g) || []).length, 5, 'Each format card has one aligned description');
  assert.doesNotMatch(deliverablesMarkup, /<span[^>]*>\s*\.(?:AI|EPS|SVG|PDF|PNG)\s*<\/span>/, 'Standalone crossed-out extension labels are removed');
  assert.match(deliverablesMarkup, /<h3 class="pra-format-title-row[\s\S]*?<span class="pra-format-icon"/, 'Format icon is placed in the title row');
  assert.match(deliverablesMarkup, /AI \(Adobe Illustrator\)/);
  assert.match(deliverablesMarkup, /Press-Ready PDF/);
  assert.match(deliverablesMarkup, /Transparent PNG/);
  const brandCssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/brand-system.css'), 'utf8');
  assert.match(brandCssSrc, /#deliverables#deliverables#deliverables \.pra-format-title-row/);
  assert.match(brandCssSrc, /\.pra-format-description[\s\S]*?min-height: 8rem/);

  // 2b. Standardized typography: Plus Jakarta Sans Bold titles (Black #111111 + Natural Green #15803D) and uniform 15px Gray (#4B5563) descriptions
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  assert.match(cssSrc, /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[\s\S]*?font-weight:\s*700;/);
  assert.match(indexHtml, /font-sans font-normal text-\[15px\] text-\[#4B5563\]/);
  assert.match(indexHtml, /text-\[#111111\][\s\S]*?text-\[#15803D\]/);

  // 2c. Replaced vector-engineering.png asset resolution and gray capability tag pills with light gray border
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/vector-engineering.png')), true);
  assert.match(indexHtml, /\/assets\/vector-engineering\.png/);
  const grayTagMatches = indexHtml.match(/px-3 py-1 rounded-full bg-\[#ffffff\] border border-\[#D1D5DB\] text-xs font-medium text-\[#4B5563\]/g) || [];
  assert.equal(grayTagMatches.length, 24, 'All 24 service capability tags use gray text (#4B5563) and light gray border (#D1D5DB)');
  assert.match(indexHtml, /class="[^"]*bg-\[#262626\][^"]*border-b border-\[#D1D5DB\][^"]*"[^>]*>\s*<div class="animate-marquee-left/, 'Top marquee bar has gray background (#262626) and gray border (#D1D5DB)');

  // 3. Unique IDs check (zero duplicate IDs)
  const idRegex = /\sid="([^"]+)"/g;
  const ids: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = idRegex.exec(indexHtml)) !== null) {
    ids.push(m[1]);
  }
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  for (const id of ids) {
    if (seenIds.has(id)) duplicateIds.push(id);
    seenIds.add(id);
  }
  assert.deepEqual(duplicateIds, [], 'Zero duplicate IDs on homepage');

  // 4. Local anchor validity check (every href="#..." targets an existing ID)
  const hrefRegex = /href="#([a-zA-Z0-9_-]+)"/g;
  const brokenAnchors: string[] = [];
  while ((m = hrefRegex.exec(indexHtml)) !== null) {
    const targetId = m[1];
    if (!seenIds.has(targetId)) {
      brokenAnchors.push(targetId);
    }
  }
  assert.deepEqual(brokenAnchors, [], 'All in-page navigation anchors resolve to valid IDs');
});

test('FAQPage Schema JSON-LD is valid, reflects all 5 visible FAQ items, and syncFaqSchemaFromDOM synchronizes dynamic DOM state', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // Static index.html FAQPage JSON-LD verification
  const scriptMatch = indexHtml.match(/<script id="faqJsonLd" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, '#faqJsonLd script tag exists in index.html');
  const schema = JSON.parse(scriptMatch[1]);
  assert.equal(schema['@context'], 'https://schema.org');
  assert.equal(schema['@type'], 'FAQPage');
  assert.equal(schema['@id'], 'https://pressreadyart.com/#faq');
  assert.equal(schema['name'], 'Frequently Asked Questions');
  assert.equal(Array.isArray(schema.mainEntity), true);
  assert.equal(schema.mainEntity.length, 5);

  const questions = schema.mainEntity.map((q: any) => q.name);
  assert.deepEqual(questions, [
    'What source artwork files can I send?',
    'Do you use auto-trace or redraw vector artwork manually?',
    'Which print files and separations do you deliver?',
    'How are pricing and turnaround timing determined?',
    'How do proofs, revisions, and payment approval work?',
  ]);

  schema.mainEntity.forEach((item: any) => {
    assert.equal(item['@type'], 'Question');
    assert.equal(item.acceptedAnswer['@type'], 'Answer');
    assert.ok(typeof item.acceptedAnswer.text === 'string' && item.acceptedAnswer.text.length > 20);
  });

  // Verify syncFaqSchemaFromDOM implementation in public/agency-animations.js
  assert.match(animSrc, /function syncFaqSchemaFromDOM\(/);
  assert.match(animSrc, /window\.syncFaqSchemaFromDOM\s*=\s*syncFaqSchemaFromDOM/);
  assert.match(animSrc, /document\.querySelector\('\[data-faq-accordion\]'\)/);
  assert.match(animSrc, /seenQuestions\.has\(normalizedKey\)/);
  assert.match(animSrc, /item\.hasAttribute\('hidden'\)/);
  assert.match(animSrc, /replace\(\/<\s*\/g/);
  assert.match(animSrc, /MutationObserver/);
});

test('hero Before & After comparison slider uses Before 1.png / After 1.png, 30% smaller handle, zero overlays, and ignores hover', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // 1. Exact attached assets exist and are rendered with matching 795x488 dimensions
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/Before 1.png')), true);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/After 1.png')), true);
  assert.match(indexHtml, /src="\/assets\/Before%201\.png"[\s\S]*?width="795"[\s\S]*?height="488"/);
  assert.match(indexHtml, /src="\/assets\/After%201\.png"[\s\S]*?width="795"[\s\S]*?height="488"/);
  assert.match(
    indexHtml,
    /pra-before-after__image--after"[\s\S]*?\/assets\/Before%201\.png[\s\S]*?pra-before-after__before[\s\S]*?pra-before-after__image--before"[\s\S]*?\/assets\/After%201\.png/
  );

  // 2. Zero BEFORE/AFTER label overlays or image filters
  assert.doesNotMatch(indexHtml, /pra-before-after__label|>BEFORE<|>AFTER</);
  assert.doesNotMatch(cssSrc, /\.pra-before-after__label/);
  assert.match(cssSrc, /\.pra-before-after\s*\{[\s\S]*?aspect-ratio:\s*795\s*\/\s*488;/);
  assert.match(cssSrc, /\.pra-before-after__image--before\s*\{\s*filter:\s*none;\s*transform:\s*none;\s*\}/);

  // 3. 30% smaller handle (32px desktop, 28px mobile), proportionally smaller arrows, and smooth centered scaling hover animation
  assert.match(cssSrc, /\.pra-before-after__handle\s*\{[\s\S]*?width:\s*32px;[\s\S]*?height:\s*32px;[\s\S]*?transition:\s*transform\s+220ms/);
  assert.match(cssSrc, /\.pra-before-after__handle:hover\s*\{\s*transform:\s*translate\(-50%,\s*-50%\)\s*scale\(1\.16\);/);
  assert.match(cssSrc, /:not\(\.pra-before-after__handle\):hover/);
  assert.match(cssSrc, /\.pra-before-after__arrows\s*\{[\s\S]*?font-size:\s*9px;/);
  assert.match(cssSrc, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.pra-before-after__handle\s*\{\s*width:\s*28px;\s*height:\s*28px;\s*\}/);

  // 4. Runtime sandbox: hover/slider-click does not move or pause, while handle drag works and auto-loop runs
  const sliderListeners = new Map<string, Array<(e?: unknown) => void>>();
  const handleListeners = new Map<string, Array<(e?: unknown) => void>>();
  const winListeners = new Map<string, Array<(e?: unknown) => void>>();
  const props = new Map<string, string>();
  const attrs = new Map<string, string>();
  let rafCb: ((t: number) => void) | null = null;
  let now = 2000;

  const mockHandle = {
    dataset: {} as Record<string, string>,
    classList: { add() {}, remove() {} },
    addEventListener(type: string, fn: (e?: unknown) => void) {
      const list = handleListeners.get(type) || [];
      list.push(fn);
      handleListeners.set(type, list);
    },
    setAttribute(k: string, v: string) {
      attrs.set(k, v);
    },
    setPointerCapture() {},
    hasPointerCapture: () => false,
    releasePointerCapture() {},
  };

  const mockSlider = {
    isConnected: true,
    dataset: {} as Record<string, string>,
    style: {
      setProperty(k: string, v: string) {
        props.set(k, v);
      },
    },
    classList: { add() {}, remove() {} },
    querySelector: (sel: string) => (sel === '.pra-before-after__handle' ? mockHandle : null),
    getBoundingClientRect: () => ({ left: 0, width: 500 }),
    addEventListener(type: string, fn: (e?: unknown) => void) {
      const list = sliderListeners.get(type) || [];
      list.push(fn);
      sliderListeners.set(type, list);
    },
  };

  const initMatch = animSrc.match(/function initBeforeAfterSlider\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(initMatch, 'initBeforeAfterSlider exists in public/agency-animations.js');

  const sandbox: Record<string, unknown> = {
    document: {
      hidden: false,
      querySelectorAll: (sel: string) => (sel === '[data-before-after-slider]' ? [mockSlider] : []),
      addEventListener() {},
    },
    window: {
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame: (cb: (t: number) => void) => {
        rafCb = cb;
        return 1;
      },
      cancelAnimationFrame() {},
      addEventListener(type: string, fn: (e?: unknown) => void) {
        const list = winListeners.get(type) || [];
        list.push(fn);
        winListeners.set(type, list);
      },
    },
    performance: { now: () => now },
  };
  vm.runInNewContext(`${initMatch[0]}; initBeforeAfterSlider();`, sandbox);

  assert.equal(sliderListeners.has('pointerdown'), false, 'Slider wrapper must not respond to clicks outside handle');
  assert.equal(sliderListeners.has('mouseenter'), false, 'Slider must not attach hover listeners');
  assert.equal(sliderListeners.has('pointerenter'), false, 'Slider must not attach pointerenter hover listeners');

  // Auto-animation runs freely across frames (e.g. even while mouse moves without dragging handle)
  for (const fn of winListeners.get('pointermove') || []) {
    fn({ clientX: 50 });
  }
  assert.equal(props.get('--pra-compare-position'), '50%', 'Hovering/moving mouse must not move slider');

  assert.ok(rafCb);
  rafCb!(2000);
  rafCb!(2040);
  const afterAuto = parseFloat(props.get('--pra-compare-position') || '50');
  assert.ok(afterAuto > 50, 'Automatic comparison animation must advance smoothly without hovering interference');

  // Verify 90% sweep (reaches 90% right edge and 10% left edge)
  let t = 2040;
  let maxSeen = afterAuto;
  let minSeen = afterAuto;
  for (let i = 0; i < 400; i++) {
    t += 40;
    rafCb!(t);
    const val = parseFloat(props.get('--pra-compare-position') || '50');
    if (val > maxSeen) maxSeen = val;
    if (val < minSeen) minSeen = val;
  }
  assert.equal(maxSeen, 90, 'Slider auto-sweep must reach 90%');
  assert.equal(minSeen, 10, 'Slider auto-sweep must reach 10%');

  // Verify NDA PROTECTED animated glow badge markup and CSS keyframes
  assert.match(indexHtml, /pra-nda-badge[^>]*>[\s\S]*?NDA PROTECTED/);
  assert.match(cssSrc, /\.pra-nda-badge\s*\{[\s\S]*?animation:\s*praNdaAmbientGlow/);
  assert.match(cssSrc, /@keyframes praNdaShimmerSweep/);
  assert.match(cssSrc, /@keyframes praNdaShieldPulse/);

  // Intentional click & drag on the center handle updates position
  for (const fn of handleListeners.get('pointerdown') || []) {
    fn({ pointerType: 'mouse', button: 0, clientX: 250, pointerId: 1, preventDefault() {} });
  }
  for (const fn of winListeners.get('pointermove') || []) {
    fn({ clientX: 100 });
  }
  assert.equal(props.get('--pra-compare-position'), '20%', 'Dragging handle updates divider to 20%');
  for (const fn of winListeners.get('pointerup') || []) {
    fn({ pointerId: 1 });
  }
});

test('subtest 50: Interactive Service Price Calculator & 4 Production Categories', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const jsSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // 1. Verify 4 Service Packages matching mint card layout
  assert.match(indexHtml, /Package 1[\s\S]*?Packaging<\/span>\s*<span[^>]*>Prepress &amp; Dielines/);
  assert.match(indexHtml, /Package 2[\s\S]*?Manual Vector Art<\/span>\s*<span[^>]*>Creation/);
  assert.match(indexHtml, /Package 3[\s\S]*?Color Separation<\/span>\s*<span[^>]*>&amp; Print Preparation/);
  assert.match(indexHtml, /Package 4[\s\S]*?Apparel &amp; Merchandise<\/span>\s*<span[^>]*>Artwork Preparation/);

  // 2. Verify all 4 card industry minimums and all 32 sub-services (8 per package) with per-service monthly increments
  const expectedCardMinimums = [
    { name: 'Packaging Prepress &amp; Dielines', baseMin: '290', baseMax: '360', minMonthly: '350' },
    { name: 'Manual Vector Art Creation', baseMin: '190', baseMax: '260', minMonthly: '250' },
    { name: 'Color Separation &amp; Print Preparation', baseMin: '140', baseMax: '210', minMonthly: '200' },
    { name: 'Apparel &amp; Merchandise Artwork Preparation', baseMin: '190', baseMax: '260', minMonthly: '250' }
  ];
  for (const card of expectedCardMinimums) {
    const cardRx = new RegExp(`data-package-name="${card.name}"[^>]*data-base-min="${card.baseMin}"[^>]*data-base-max="${card.baseMax}"[^>]*data-min-monthly="${card.minMonthly}"`);
    assert.match(indexHtml, cardRx, `Card ${card.name} must define industry minimum $${card.minMonthly}/mo`);
    assert.match(indexHtml, new RegExp(`data-min-monthly="${card.minMonthly}"[^>]*>\\s*From \\$${card.minMonthly}`), `Card ${card.name} footer must display From $${card.minMonthly} / mo`);
  }

  const requiredSubservices = [
    // Package 1: Packaging Prepress & Dielines (8)
    { id: 'pkg_dieline', addMin: '110', addMax: '160' },
    { id: 'pkg_adaptation', addMin: '95', addMax: '135' },
    { id: 'pkg_bleed_trim', addMin: '60', addMax: '90' },
    { id: 'pkg_trapping_checks', addMin: '70', addMax: '100' },
    { id: 'pkg_preflight_pdf', addMin: '70', addMax: '100' },
    { id: 'pkg_label_design', addMin: '160', addMax: '240' },
    { id: 'pkg_custom_box', addMin: '210', addMax: '340' },
    { id: 'pkg_pouch_mylar', addMin: '110', addMax: '160' },

    // Package 2: Manual Vector Art Creation (8)
    { id: 'vec_simple', addMin: '70', addMax: '100' },
    { id: 'vec_standard', addMin: '110', addMax: '150' },
    { id: 'vec_complex', addMin: '160', addMax: '220' },
    { id: 'vec_mascot', addMin: '210', addMax: '290' },
    { id: 'vec_typography', addMin: '60', addMax: '90' },
    { id: 'vec_custom_tshirt', addMin: '140', addMax: '200' },
    { id: 'vec_pod_merch', addMin: '95', addMax: '140' },
    { id: 'vec_sketch_to_vector', addMin: '90', addMax: '130' },

    // Package 3: Color Separation & Print Preparation (8)
    { id: 'sep_spot_1_2', addMin: '65', addMax: '95' },
    { id: 'sep_spot_3_4', addMin: '90', addMax: '130' },
    { id: 'sep_spot_5_plus', addMin: '120', addMax: '175' },
    { id: 'sep_cmyk', addMin: '95', addMax: '140' },
    { id: 'sep_pantone', addMin: '70', addMax: '100' },
    { id: 'sep_simulated', addMin: '160', addMax: '240' },
    { id: 'sep_underbase', addMin: '60', addMax: '90' },
    { id: 'sep_halftone_film', addMin: '75', addMax: '110' },

    // Package 4: Apparel & Merchandise Artwork Preparation (8)
    { id: 'app_dtf_transparent', addMin: '60', addMax: '90' },
    { id: 'app_halo_cleanup', addMin: '60', addMax: '90' },
    { id: 'app_sizing_placement', addMin: '65', addMax: '95' },
    { id: 'app_gang_sheet', addMin: '85', addMax: '125' },
    { id: 'app_screen_cleanup', addMin: '95', addMax: '140' },
    { id: 'app_prod_png_pdf', addMin: '65', addMax: '95' },
    { id: 'app_sublimation_aop', addMin: '120', addMax: '175' },
    { id: 'app_seamless_pattern', addMin: '150', addMax: '220' }
  ];

  for (const item of requiredSubservices) {
    const rx = new RegExp(`data-service-id="${item.id}"[\\s\\S]*?data-add-min="${item.addMin}"[\\s\\S]*?data-add-max="${item.addMax}"`);
    assert.match(indexHtml, rx, `Sub-service ${item.id} must define per-service monthly increment ${item.addMin}-${item.addMax}`);
  }

  // Verify each of the 4 cards has exactly 8 services
  const cardMatches = indexHtml.match(/<article class="pra-calc-card[\s\S]*?<\/article>/g) || [];
  assert.equal(cardMatches.length, 4, 'Must have exactly 4 service package cards');
  for (let idx = 0; idx < cardMatches.length; idx++) {
    const count = (cardMatches[idx].match(/class="pra-calc-checkbox/g) || []).length;
    assert.equal(count, 8, `Package ${idx + 1} must have exactly 8 services`);
  }

  // 3. Verify unrestricted checkmarks (no exclusive group limits, no quantity inputs)
  assert.doesNotMatch(indexHtml, /data-exclusive-group/, 'Checkboxes must not have mutually exclusive limits');
  assert.doesNotMatch(indexHtml, /pra-calc-stepper-input/, 'Must not include item quantity inputs');

  // 4. Verify Monthly Packages title, Billing Toggle, 20% Discount Badges, Per-Card Estimated Monthly Price, Workload confirmation text, Equal Heading Alignment, Floating Bar, and Sitewide Typography
  const pkgSectionMatch = indexHtml.match(/<section id="packages"[\s\S]*?<\/section>/);
  assert.ok(pkgSectionMatch, '#packages section must exist');
  assert.match(pkgSectionMatch[0], /Interactive Monthly<\/span>\s*<span[^>]*>Packages<\/span>/, 'Section title must clearly say Interactive Monthly Packages');
  assert.match(pkgSectionMatch[0], /id="billingCycleToggle"/, 'Billing toggle must exist');
  assert.match(pkgSectionMatch[0], /data-billing-btn="monthly"/, 'Monthly billing button must exist');
  assert.match(pkgSectionMatch[0], /data-billing-btn="bimonthly"/, '2-month billing button must exist');
  assert.match(pkgSectionMatch[0], /2-Month Billing[\s\S]*?20% Off/, '2-month toggle button must promote 20% off');
  assert.equal((pkgSectionMatch[0].match(/class="pra-card-discount-badge"/g) || []).length, 4, 'Each of the 4 cards has a discount badge controlled by billing state');
  const brandSystemCss = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/brand-system.css'), 'utf8');
  assert.match(brandSystemCss, /#serviceCalculatorGrid#serviceCalculatorGrid#serviceCalculatorGrid \.pra-calc-card\s*\{[\s\S]*?background:\s*#F3FBF7/, 'Pricing cards must retain their soft-green background');
  assert.match(brandSystemCss, /\.pra-card-discount-badge\s*\{\s*display:\s*none\s*!important/, 'Discount badges must be hidden by default');
  assert.match(brandSystemCss, /\.pra-card-discount-badge\.is-active\s*\{\s*display:\s*inline-flex\s*!important/, 'Discount badges only appear in the selected 2-month state');
  assert.match(jsSrc, /discountBadgeEl\.classList\.toggle\('is-active', isBimonthly\)/, 'Badge visibility follows the selected billing cycle');
  assert.match(jsSrc, /discountBadgeEl\.textContent = isBimonthly \? 'Save 20% on 2-Mo' : ''/, 'The savings label appears only while 2-month billing is selected');
  assert.match(indexHtml, /INCLUDED WORK/);
  assert.doesNotMatch(indexHtml, /Quotation based/, 'Quotation based line must be removed');
  assert.doesNotMatch(jsSrc, /Quotation based/, 'Quotation based line must be removed from JS');
  assert.equal((indexHtml.match(/Estimated Monthly Price<\/p>/g) || []).length, 4, 'Each of the 4 cards must display Estimated Monthly Price');
  assert.equal((pkgSectionMatch[0].match(/Price confirmed based on workload &amp; requirements<\/p>/g) || []).length, 4, 'Each card must clearly explain price confirmation based on workload and requirements');
  assert.equal((pkgSectionMatch[0].match(/md:min-h-\[3\.5rem\]/g) || []).length, 4, 'All 4 card titles must share equal min-height alignment');
  assert.equal((pkgSectionMatch[0].match(/class="pra-card-clear/g) || []).length, 4, 'Each card must include a Clear button');
  assert.match(pkgSectionMatch[0], /id="calcFloatingBar"/);
  assert.match(pkgSectionMatch[0], /id="calcFloatingWhatsAppBtn"[^>]*href="https:\/\/api\.whatsapp\.com\/send\?phone=923100666795/);
  assert.doesNotMatch(pkgSectionMatch[0], /Packaging converters, manufacturers/, 'Card descriptions must be removed');
  assert.doesNotMatch(pkgSectionMatch[0], /companies with low-resolution artwork/, 'Card descriptions must be removed');
  assert.doesNotMatch(pkgSectionMatch[0], /Screen-printing businesses, DTF printers/, 'Card descriptions must be removed');
  assert.doesNotMatch(pkgSectionMatch[0], /POD sellers, apparel brands/, 'Card descriptions must be removed');
  assert.match(indexHtml, /id="calcSharedScopeNote"/);
  assert.match(indexHtml, /id="calcSharedWhatsAppBtn"[^>]*href="https:\/\/api\.whatsapp\.com\/send\?phone=923100666795/);
  assert.match(indexHtml, /Discuss Selected Monthly Plan on WhatsApp/);
  assert.doesNotMatch(indexHtml, /pra-card-wa-btn/, 'Must have one shared CTA below all cards instead of 4 per-card CTAs');
  assert.doesNotMatch(indexHtml, /id="priceEstimateSummary"/, 'Dark summary box must be removed');
  assert.doesNotMatch(indexHtml, /id="calcRequestQuoteBtn"/, 'Must not attach quote button to project brief');
  assert.doesNotMatch(pkgSectionMatch[0], /font-mono/, 'Packages section must use Plus Jakarta Sans, not monospace');
  assert.match(pkgSectionMatch[0], /font-sans font-normal text-\[15px\] text-\[#4B5563\]/, 'Packages text must match sitewide body typography rule');
  assert.match(pkgSectionMatch[0], /font-display text-lg sm:text-xl font-bold leading-snug/, 'Package card titles must match sitewide card heading size');

  // 5. Verify mint-green card style, circular green checkmark CSS (!important override), billing toggle, discount badge, floating bar CSS, and Plus Jakarta Sans font
  assert.match(cssSrc, /input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)/);
  assert.match(cssSrc, /\.pra-calc-section\s*\{[\s\S]*?font-family:\s*var\(--font-primary\)/);
  assert.match(cssSrc, /\.pra-card-price\s*\{[\s\S]*?font-family:\s*var\(--font-primary\)/);
  assert.match(cssSrc, /\.pra-calc-card\s*\{\s*background-color:\s*#F3FBF7/);
  assert.match(cssSrc, /\.pra-calc-checkbox\s*\{[\s\S]*?border-radius:\s*9999px/);
  assert.match(cssSrc, /\.pra-calc-checkbox:checked\s*\{[\s\S]*?background-color:\s*#15803D\s*!important/);
  assert.match(cssSrc, /\.pra-calc-cta-btn\s*\{\s*background-color:\s*#1DBF73/);
  assert.match(cssSrc, /\.pra-calc-floating-bar\s*\{/);
  assert.match(cssSrc, /\.pra-billing-toggle\s*\{/);
  assert.match(cssSrc, /\.pra-billing-btn\.is-active\s*\{/);
  assert.match(cssSrc, /\.pra-card-discount-badge\.is-active\s*\{/);
  assert.doesNotMatch(cssSrc, /\.pra-calc-summary-panel/);

  // 6. Verify JavaScript monthly & 2-month (20% discount) calculation engine
  const cardFnMatch = jsSrc.match(/function computeCardMonthlyRange\(baseMin, baseMax, items\)[\s\S]*?\n\}/);
  const totalFnMatch = jsSrc.match(/function computeMonthlyEstimateRange\(cardEntries\)[\s\S]*?\n\}/);
  const billingFnMatch = jsSrc.match(/function applyBillingCycleToRange\(range, billingCycle\)[\s\S]*?\n\}/);
  assert.ok(cardFnMatch && totalFnMatch && billingFnMatch, 'computeCardMonthlyRange, computeMonthlyEstimateRange & applyBillingCycleToRange must exist in agency-animations.js');
  const { computeCardRange, computeTotalRange, applyBilling } = new Function(
    `${cardFnMatch[0]}; ${totalFnMatch[0]}; ${billingFnMatch[0]}; return { computeCardRange: computeCardMonthlyRange, computeTotalRange: computeMonthlyEstimateRange, applyBilling: applyBillingCycleToRange };`
  )();

  assert.deepEqual(computeCardRange(290, 360, []), { min: 0, max: 0 });
  // Packaging Prepress: cheapest 1 service hits $350-$450 minimum; adding dieline increases by +$110-$160
  assert.deepEqual(computeCardRange(290, 360, [{ addMin: 60, addMax: 90 }]), { min: 350, max: 450 });
  assert.deepEqual(computeCardRange(290, 360, [{ addMin: 60, addMax: 90 }, { addMin: 110, addMax: 160 }]), { min: 460, max: 610 });
  // Packaging Prepress: custom box solo = $500-$700
  assert.deepEqual(computeCardRange(290, 360, [{ addMin: 210, addMax: 340 }]), { min: 500, max: 700 });
  // Color Separation: cheapest 1 service hits $200-$300 minimum; adding simulated process adds +$160-$240
  assert.deepEqual(computeCardRange(140, 210, [{ addMin: 60, addMax: 90 }]), { min: 200, max: 300 });
  assert.deepEqual(computeCardRange(140, 210, [{ addMin: 60, addMax: 90 }, { addMin: 160, addMax: 240 }]), { min: 360, max: 540 });
  // Multi-card sum matches sum of active cards
  assert.deepEqual(
    computeTotalRange([
      { baseMin: 290, baseMax: 360, items: [{ addMin: 60, addMax: 90 }] },
      { baseMin: 140, baseMax: 210, items: [{ addMin: 60, addMax: 90 }] }
    ]),
    { min: 550, max: 750 }
  );
  // Billing cycle helper: monthly vs 2-month with 20% discount
  assert.deepEqual(applyBilling({ min: 350, max: 450 }, 'monthly'), {
    min: 350,
    max: 450,
    regularMin: 350,
    regularMax: 450,
    monthlyEqMin: 350,
    monthlyEqMax: 450,
    unit: '/ mo',
    isDiscounted: false
  });
  assert.deepEqual(applyBilling({ min: 350, max: 450 }, 'bimonthly'), {
    min: 560,
    max: 720,
    regularMin: 700,
    regularMax: 900,
    monthlyEqMin: 280,
    monthlyEqMax: 360,
    unit: '/ 2 mos',
    isDiscounted: true
  });

  assert.match(jsSrc, /function initServicePriceCalculator\(\)/);
  assert.match(jsSrc, /initServicePriceCalculator\(\);/);
  assert.match(jsSrc, /syncBillingButtons/);
  assert.match(jsSrc, /updateCardSummaries/);
  assert.match(jsSrc, /updateSharedCTA/);
  assert.match(jsSrc, /syncFloatingVisibility/);
  assert.match(jsSrc, /923100666795/);
  assert.match(jsSrc, /workload and project requirements/);
  assert.doesNotMatch(jsSrc, /calcGrandTotal/);
  assert.doesNotMatch(jsSrc, /exclusiveGroup/);
  assert.doesNotMatch(jsSrc, /calcRequestQuoteBtn/);
  assert.doesNotMatch(jsSrc, /projectBriefForm/);
});

test('subtest 51: FAQ #4/#5 quote-confirmed & Payoneer parity, Legal Summary sync, and clean WhatsApp CTA', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const jsSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // 1. Verify #faqJsonLd and visible #faq-panel-4 / #faq-panel-5 match exactly and reflect Payoneer / scope-confirmed workflow
  const scriptMatch = indexHtml.match(/<script id="faqJsonLd" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, '#faqJsonLd must exist');
  const schema = JSON.parse(scriptMatch[1]);

  const panel4Match = indexHtml.match(/id="faq-panel-4"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);
  const panel5Match = indexHtml.match(/id="faq-panel-5"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);
  assert.ok(panel4Match && panel5Match, 'FAQ #4 and #5 panels must exist');

  const panel4Text = panel4Match[1].replace(/\s+/g, ' ').trim();
  const panel5Text = panel5Match[1].replace(/\s+/g, ' ').trim();

  assert.equal(schema.mainEntity[3].acceptedAnswer.text, panel4Text, 'FAQ #4 JSON-LD must match visible FAQ #4 answer');
  assert.equal(schema.mainEntity[4].acceptedAnswer.text, panel5Text, 'FAQ #5 JSON-LD must match visible FAQ #5 answer');

  assert.match(panel4Text, /fixed-price packages/i);
  assert.match(panel4Text, /confirmed quote and delivery schedule before work begins/i);
  assert.match(panel5Text, /Digital proofs are shared inside Your Order/i);
  assert.match(panel5Text, /does not process payments or collect card or bank credentials/i);
  assert.match(panel5Text, /Payoneer payment links/i);
  assert.match(panel5Text, /manually verify payment confirmation/i);

  // 2. Verify preserved WhatsApp CTA and removal of orphaned #calcSendBriefBtn references
  assert.match(indexHtml, /id="calcSharedWhatsAppBtn"[^>]*href="https:\/\/api\.whatsapp\.com\/send\?phone=923100666795/);
  assert.doesNotMatch(indexHtml, /calcSendBriefBtn/);
  assert.doesNotMatch(jsSrc, /calcSendBriefBtn|buildCalculatorBriefPayload|PACKAGE_TO_BRIEF_SERVICE|pra_selected_package_brief/);

  // 3. Verify Legal Summary quick modal is in sync (no stale $25/hr pricing text)
  assert.doesNotMatch(jsSrc, /\$25\/hr/);
  assert.match(jsSrc, /Payoneer payment links verified manually inside Your Order/i);
});


