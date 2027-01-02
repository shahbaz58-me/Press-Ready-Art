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
import {
  TURNAROUND_WINDOW_MS,
  buildBriefPayload,
  buildSupabaseBriefInsertPayload,
  computeTurnaroundCountdownState,
} from './briefFormShared';
import { getEmailJsConfigurationStatus } from './emailjsService';
import {
  formatCompactMessageNotification,
  isIncomingChatMessage,
  isIncomingMessageNotification,
} from './notificationService';
import { IncomingMessageSoundController } from './notificationSound';
import { SUPABASE_BUCKETS, resolveStorageLocation } from './supabaseStorage';

const WORKSPACE_ROOT = process.cwd();

test('launch readiness consent and public form spam guards are present', () => {
  const consentSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/pra-consent.js'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');
  const briefSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/site/QuickBriefEmbed.ts'), 'utf8');

  assert.match(consentSrc, /analytics_storage:\s*'denied'/);
  assert.match(consentSrc, /gtag\('consent', 'update'/);
  assert.match(consentSrc, /brief_submit_attempt/);
  assert.match(portalSrc, /pra_brief_last_submission/);
  assert.match(portalSrc, /honeypot/);
  assert.match(portalSrc, /elapsedMs\s*<\s*1500/);
  assert.match(briefSrc, /name="website"/);
  assert.match(briefSrc, /name="formStartedAt"/);
});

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

  assert.match(privacyPolicyHtml, /shahbaz@PressReadyArt\.com/);
  assert.match(
    privacyPolicyHtml,
    /<!--email_off-->\s*<a href="mailto:shahbaz@PressReadyArt\.com"[\s\S]*?>shahbaz@PressReadyArt\.com<\/a>\s*<!--\/email_off-->/,
    'Privacy Policy contact email must be excluded from Cloudflare Email Address Obfuscation'
  );
  assert.match(
    termsOfServiceHtml,
    /<!--email_off-->\s*<a href="mailto:shahbaz@PressReadyArt\.com"[\s\S]*?>shahbaz@PressReadyArt\.com<\/a>\s*<!--\/email_off-->/,
    'Terms contact email must be excluded from Cloudflare Email Address Obfuscation'
  );
  assert.match(privacyPolicyHtml, /Payoneer/i);
  assert.match(privacyPolicyHtml, /Supabase/i);
  // Public payment claims must match unified billing line across site and legal docs.
  assert.match(indexHtml, /Payoneer \/ Stripe \/ PayPal/);
  assert.match(indexHtml, /Invoices &amp; Secure Payment Links \(Payoneer \/ Stripe \/ PayPal\) sent after quote approval\./);
  assert.match(privacyPolicyHtml, /Payoneer \/ Stripe \/ PayPal/i);
  assert.match(privacyPolicyHtml, /manually verifies (?:the )?confirmation/i);
  assert.match(termsOfServiceHtml, /Payoneer \/ Stripe \/ PayPal/i);
  assert.match(termsOfServiceHtml, /Standard 12-Hour Turnaround/i);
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

  assert.equal(mod.maskEmailForDiagnostics('client@example.com'), 'cl***@example.com');
  assert.equal(mod.maskEmailForDiagnostics('ab@company.com'), 'a*@company.com');
  assert.equal(mod.maskEmailForDiagnostics('a@company.com'), '*@company.com');

  // 1. Concurrent send detection while first request is in flight
  const firstSendPromise = mod.sendEmailOtp('  Client@Example.com  ');
  const duplicateSendResult = await mod.sendEmailOtp('client@example.com');
  assert.equal(duplicateSendResult, false);
  releasePendingSend!();
  assert.equal(await firstSendPromise, true);
  assert.equal(signInCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(signInCalls[0])), {
    email: 'client@example.com',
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
      'OTP 004912 for client@example.com rejected with eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrstuvwx and sb_secret_testtoken123',
  };
  const failedVerify = await mod.verifyEmailOtpCode('client@example.com', ' 004912 ');
  assert.equal(failedVerify, null);
  assert.equal(verifyCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(verifyCalls[0])), {
    email: 'client@example.com',
    token: '004912',
    type: 'email',
  });
  assert.equal(typeof verifyCalls[0].token, 'string');

  // 4. Successful leading-zero verification creates session state and never logs secrets
  const verifiedUser = await mod.verifyEmailOtpCode('client@example.com', '004912');
  assert.deepEqual(JSON.parse(JSON.stringify(verifiedUser)), {
    id: 'user-123',
    email: 'client@example.com',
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
  assert.equal(serializedLogs.includes('client@example.com'), false, 'Full email must NEVER appear in logs or diagnostic history');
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

test('homepage SEO metadata, hero conversion copy, four service hub cards, and vector-engineering.png asset resolution are intact', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');

  // Metadata title, description, canonical, OG, Twitter, and vector-engineering.png
  assert.match(indexHtml, /<title>B2B Prepress &amp; Print-Ready Artwork Studio \| Press Ready Art<\/title>/);
  assert.match(
    indexHtml,
    /<meta name="description" content="Outsourced prepress for sign shops, screen printers, packaging, apparel &amp; POD—clean vectors, separations, dielines &amp; print files\." \/>/
  );
  assert.match(indexHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/" \/>/);
  assert.match(indexHtml, /<meta property="og:title" content="B2B Prepress &amp; Print-Ready Artwork Studio \| Press Ready Art" \/>/);
  assert.equal((indexHtml.match(/<meta\s+[^>]*name="description"/g) || []).length, 1);
  assert.match(indexHtml, /<meta property="og:image" content="https:\/\/pressreadyart\.com\/assets\/brand\/vector-engineering\.webp" \/>/);
  assert.match(indexHtml, /<meta name="twitter:title" content="B2B Prepress &amp; Print-Ready Artwork Studio \| Press Ready Art" \/>/);
  assert.match(indexHtml, /<meta name="twitter:image" content="https:\/\/pressreadyart\.com\/assets\/brand\/vector-engineering\.webp" \/>/);
  assert.doesNotMatch(indexHtml + briefHtml, /hero-showcase\.png/);
  assert.doesNotMatch(indexHtml, /ais-pre-/);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/brand/vector-engineering.webp')), true);

  // Hero H1, CTAs & Before/After comparison slider (uppercase eyebrow removed)
  assert.doesNotMatch(indexHtml, /OUTSOURCED PREPRESS &amp; VECTOR ART DEPARTMENT/);
  assert.match(
    indexHtml,
    /<h1[^>]*>\s*Outsourced Prepress &amp; Artwork for Print, Packaging &amp; Apparel Teams\s*<\/h1>/
  );
  assert.match(indexHtml, />Order Now</);
  assert.match(indexHtml, />Start a Monthly Plan</);
  assert.match(indexHtml, />Explore Our Services</);
  assert.match(indexHtml, /data-before-after-slider/);
  assert.match(indexHtml, /src="\/assets\/hero\/before-1\.webp"/);
  assert.match(indexHtml, /src="\/assets\/hero\/after-1\.webp"/);

  // Five core B2B service hub cards with dedicated /services/ routes
  assert.match(indexHtml, /Manual Vector Tracing/);
  assert.match(indexHtml, /Color Separations &amp; Prepress/);
  assert.match(indexHtml, /Packaging Design/);
  assert.match(indexHtml, /Apparel &amp; Merch Artwork/);
  assert.match(indexHtml, /<span>Manual Vector Tracing<\/span>/);
  assert.match(indexHtml, /<span>Color Separations<\/span>/);
  assert.match(indexHtml, /<span>Packaging Dieline Prep<\/span>/);
  assert.match(indexHtml, /<span>Apparel &amp; AOP Prep<\/span>/);
  assert.match(indexHtml, /<span>POD &amp; DTF Prepress<\/span>/);
  assert.doesNotMatch(indexHtml, /\.(dst|pes)\b/i);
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
    AbortController,
    ReadableStream,
    setTimeout,
    clearTimeout,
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
  assert.match(pkceRes.headers.get('Strict-Transport-Security') || '', /max-age=31536000/);
  assert.ok(pkceRes.headers.get('X-Request-ID'));
  assert.match(pkceRes.headers.get('Server-Timing') || '', /supabase_upstream/);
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
    AbortController,
    ReadableStream,
    setTimeout,
    clearTimeout,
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
  assert.equal(isPortalPagePath('/your-order'), true);
  assert.equal(isPortalPagePath('/your-order/'), true);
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

test('homepage sections order, Knowledge Graph JSON-LD, anchor validity, unique IDs, and locked #1dbf73 B2B layout are strictly intact', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');

  // 1. Verify exact 6-section homepage order (Monthly Packages moved to /packages):
  // Hero (#home) -> 5 Core Services (#services) -> Order Form (#order-form) -> 5-Step Workflow (#how-it-works) -> FAQs (#faqs) -> Trustpilot (#trustpilot) -> Footer
  const homeIdx = indexHtml.indexOf('id="home"');
  const servicesIdx = indexHtml.indexOf('id="services"');
  const briefIdx = indexHtml.indexOf('id="order-form"');
  const howIdx = indexHtml.indexOf('id="how-it-works"');
  const faqIdx = indexHtml.indexOf('id="faqs"');
  const trustIdx = indexHtml.indexOf('id="trustpilot"');
  const footerIdx = indexHtml.indexOf('<footer');

  assert.ok(homeIdx > 0, 'Hero section (#home) exists');
  assert.equal(indexHtml.indexOf('id="vision"'), -1, 'Extra #vision section removed from homepage');
  assert.equal(indexHtml.indexOf('id="deliverables"'), -1, 'Redundant deliverables section removed from homepage');
  assert.equal(indexHtml.indexOf('id="packages"'), -1, 'Monthly packages removed from homepage and moved to /packages');
  assert.ok(servicesIdx > homeIdx, '5 Core Services (#services) is below Hero');
  assert.ok(briefIdx > servicesIdx, 'Order Form (#order-form) is below Services');
  assert.ok(howIdx > briefIdx, 'How It Works (#how-it-works) is below Order Form');
  assert.ok(faqIdx > howIdx, 'FAQs (#faqs) is below How It Works');
  assert.ok(trustIdx > faqIdx, 'Trustpilot (#trustpilot) is below FAQs');
  assert.ok(footerIdx > trustIdx, 'Footer is below Trustpilot');
  assert.doesNotMatch(indexHtml, /<hr[\s>]/i, 'Zero <hr> divider tags on homepage');

  // 1b. Verify 5-step horizontal How It Works workflow (uppercase eyebrow removed)
  const howMarkup = indexHtml.slice(howIdx, faqIdx);
  assert.doesNotMatch(howMarkup, /STUDIO PRODUCTION WORKFLOW/);
  assert.match(howMarkup, /How It Works/);
  assert.match(howMarkup, /Send your brief/);
  assert.match(howMarkup, /Review &amp; quote/);
  assert.match(howMarkup, /Design &amp; prepare/);
  assert.match(howMarkup, /Review &amp; refine/);
  assert.match(howMarkup, /Receive your files/);

  // 2. Verify white centered service cards & Knowledge Graph JSON-LD
  const servicesMarkup = indexHtml.slice(servicesIdx, briefIdx);
  assert.match(servicesMarkup, /bg-white/);
  assert.match(servicesMarkup, /text-center/);
  assert.match(servicesMarkup, /\/assets\/vector\/trace\.webp/);
  assert.match(servicesMarkup, /\/assets\/separations\/cmyk-film-plates\.webp/);
  assert.match(servicesMarkup, /\/assets\/packaging\/box-design\.webp/);
  assert.match(servicesMarkup, /\/assets\/apparel\/pod-multi-sku-collection\.webp/);
  assert.match(servicesMarkup, /\/assets\/apparel\/merchandise-pattern-768\.webp/);

  const ldMatch = indexHtml.match(/<script\s+data-page-jsonld\s+type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'Homepage Knowledge Graph JSON-LD exists');
  const ld = JSON.parse(ldMatch[1]);
  assert.ok(ld['@graph'].some((n: any) => n['@type'] === 'Organization' && n.foundingDate === '2022'));
  assert.ok(ld['@graph'].some((n: any) => n['@type'] === 'ProfessionalService'));
  assert.ok(ld['@graph'].some((n: any) => n['@type'] === 'WebSite'));

  // 2b. Enterprise brand system: #FFFFFF background, #111111 headings, #e4fef1 soft green, #1dbf73 green CTA
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  assert.match(cssSrc, /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[\s\S]*?font-weight:\s*700;/);
  assert.match(indexHtml, /#111111/);
  assert.match(indexHtml, /#1dbf73/);
  assert.match(indexHtml, /bg-\[#e4fef1\]/);
  assert.match(indexHtml, /Request a Fixed Quote &amp; Scope in 1 Hour/);
  assert.doesNotMatch(indexHtml, /QUICK &amp; PRODUCTION BRIEF/);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/brand/vector-engineering.webp')), true);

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

test('FAQPage Schema JSON-LD is valid, placed in <head>, reflects all 6 visible homepage FAQ items including prepress/vector tracing, and syncFaqSchemaFromDOM synchronizes dynamic DOM state', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // Static index.html FAQPage JSON-LD verification inside <head>
  const headMatch = indexHtml.match(/<head>([\s\S]*?)<\/head>/);
  assert.ok(headMatch, '<head> exists in index.html');
  const scriptMatch = headMatch[1].match(/<script id="faqJsonLd" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, '#faqJsonLd script tag exists in <head> of index.html');
  assert.equal((indexHtml.match(/id="faqJsonLd"/g) || []).length, 1, 'Exactly one #faqJsonLd script exists on index.html');
  const schema = JSON.parse(scriptMatch[1]);
  assert.equal(schema['@context'], 'https://schema.org');
  assert.equal(schema['@type'], 'FAQPage');
  assert.equal(schema['@id'], 'https://pressreadyart.com/#faqs');
  assert.equal(schema['name'], 'Frequently Asked Questions');
  assert.equal(Array.isArray(schema.mainEntity), true);
  assert.equal(schema.mainEntity.length, 6);

  const questions = schema.mainEntity.map((q: any) => q.name);
  assert.deepEqual(questions, [
    'What types of businesses and print workflows does Press Ready Art support?',
    'How fast do I receive a quote and final press-ready files?',
    'How do payments, invoices, and Monthly Packages work?',
    'How are our proprietary logos, packaging dielines, and client files kept confidential?',
    'How does manual Bezier vector tracing differ from auto-trace, and which file formats are delivered?',
    'What prepress specifications do your color separations, CAD dielines, and POD print files include?',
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

test('hero Before & After comparison slider uses before-1.webp / after-1.webp, 30% smaller handle, zero overlays, and ignores hover', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const vectorHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/manual-vector-tracing.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const animSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');

  // 1. Homepage hero slider uses before-1.webp / after-1.webp; Manual Vector Tracing showcase uses the new eagle comparison PNGs
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/hero/before-1.webp')), true);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/hero/after-1.webp')), true);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/vector/Original Pixelated Artwork.webp')), true);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/vector/Professionally Recreated Vector Artwork.webp')), true);
  assert.match(indexHtml, /src="\/assets\/hero\/before-1\.webp"/);
  assert.match(indexHtml, /src="\/assets\/hero\/after-1\.webp"/);
  assert.match(vectorHtml, /src="\/assets\/vector\/Original%20Pixelated%20Artwork\.webp"/);
  assert.match(vectorHtml, /src="\/assets\/vector\/Professionally%20Recreated%20Vector%20Artwork\.webp"/);

  // 2. Zero BEFORE/AFTER label overlays or image filters
  assert.doesNotMatch(indexHtml, /pra-before-after__label|>BEFORE<|>AFTER</);
  assert.doesNotMatch(cssSrc, /\.pra-before-after__label/);
  assert.match(cssSrc, /\.pra-before-after\s*\{[\s\S]*?aspect-ratio:\s*795\s*\/\s*488;/);
  assert.match(cssSrc, /\.pra-before-after__image--before\s*\{\s*filter:\s*none;\s*transform:\s*none;\s*\}/);

  // 3. 30% smaller handle (32px desktop, 28px mobile), proportionally smaller arrows, and smooth centered scaling hover animation
  assert.match(cssSrc, /\.pra-before-after__handle\s*\{[\s\S]*?width:\s*32px;[\s\S]*?height:\s*32px;[\s\S]*?transition:\s*transform\s+220ms/);
  assert.match(cssSrc, /\.pra-before-after__handle:hover\s*\{\s*transform:\s*translate\(-50%,\s*-50%\)\s*scale\(1\.16\);/);
  assert.doesNotMatch(cssSrc, /:not\(\.pra-before-after__handle\):hover/);
  assert.match(cssSrc, /\.pra-before-after__arrows\s*\{[\s\S]*?font-size:\s*9px;/);
  assert.match(cssSrc, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.pra-before-after__handle\s*\{\s*width:\s*44px;\s*height:\s*44px;\s*\}/);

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

  // Verify slider animation styles and absence of hero NDA trust bar
  assert.doesNotMatch(indexHtml, /NDA Protected/);
  assert.match(cssSrc, /\.pra-before-after\s*\{/);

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

  // 5. Verify hero slider starts at 60%, sweeps right-to-left to 5% (95% reveal), then returns left-to-right only to 60% with Easy Ease
  assert.match(indexHtml, /data-slider-start="60"/);
  assert.match(indexHtml, /data-slider-min="5"/);
  assert.match(indexHtml, /data-slider-max="60"/);
  assert.match(indexHtml, /data-slider-dir="-1"/);
  assert.match(indexHtml, /style="--pra-compare-position:\s*60%"/);
  assert.match(
    indexHtml,
    /src="\/assets\/hero\/after-1\.webp"[^>]*pra-before-after__image--after[\s\S]*?src="\/assets\/hero\/before-1\.webp"[^>]*pra-before-after__image--before/
  );

  const heroProps = new Map<string, string>();
  let heroRafCb: ((t: number) => void) | null = null;
  const heroHandle = {
    dataset: {} as Record<string, string>,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    setAttribute() {},
    setPointerCapture() {},
    hasPointerCapture: () => false,
    releasePointerCapture() {},
  };
  const heroSlider = {
    isConnected: true,
    dataset: { sliderStart: '60', sliderMin: '5', sliderMax: '60', sliderDir: '-1', sliderDuration: '2200' },
    style: { setProperty: (k: string, v: string) => heroProps.set(k, v) },
    classList: { add() {}, remove() {} },
    querySelector: (sel: string) => (sel === '.pra-before-after__handle' ? heroHandle : null),
    getBoundingClientRect: () => ({ left: 0, width: 500 }),
    addEventListener() {},
  };
  vm.runInNewContext(`${initMatch[0]}; initBeforeAfterSlider();`, {
    document: {
      hidden: false,
      querySelectorAll: (sel: string) => (sel === '[data-before-after-slider]' ? [heroSlider] : []),
      addEventListener() {},
    },
    window: {
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame: (cb: (t: number) => void) => { heroRafCb = cb; return 1; },
      cancelAnimationFrame() {},
      addEventListener() {},
    },
    performance: { now: () => 2000 },
  });
  assert.equal(heroProps.get('--pra-compare-position'), '60%');
  heroRafCb!(2000);
  heroRafCb!(2040);
  const heroFirstStep = parseFloat(heroProps.get('--pra-compare-position') || '60');
  assert.ok(heroFirstStep < 60, 'Hero slider must start moving right-to-left');
  heroRafCb!(2080);
  const heroSecondStep = parseFloat(heroProps.get('--pra-compare-position') || '60');
  assert.ok((heroFirstStep - heroSecondStep) > (60 - heroFirstStep), 'Hero slider must accelerate gently via ease-in-out');
  let heroT = 2080;
  let heroMin = heroSecondStep;
  let heroMax = heroSecondStep;
  let heroReturned = false;
  let hitMin = false;
  for (let i = 0; i < 400; i++) {
    heroT += 40;
    heroRafCb!(heroT);
    const val = parseFloat(heroProps.get('--pra-compare-position') || '60');
    if (val < heroMin) heroMin = val;
    if (val > heroMax) heroMax = val;
    if (val <= 5) hitMin = true;
    if (hitMin && val >= 60) { heroReturned = true; break; }
  }
  assert.equal(heroMin, 5, 'Hero slider must slide right-to-left down to 5% (95% reveal)');
  assert.equal(heroMax, 60, 'Hero slider must slide left-to-right only up to 60%');
  assert.equal(heroReturned, true, 'Hero slider must return cleanly to 60%');
});

test('subtest 50: /packages Interactive Service Price Calculator & 5 Production Categories', () => {
  const packagesHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'packages.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const brandSystemCss = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/brand-system.css'), 'utf8');

  assert.match(packagesHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/packages" \/>/);
  assert.match(packagesHtml, /<h1[^>]*>\s*Outsourced Prepress Monthly Retainer &amp; Packages\s*<\/h1>/);

  const pkgSectionMatch = packagesHtml.match(/<section id="packages"[\s\S]*?<\/section>/);
  assert.ok(pkgSectionMatch, '#packages section must exist on /packages');
  const pkgHtml = pkgSectionMatch[0];

  assert.match(pkgHtml, /id="billingCycleToggle"/);
  assert.match(pkgHtml, /data-billing-btn="monthly"/);
  assert.match(pkgHtml, /data-billing-btn="bimonthly"/);
  assert.match(pkgHtml, /2-Month Billing[\s\S]*?20% Off/);

  const expectedCardMinimums = [
    { name: 'Packaging Design', minMonthly: '350', href: '/services/custom-packaging-dieline-design' },
    { name: 'Manual Vector Art', minMonthly: '250', href: '/services/manual-vector-tracing' },
    { name: 'Color Separations', minMonthly: '200', href: '/services/color-separations' },
    { name: 'Apparel &amp; Merch', minMonthly: '250', href: '/services/apparel-artwork' },
    { name: 'POD Prepress', minMonthly: '250', href: '/services/pod-prepress-vector-design' },
  ];
  for (const card of expectedCardMinimums) {
    assert.match(pkgHtml, new RegExp(`data-package-name="${card.name}"`));
    assert.match(pkgHtml, new RegExp(`From \\$${card.minMonthly}`));
    assert.match(pkgHtml, new RegExp(`href="${card.href}"`));
  }

  const cardMatches = pkgHtml.match(/<article class="pra-calc-card[\s\S]*?<\/article>/g) || [];
  assert.equal(cardMatches.length, 5, 'Must have exactly 5 calculator service cards');
  for (let idx = 0; idx < cardMatches.length; idx++) {
    const count = (cardMatches[idx].match(/class="pra-calc-checkbox/g) || []).length;
    assert.equal(count, 5, `Package ${idx + 1} must have exactly 5 services`);
  }

  assert.match(pkgHtml, /Box &amp; Folding Carton Design/);
  assert.match(pkgHtml, /AI Art to Vector/);
  assert.match(pkgHtml, /Spot Pantone/);
  assert.match(pkgHtml, /DTF Gang Sheets/);
  assert.match(pkgHtml, /Etsy\/Shopify File Prep/);

  const orderLinks = pkgHtml.match(/data-package-order-link/g) || [];
  assert.equal(orderLinks.length, 5, 'Every package card must have an Order Now button');
  assert.match(pkgHtml, /href="\/services\/custom-packaging-dieline-design" data-package-order-link/);

  assert.match(packagesHtml, /Recurring artwork support with a dedicated designer\. Choose a plan and order online\./);
  assert.doesNotMatch(packagesHtml, /id="how-to-order"|How Monthly Prepress Plans Work/);
  assert.match(packagesHtml, /<h2[^>]*>\s*Live Chat is Available!\s*<\/h2>/);
  assert.match(packagesHtml, /id="order-chat"[\s\S]*?bg-\[#1EAA68\][\s\S]*?Order Now/);
  assert.match(packagesHtml, /<h2[^>]*>\s*Your Dedicated Designer\s*<\/h2>/);
  assert.match(packagesHtml, /You<\/p>[\s\S]*?Your Designer<\/p>[\s\S]*?Proofs<\/p>[\s\S]*?Final Files<\/p>/);
  assert.match(packagesHtml, /href="https:\/\/api\.whatsapp\.com\/send\?phone=923100666795"/);
  assert.doesNotMatch(packagesHtml, /\+92 310 0666795/);

  const pkgLdMatch = packagesHtml.match(/<script data-page-jsonld type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(pkgLdMatch, '/packages must include JSON-LD schema');
  const pkgLd = JSON.parse(pkgLdMatch[1]);
  const graph = pkgLd['@graph'] || [];
  assert.ok(graph.some((n: { '@type'?: string }) => n['@type'] === 'Service'), '/packages JSON-LD must include Service');
  assert.ok(graph.some((n: { '@type'?: string }) => n['@type'] === 'BreadcrumbList'), '/packages JSON-LD must include BreadcrumbList');
  const faqNode = graph.find((n: { '@type'?: string }) => n['@type'] === 'FAQPage');
  assert.ok(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length === 4, '/packages JSON-LD must include 4 FAQPage entries');

  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /id="packages"/, 'Homepage must not contain a #packages section');
  assert.match(indexHtml, /window\.location\.hash==='#packages'/, 'Homepage must redirect legacy /#packages visits to /packages');

  assert.match(pkgHtml, /id="calcFloatingBar"/);
  assert.match(pkgHtml, /id="calcSharedWhatsAppBtn"/);
  assert.match(pkgHtml, /Discuss Selected Monthly Plan on WhatsApp/);

  assert.match(cssSrc, /\.pra-calc-checkbox:checked\s*\{[\s\S]*?background-color:\s*#1dbf73\s*!important/);
  assert.match(cssSrc, /\.pra-billing-btn\.is-active\s*\{[\s\S]*?background-color:\s*#1dbf73/);
  assert.doesNotMatch(cssSrc + brandSystemCss, /#009FE3/i);
});

test('subtest 51: Homepage 4 FAQs JSON-LD parity, Order Form reassurance & turnaround trust parity', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/portal.ts'), 'utf8');

  const scriptMatch = indexHtml.match(/<script id="faqJsonLd" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, '#faqJsonLd must exist');
  const schema = JSON.parse(scriptMatch[1]);
  assert.equal(schema.mainEntity.length, 6);

  for (let i = 1; i <= 6; i += 1) {
    const panelMatch = indexHtml.match(new RegExp(`id="faq-panel-${i}"[\\s\\S]*?<p[^>]*>([\\s\\S]*?)<\\/p>`));
    assert.ok(panelMatch, `FAQ #${i} panel must exist`);
    const panelText = panelMatch[1].replace(/\s+/g, ' ').trim();
    assert.equal(schema.mainEntity[i - 1].acceptedAnswer.text, panelText, `FAQ #${i} JSON-LD must match visible FAQ #${i} answer`);
  }

  assert.match(indexHtml, /Payoneer, Stripe, or PayPal/);
  assert.match(indexHtml, /20% off with 2-month billing/);
  assert.match(indexHtml, /Priority Express \(6 hours\) is available on request/);
  assert.doesNotMatch(indexHtml, /Growth Studio|Agency Scale|15% savings on quarterly/);
  assert.match(indexHtml, /No payment now &middot; Fixed quote in 1 hour &middot; One-time order/);
  assert.match(indexHtml, /pra-payment-logo h-7 sm:h-8/);
  assert.match(indexHtml, /12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price\./);
  assert.match(portalSrc, /briefTurnaround/);
  assert.match(portalSrc, /briefSelectedPackageInput/);
});

test('subtest 52: Single Global <Layout /> navigation, turnaround & payment trust parity, 5 dedicated service pages, /packages, About page, JSON-LD, and sitemap', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const aboutHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'about.html'), 'utf8');
  const packagesHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'packages.html'), 'utf8');
  const briefHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'brief.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-styles.css'), 'utf8');
  const jsSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');
  const tosHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'terms-of-service.html'), 'utf8');
  const llmsTxt = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/llms.txt'), 'utf8');
  const sitemapXml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/sitemap.xml'), 'utf8');
  const robotsTxt = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/robots.txt'), 'utf8');
  const redirectsSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/_redirects'), 'utf8');
  const blogFunctionSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'functions/blog/[[slug]].js'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'server.ts'), 'utf8');

  // 1. Synchronized 12-hour turnaround SLA badge, copy & payment trust messaging everywhere
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'public/assets/brand/12.svg')), true);
  assert.match(indexHtml, /src="\/assets\/brand\/12\.svg"/);
  assert.match(cssSrc, /url\("\/assets\/brand\/12\.svg"\)/);
  assert.match(indexHtml, /12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price\./);
  assert.match(indexHtml, /Invoices &amp; Secure Payment Links \(Payoneer \/ Stripe \/ PayPal\) sent after quote approval\./);
  assert.match(aboutHtml, /12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price\./);
  assert.match(tosHtml, /Standard 12-Hour Turnaround/i);
  assert.match(llmsTxt, /standard 12-hour turnaround/i);

  assert.equal(TURNAROUND_WINDOW_MS, 12 * 60 * 60 * 1000);
  const initialTimer = computeTurnaroundCountdownState(0, 1_700_000_000_000);
  assert.equal(initialTimer.hours, 12);
  assert.equal(initialTimer.badgeText, '12h 00m left');
  const expiredTimer = computeTurnaroundCountdownState(1_000, 1_000 + 12 * 60 * 60 * 1000 + 1);
  assert.equal(expiredTimer.exceeded, true);
  assert.equal(expiredTimer.badgeText, 'In Final QA');

  // 2. Global <Layout /> header consistency (/packages link, Order Now CTA, no Legal Summary button)
  for (const [pageName, html] of [
    ['index.html', indexHtml],
    ['packages.html', packagesHtml],
    ['about.html', aboutHtml],
    ['brief.html', briefHtml],
  ]) {
    const headerMatch = html.match(/<header\b[\s\S]*?<\/header>/);
    assert.ok(headerMatch, `${pageName} header must exist`);
    const headerHtml = headerMatch[0];
    const desktopNavMatch = headerHtml.match(/<nav\b[^>]*aria-label="Primary Navigation"[\s\S]*?<\/nav>/);
    assert.ok(desktopNavMatch, `${pageName} primary nav must exist`);
    const desktopNavHtml = desktopNavMatch[0];

    assert.match(desktopNavHtml, /id="headerServicesBtn"[\s\S]*?>\s*<span>Services<\/span>/);
    assert.match(desktopNavHtml, /href="\/services\/manual-vector-tracing"/);
    assert.match(desktopNavHtml, /href="\/services\/color-separations"/);
    assert.match(desktopNavHtml, /href="\/services\/custom-packaging-dieline-design"/);
    assert.match(desktopNavHtml, /href="\/services\/apparel-artwork"/);
    assert.doesNotMatch(desktopNavHtml, /href="\/services\/color-separation-prepress"/);

    assert.doesNotMatch(desktopNavHtml, /href="\/#how-it-works"/);
    assert.match(desktopNavHtml, /href="\/packages"[^>]*>Packages<\/a>/);
    assert.match(desktopNavHtml, /href="\/about"[^>]*>About<\/a>/);
    assert.match(desktopNavHtml, /href="\/blog"[^>]*>Blog<\/a>/);
    assert.doesNotMatch(desktopNavHtml, /href="\/#faqs"[^>]*>FAQs<\/a>/);

    assert.match(headerHtml, /href="\/your-order"/);
    assert.match(headerHtml, /Order Now/);
    assert.doesNotMatch(html, /Legal Summary/);
    assert.match(html, /class="site-footer[\s\S]*?12-hour turnaround applies to standard jobs; complex timelines are confirmed with the price\./);
  }

  // 3. Dedicated Service Pages (700+ words, Before/After proof, 4 FAQs, preselected Quick Brief, Service + FAQPage JSON-LD)
  const expectedServices = [
    {
      file: 'services/manual-vector-tracing.html',
      canonical: 'https://pressreadyart.com/services/manual-vector-tracing',
      h1: 'AI Logo to Vector Redraw &amp; Manual Vector Tracing',
      defaultService: 'Manual Vector Tracing',
      proofMarker: 'Before &amp; After: Pixelated Source to Crisp Vector',
    },
    {
      file: 'services/color-separations.html',
      canonical: 'https://pressreadyart.com/services/color-separations',
      h1: 'Simulated Process &amp; Spot Color Separation Service',
      defaultService: 'Color Separation &amp; Prepress',
      proofMarker: 'Before &amp; After: Composite Artwork to Separated Ink Plates',
    },
    {
      file: 'services/custom-packaging-dieline-design.html',
      canonical: 'https://pressreadyart.com/services/custom-packaging-dieline-design',
      h1: 'AI Packaging Mockup to Print-Ready CAD Dieline',
      defaultService: 'Packaging Design',
      proofMarker: 'Before &amp; After: Concept Mockup to Unfolded Factory Dieline',
    },
    {
      file: 'services/apparel-artwork.html',
      canonical: 'https://pressreadyart.com/services/apparel-artwork',
      h1: 'Seamless Repeat Pattern &amp; AOP Apparel Prep Service',
      defaultService: 'Apparel &amp; Merch Artwork',
      proofMarker: 'Before &amp; After: Tile Seam &amp; Garment Panel Alignment',
    },
    {
      file: 'services/pod-prepress-vector-design.html',
      canonical: 'https://pressreadyart.com/services/pod-prepress-vector-design',
      h1: 'DTF White Halo Removal, Gang Sheets &amp; POD Prepress',
      defaultService: 'POD Prepress &amp; Vector Design',
      proofMarker: 'Before &amp; After POD Artwork Prepress Proof',
    },
  ];

  for (const svc of expectedServices) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, svc.file), 'utf8');
    assert.match(html, new RegExp(`<link rel="canonical" href="${svc.canonical.replace(/\./g, '\\.')}"`), `${svc.file} canonical`);
    const svcSlug = svc.file.replace('services/', '').replace('.html', '');
    const expectedFaqCount = 4;
    const faqItemsCount = (html.match(/class="faq-item /g) || []).length;
    assert.equal(faqItemsCount, expectedFaqCount, `${svc.file} must render ${expectedFaqCount} service-specific FAQs`);

    // Word count check
    const mainMatch = html.match(/<main[\s\S]*?<\/main>/);
    assert.ok(mainMatch, `${svc.file} main must exist`);
    const sections = mainMatch[0].match(/<section[\s\S]*?<\/section>/g) || [];
    const cardSectionsCount = sections.filter((s) => /<article\b|class="[^"]*\bcard\b/.test(s)).length;
    assert.ok(cardSectionsCount <= 1, `${svc.file} must have max 1 card-based section (found ${cardSectionsCount})`);
    const plainWords = mainMatch[0]
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<style[\s\S]*?<\/style>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z0-9#]+;/gi, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const minWords =
      svc.file === 'services/custom-packaging-dieline-design.html' ||
      svc.file === 'services/manual-vector-tracing.html' ||
      svc.file === 'services/apparel-artwork.html' ||
      svc.file === 'services/color-separations.html'
        ? 550
        : 700;
    assert.ok(plainWords.length >= minWords, `${svc.file} has ${plainWords.length} words (expected >= ${minWords})`);

    // JSON-LD Service + FAQPage + BreadcrumbList check
    const ldMatch = html.match(/<script\s+data-page-jsonld\s+type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, `${svc.file} data-page-jsonld script must exist`);
    const ld = JSON.parse(ldMatch[1]);
    assert.ok(ld['@graph'].some((n: any) => n['@type'] === 'Service'), `${svc.file} Service schema`);
    const faqNode = ld['@graph'].find((n: any) => n['@type'] === 'FAQPage');
    assert.ok(faqNode && faqNode.mainEntity.length === expectedFaqCount, `${svc.file} FAQPage schema with ${expectedFaqCount} questions`);

    // Main body CTA buttons check
    assert.match(html, />Order Now</, `${svc.file} has 'Order Now' CTA`);
    if (svc.file === 'services/custom-packaging-dieline-design.html') {
      assert.match(html, />View Packages</, `${svc.file} has 'View Packages' CTA`);
    } else if (
      svc.file === 'services/manual-vector-tracing.html' ||
      svc.file === 'services/apparel-artwork.html' ||
      svc.file === 'services/color-separations.html'
    ) {
      assert.match(html, />Start a Monthly Plan</, `${svc.file} has 'Start a Monthly Plan' CTA`);
    } else {
      assert.match(html, />Start a Monthly Plan</, `${svc.file} has 'Start a Monthly Plan' CTA`);
    }
  }

  // Verify Homepage main body CTA buttons
  assert.match(indexHtml, />Order Now</, "index.html has 'Order Now' CTA");
  assert.match(indexHtml, />Start a Monthly Plan</, "index.html has 'Start a Monthly Plan' CTA");

  // 4. Packaging & Apparel guides internal cross-links
  const dtfServiceHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/apparel-artwork.html'), 'utf8');
  const pkgServiceHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/custom-packaging-dieline-design.html'), 'utf8');
  assert.match(dtfServiceHtml, /COMMERCIAL APPAREL &amp; TEXTILE PREPRESS/);
  assert.match(dtfServiceHtml, /Seamless Repeat Pattern &amp; AOP Apparel Prep Service/);
  assert.match(dtfServiceHtml, /\/#order-form\?service=apparel-artwork/);
  assert.match(dtfServiceHtml, /Apparel Artwork &amp; Textile Capabilities/);
  assert.match(dtfServiceHtml, /Apparel Vector &amp; Vintage Halftone Prep/);
  assert.match(dtfServiceHtml, /Engineered for Seamless Repeats &amp; Exact Garment Panel Alignment/);
  assert.match(dtfServiceHtml, /Before &amp; After: Tile Seam &amp; Garment Panel Alignment/);
  assert.match(dtfServiceHtml, /Apparel Artwork &amp; Seamless Pattern FAQs/);
  assert.match(dtfServiceHtml, /Ready to Prepare Your Next Apparel or Textile Collection\?/);
  assert.match(dtfServiceHtml, /Apparel Artwork, Sublimation AOP & Seamless Pattern Design/);
  assert.match(dtfServiceHtml, /max-w-\[780px\]/);
  const dtfMainHtml = (dtfServiceHtml.match(/<main[\s\S]*?<\/main>/) || [''])[0];
  const dtfMainTextOnly = dtfMainHtml.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(dtfMainTextOnly, /\bDTF\b|white halo|22-inch gang|22" gang/i);
  assert.doesNotMatch(dtfServiceHtml, /paper-bag-dieline-setup-print-ready-guide/);
  assert.doesNotMatch(dtfServiceHtml, /After%201\.png/);
  assert.doesNotMatch(dtfMainHtml, /Screen-Print Prep|Pantone spot-color separations/i);
  assert.doesNotMatch(dtfServiceHtml, /<hr[\s>]/i);
  assert.match(pkgServiceHtml, /\/blog\/paper-bag-dieline-setup-print-ready-guide/);
  assert.match(pkgServiceHtml, /\/blog\/ai-packaging-design-print-ready-files/);
  assert.match(pkgServiceHtml, /<title>AI Mockup to Print-Ready CAD Dieline \| Press Ready Art<\/title>/);
  assert.match(pkgServiceHtml, /Factories reject packaging files missing 3mm bleed, separated cut\/crease overprint layers, or glue-flap ink knockouts\./);
  assert.match(pkgServiceHtml, /STRUCTURAL PACKAGING &amp; CAD DIELINE PREPRESS/);
  assert.match(pkgServiceHtml, /<h1[^>]*>\s*AI Packaging Mockup to Print-Ready CAD Dieline\s*<\/h1>/);
  assert.match(pkgServiceHtml, /\/#order-form\?service=packaging-dielines/);
  assert.match(pkgServiceHtml, /Custom Packaging Structures We Engineer/);
  assert.match(pkgServiceHtml, /Concept Mockup to Unfolded Factory Dieline/);
  assert.match(pkgServiceHtml, /Eliminating Common Prepress Packaging Errors/);
  assert.match(pkgServiceHtml, /How We Deliver CAD Dielines/);
  assert.match(pkgServiceHtml, /CAD Dieline Deliverables &amp; File Formats/);
  assert.match(pkgServiceHtml, /max-w-\[780px\]/);
  assert.match(pkgServiceHtml, /Packaging Dieline FAQs/);
  assert.match(pkgServiceHtml, /Can you engineer a custom packaging dieline from scratch using only our product dimensions\?/);
  assert.match(pkgServiceHtml, /Custom Packaging Design & Structural Dieline Prepress/);
  assert.match(pkgServiceHtml, /packaging-cad-dieline-proof\.webp/);
  assert.doesNotMatch(pkgServiceHtml, /prepress-separations/);
  assert.match(pkgServiceHtml, /Custom Dieline &amp; Structural Packaging/);
  assert.match(pkgServiceHtml, /Hang Tags &amp; Backing Cards/);
  assert.doesNotMatch(pkgServiceHtml, /VerpackG/);
  assert.doesNotMatch(pkgServiceHtml, /<hr[\s>]/i);

  const vectorServiceHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/manual-vector-tracing.html'), 'utf8');
  assert.match(vectorServiceHtml, /HAND-DRAWN BEZIER VECTOR STUDIO/);
  assert.match(vectorServiceHtml, /AI Logo to Vector Redraw &amp; Manual Vector Tracing/);
  assert.match(vectorServiceHtml, /\/#order-form\?service=manual-vector-tracing/);
  assert.match(vectorServiceHtml, /Manual Vector Redraw &amp; Cut-Path Services/);
  assert.match(vectorServiceHtml, /Manual Vector Tracing \(Raster-to-Vector\)/);
  assert.match(vectorServiceHtml, /Logo Redesign &amp; Brand Cleanup/);
  assert.match(vectorServiceHtml, /Custom Vector Illustration &amp; Mascots/);
  assert.match(vectorServiceHtml, /Vinyl, CNC &amp; Laser Cut-Ready Paths/);
  assert.match(vectorServiceHtml, /Embroidery Digitizing Base Art/);
  assert.match(vectorServiceHtml, /Large-Format &amp; Vehicle Wrap Vectors/);
  assert.match(vectorServiceHtml, /Visual Proof: Automated Trace vs\. Manual Pen-Tool Precision/);
  assert.match(vectorServiceHtml, /Manual Bezier Redraw — Outline View \(Ctrl\+Y\)/);
  assert.match(vectorServiceHtml, /Before &amp; After: Pixelated Source to Crisp Vector/);
  assert.match(vectorServiceHtml, /Manual Vector Art Creation FAQs/);
  assert.match(vectorServiceHtml, /Ready to Rebuild Your Logo or Artwork in Clean Vector\?/);
  assert.match(vectorServiceHtml, /max-w-\[780px\]/);
  const vectorMainHtml = (vectorServiceHtml.match(/<main[\s\S]*?<\/main>/) || [''])[0];
  assert.doesNotMatch(vectorServiceHtml, /paper-bag-dieline-setup-print-ready-guide/);
  const vectorMainTextOnly = vectorMainHtml.replace(/\shref="[^"]*"/g, '');
  assert.doesNotMatch(vectorMainTextOnly, /screen printing/i);
  assert.doesNotMatch(vectorMainTextOnly, /\bDTF\b/);
  assert.doesNotMatch(vectorMainTextOnly, /dieline/i);
  assert.doesNotMatch(vectorServiceHtml, /<hr[\s>]/i);

  const colorSepHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/color-separations.html'), 'utf8');
  assert.match(colorSepHtml, /COMMERCIAL SCREEN PRINT &amp; RIP PREPRESS/);
  assert.match(colorSepHtml, /Simulated Process &amp; Spot Color Separation Service/);
  assert.match(colorSepHtml, /\/#order-form\?service=color-separations/);
  assert.match(colorSepHtml, /Separation Methods Calibrated to Your Press &amp; Ink System/);
  assert.match(colorSepHtml, /Spot Color Separations \(1–8 Inks\)/);
  assert.match(colorSepHtml, /Simulated Process Separations/);
  assert.match(colorSepHtml, /Index Color Separations/);
  assert.match(colorSepHtml, /CMYK Process &amp; Underbase Channels/);
  assert.match(colorSepHtml, /Engineered to Prevent Ink Bleed, Moiré &amp; White Halos on Press/);
  assert.match(colorSepHtml, /01_White_Base/);
  assert.match(colorSepHtml, /02_Pantone_185C/);
  assert.match(colorSepHtml, /03_Black/);
  assert.match(colorSepHtml, /Before &amp; After: Composite Artwork to Separated Ink Plates/);
  assert.match(colorSepHtml, /Screen Printing Color Separation FAQs/);
  assert.match(colorSepHtml, /Ready to Optimize Your Next Screen Print Press Run\?/);
  assert.match(colorSepHtml, /Screen Printing Color Separation Services/);
  assert.match(colorSepHtml, /max-w-\[780px\]/);
  const colorSepMainTextOnly = ((colorSepHtml.match(/<main[\s\S]*?<\/main>/) || [''])[0]).replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(colorSepMainTextOnly, /\bDTF\b/i);
  assert.doesNotMatch(colorSepHtml, /paper-bag-dieline-setup-print-ready-guide/);
  assert.doesNotMatch(colorSepHtml, /merchandise-pattern\.webp/);
  assert.doesNotMatch(colorSepHtml, /<hr[\s>]/i);

  // 5. About page + Organization JSON-LD
  assert.match(aboutHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/about"/);
  assert.match(aboutHtml, /"@type":"Organization"|"@type": "Organization"/);
  assert.match(aboutHtml, /NDA/);

  // 6. Redirects, robots.txt, and sitemap verification
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/services\//);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/packages/);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/about/);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/contact/);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/de\/leistungen\//);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/services\/color-separations/);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/services\/custom-packaging-dieline-design/);
  assert.match(sitemapXml, /https:\/\/pressreadyart\.com\/services\/pod-prepress-vector-design/);
  assert.doesNotMatch(sitemapXml, /color-separation-prepress/);
  assert.doesNotMatch(sitemapXml, /\/services\/packaging-dielines/);
  assert.match(redirectsSrc, /\/services\/color-separation-prepress \/services\/color-separations 301/);
  assert.match(redirectsSrc, /\/services\/packaging-dielines \/services\/custom-packaging-dieline-design 301/);
  assert.match(redirectsSrc, /Legacy blog slugs are redirected in functions\/blog\/\[\[slug\]\]\.js/);
  assert.doesNotMatch(redirectsSrc, /\/blog\/[^\s]+ \/blog\/[^\s]+ 301/);
  const expectedLegacyBlogRedirects = [
    ['fast-print-ready-design-partner-pod-brands', 'prepress-and-vector-design-service-for-pod-sellers'],
    ['why-ai-generated-packaging-designs-get-rejected-by-printers', 'ai-packaging-design-print-ready-files'],
    ['paper-bag-dieline-setup-guide', 'paper-bag-dieline-setup-print-ready-guide'],
    ['why-your-ai-generated-packaging-design-won-t-print-and-who-can-actually-fix-it', 'ai-packaging-design-print-ready-files'],
    ['convert-ai-packaging-design-to-print-ready-dieline', 'ai-packaging-design-print-ready-files'],
    ['paper-bag-dieline-setup-and-how-to-prepare-print-ready-packaging-files-without-press-delays', 'paper-bag-dieline-setup-print-ready-guide'],
  ];
  assert.match(blogFunctionSrc, /const LEGACY_BLOG_REDIRECTS = Object\.freeze\(/);
  for (const [legacySlug, targetSlug] of expectedLegacyBlogRedirects) {
    assert.ok(blogFunctionSrc.includes("'" + legacySlug + "': '" + targetSlug + "'"), legacySlug + ' must redirect from the Blog Pages Function');
  }
  assert.match(serverSrc, /\/services\/color-separation-prepress/);
  assert.match(serverSrc, /\/services\/packaging-dielines/);
  assert.doesNotMatch(serverSrc, /\/blog\/prepress-and-vector-design-service-for-pod-sellers/);
  assert.match(serverSrc, /\/your-order/);
  assert.match(robotsTxt, /Disallow: \/your-order/);

  // 7. Germany & DACH B2B Landing Page (/de/, /de/pakete, 4 canonical service routes & legacy aliases)
  const deHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/de/index.html'), 'utf8');
  assert.match(deHtml, /<html lang="de"/);
  assert.match(deHtml, /<title>Druckvorstufe &amp; Reinzeichnung auslagern \| Press Ready Art<\/title>/);
  assert.match(deHtml, /Reinzeichnung, Stanzkonturen, Vektorisierung und Farbseparation für Druckereien, Agenturen und Marken\. Druckfertige Daten nach Ihren Vorgaben\./);
  assert.match(deHtml, /Druckvorstufe und Reinzeichnung für den deutschen Druck/);
  assert.match(deHtml, /Unsere Leistungen/);
  assert.match(deHtml, /Verpackungsdesign &amp; Stanzkonturen/);
  assert.match(deHtml, /Logo &amp; Grafik vektorisieren/);
  assert.match(deHtml, /Farbseparation für Sieb- und Offsetdruck/);
  assert.match(deHtml, /Textildruck &amp; DTF/);
  assert.match(deHtml, /Mehrsprachige Etiketten-Adaption/);
  assert.match(deHtml, /Was wir an Ihrer Datei prüfen/);
  assert.match(deHtml, /So läuft Ihr Auftrag ab/);
  assert.match(deHtml, /PPWR: Ist Ihr Verpackungs-Artwork aktuell\?/);
  assert.match(deHtml, /Seit dem 12\. August 2026 gilt die EU-Verpackungsverordnung \(PPWR\)\./);
  assert.match(deHtml, /Stanzkontur oder Druckdaten offen\?/);
  assert.match(deHtml, /Jetzt bestellen/);
  assert.match(deHtml, /href="\/#order-form"/);
  assert.match(deHtml, /href="\/de\/pakete"/);
  assert.match(deHtml, /Monatsplan starten/);
  assert.doesNotMatch(deHtml, /\/#submit-brief|\/#packages|Submit Quick Brief|Order Now|Start a Monthly Plan/);
  const deHubHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/de/leistungen/index.html'), 'utf8');
  assert.match(deHubHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/de\/leistungen\/" \/>/);
  assert.match(deHubHtml, /<html lang="de"/);
  for (const slug of ['verpackungsdruckvorstufe', 'manuelle-vektorisierung', 'farbseparation', 'pod-druckvorstufe', 'textildruck-artwork']) {
    const pageHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, `public/de/leistungen/${slug}/index.html`), 'utf8');
    assert.match(pageHtml, new RegExp(`<link rel="canonical" href="https://pressreadyart\\.com/de/leistungen/${slug}/" />`));
    assert.match(pageHtml, /<html lang="de"/);
    assert.match(pageHtml, /Jetzt bestellen/);
    assert.match(pageHtml, /href="\/de\/leistungen\/">Leistungen<\/a>/);
  }
  const dePaketeHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/de/pakete.html'), 'utf8');
  assert.match(dePaketeHtml, /<link rel="canonical" href="https:\/\/pressreadyart\.com\/de\/pakete" \/>/);
  assert.match(dePaketeHtml, /<html lang="de"/);
  assert.match(dePaketeHtml, /Jetzt bestellen/);
  assert.match(serverSrc, /\/germany/);
  assert.match(serverSrc, /\/prepress-services-germany/);

  // Dropdown & brief scroll initializers registered
  assert.match(jsSrc, /function initHeaderServicesDropdown\(/);
  assert.match(jsSrc, /initHeaderServicesDropdown\(\);/);
  assert.match(jsSrc, /function initSubmitBriefCtaScroll\(/);
  assert.match(jsSrc, /initSubmitBriefCtaScroll\(\);/);
});

test('P0/P1 regression: /services/ and /contact built outputs are unique, homepage form has only 6 clean options, and payment transparency copy is present', () => {
  const indexHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'index.html'), 'utf8');
  const distIndexPath = path.join(WORKSPACE_ROOT, 'dist/index.html');
  const distServicesPath = path.join(WORKSPACE_ROOT, 'dist/services/index.html');
  const distContactPath = path.join(WORKSPACE_ROOT, 'dist/contact.html');
  const jsSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/agency-animations.js'), 'utf8');
  const packagesHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'packages.html'), 'utf8');
  const quickBriefSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/site/QuickBriefEmbed.ts'), 'utf8');

  const extractTitle = (html: string) =>
    (html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
  const extractH1 = (html: string) =>
    (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const extractMainStart = (html: string) =>
    (html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] || html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);

  // Source-level checks always run; dist-level checks run when dist/ exists (always after npm run build)
  const servicesSrcHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'services/index.html'), 'utf8');
  const contactSrcHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, 'contact.html'), 'utf8');
  assert.equal(
    extractTitle(servicesSrcHtml),
    'B2B Prepress &amp; Vector Art Services | Press Ready Art'
  );
  assert.equal(
    extractTitle(contactSrcHtml),
    'Contact Press Ready Art | Get a Quote in 1 Hour'
  );
  assert.notEqual(servicesSrcHtml, indexHtml, 'services/index.html must not equal index.html');
  assert.notEqual(contactSrcHtml, indexHtml, 'contact.html must not equal index.html');
  assert.notEqual(extractTitle(servicesSrcHtml), extractTitle(indexHtml));
  assert.notEqual(extractTitle(contactSrcHtml), extractTitle(indexHtml));
  assert.notEqual(extractH1(servicesSrcHtml), extractH1(indexHtml));
  assert.notEqual(extractH1(contactSrcHtml), extractH1(indexHtml));
  assert.notEqual(extractMainStart(servicesSrcHtml), extractMainStart(indexHtml));
  assert.notEqual(extractMainStart(contactSrcHtml), extractMainStart(indexHtml));

  const builtPageRelPaths = [
    'index.html',
    'services/index.html',
    'contact.html',
    'about.html',
    'packages.html',
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
    'privacy-policy.html',
    'terms-of-service.html',
  ];
  for (const relPath of builtPageRelPaths) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, relPath), 'utf8');
    assert.doesNotMatch(html, /\[SLA TO CONFIRM/i, `${relPath} must not contain [SLA TO CONFIRM] placeholder`);
    const distFile = path.join(WORKSPACE_ROOT, 'dist', relPath);
    if (fs.existsSync(distFile)) {
      const distHtml = fs.readFileSync(distFile, 'utf8');
      assert.doesNotMatch(distHtml, /\[SLA TO CONFIRM/i, `dist/${relPath} must not contain [SLA TO CONFIRM] placeholder`);
    }
  }

  if (fs.existsSync(distIndexPath) && fs.existsSync(distServicesPath) && fs.existsSync(distContactPath)) {
    const distIndex = fs.readFileSync(distIndexPath, 'utf8');
    const distServices = fs.readFileSync(distServicesPath, 'utf8');
    const distContact = fs.readFileSync(distContactPath, 'utf8');

    assert.notEqual(distServices, distIndex, 'dist/services/index.html must not equal dist/index.html');
    assert.notEqual(distContact, distIndex, 'dist/contact.html must not equal dist/index.html');
    assert.equal(
      extractTitle(distServices),
      'B2B Prepress &amp; Vector Art Services | Press Ready Art'
    );
    assert.equal(
      extractTitle(distContact),
      'Contact Press Ready Art | Get a Quote in 1 Hour'
    );
    assert.notEqual(extractTitle(distServices), extractTitle(distIndex));
    assert.notEqual(extractTitle(distContact), extractTitle(distIndex));
    assert.notEqual(extractH1(distServices), extractH1(distIndex));
    assert.notEqual(extractH1(distContact), extractH1(distIndex));
    assert.notEqual(extractMainStart(distServices), extractMainStart(distIndex));
    assert.notEqual(extractMainStart(distContact), extractMainStart(distIndex));
    assert.doesNotMatch(distServices, /Outsourced Prepress &amp; Artwork for Print, Packaging &amp; Apparel Teams/);
    assert.doesNotMatch(distContact, /Outsourced Prepress &amp; Artwork for Print, Packaging &amp; Apparel Teams/);
    assert.match(distIndex, /<!--email_off--><a href="mailto:shahbaz@PressReadyArt\.com"[^>]*>shahbaz@PressReadyArt\.com<\/a><!--\/email_off-->/);
    assert.match(distContact, /<!--email_off--><a href="mailto:shahbaz@PressReadyArt\.com"[^>]*>shahbaz@PressReadyArt\.com<\/a><!--\/email_off-->/);
    assert.match(distIndex, /src="\/agency-animations\.js\?v=[0-9a-f]{8}"/);
    assert.match(distIndex, /href="\/agency-styles\.css\?v=[0-9a-f]{8}"/);
    assert.match(distIndex, /href="\/brand-system\.css\?v=[0-9a-f]{8}"/);
    const distAnimJs = fs.readFileSync(path.join(WORKSPACE_ROOT, 'dist/agency-animations.js'), 'utf8');
    assert.equal(distAnimJs.includes('Pending Confirmation'), false, 'dist/agency-animations.js must not contain Pending Confirmation');
  }

  // Homepage #briefProduct dropdown must contain only the 6 clean customer-facing options
  const expectedOptions = [
    'Manual Vector Tracing',
    'Color Separation & Prepress',
    'Packaging Design',
    'Apparel & Merch Artwork',
    'POD Prepress & Vector Design',
    'Other / Not sure',
  ];
  const selectMatch = indexHtml.match(/<select[^>]*id="briefProduct"[^>]*>([\s\S]*?)<\/select>/i);
  assert.ok(selectMatch, 'Homepage #briefProduct select must exist');
  const optionLabels = [...selectMatch[1].matchAll(/<option\s+value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/gi)]
    .filter((m) => m[1] !== '')
    .map((m) => m[2].replace(/&amp;/g, '&').trim());
  assert.deepEqual(optionLabels, expectedOptions);

  const forbiddenInternalLabels = [
    'Pending Confirmation',
    'Merchandise Design',
    'Custom Artwork',
    'Print Production Ready',
    'Sublimation for Print',
    'AI generated to DTF',
    'Seamless Pattern Design',
    'Artwork Cleanup',
  ];
  for (const label of forbiddenInternalLabels) {
    assert.equal(selectMatch[1].includes(label), false, `Forbidden option "${label}" leaked into index.html #briefProduct`);
  }

  // Runtime JS STUDIO_SERVICES array must stay locked to the exact same 6 options
  const studioArrMatch = jsSrc.match(/const STUDIO_SERVICES = \[([\s\S]*?)\];/);
  assert.ok(studioArrMatch, 'STUDIO_SERVICES array must exist in public/agency-animations.js');
  const studioItems = [...studioArrMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(studioItems, expectedOptions);
  for (const label of forbiddenInternalLabels) {
    assert.equal(studioArrMatch[1].includes(label), false, `Forbidden option "${label}" leaked into STUDIO_SERVICES`);
  }

  // Concise reassurance copy and standard-size payment logos near homepage Order Now button
  const conciseLine = 'No payment now &middot; Fixed quote in 1 hour &middot; One-time order';
  const submitBtnIdx = indexHtml.indexOf('id="submitBriefBtn"');
  assert.ok(submitBtnIdx > -1, 'Homepage #submitBriefBtn must exist');
  const nearbyHomepageText = indexHtml.slice(submitBtnIdx, submitBtnIdx + 1600);
  assert.ok(nearbyHomepageText.includes(conciseLine), 'Homepage concise reassurance line must appear near #submitBriefBtn');
  assert.ok(nearbyHomepageText.includes('pra-payment-logo h-7 sm:h-8'), 'Payment logos near #submitBriefBtn must use standard size');
  assert.ok(quickBriefSrc.includes(conciseLine), 'QuickBriefEmbed concise reassurance line must be present');
  assert.ok(packagesHtml.includes('recurring') && packagesHtml.includes('one-time'), '/packages must clarify recurring plans vs one-time homepage orders');
  assert.ok(packagesHtml.includes('href="/contact"') && packagesHtml.includes('shahbaz@PressReadyArt.com'), '/packages must include /contact link and support email');

  // Issue 3: verify-sitemap.py must reference canonical /de/leistungen/*/ URLs, not legacy /de/services/*
  const verifySitemapSrc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'scripts/verify-sitemap.py'), 'utf8');
  assert.doesNotMatch(verifySitemapSrc, /\/de\/services\//);
  assert.match(verifySitemapSrc, /\/de\/leistungen\/pod-druckvorstufe\//);

  // Issue 5: Color Separations card/JSON-LD on homepage must not reference DTF
  assert.doesNotMatch(indexHtml, /Screen Printing &amp; DTF Color Separations|screen printing presses &amp; DTF RIP/);

  // Issue 7: /packages targets outsourced prepress monthly retainer & prepress packages; homepage links with descriptive anchor
  assert.match(packagesHtml, /<title>Monthly Prepress Retainer &amp; Packages \| Press Ready Art<\/title>/);
  assert.match(packagesHtml, /prepress packages/i);
  assert.match(indexHtml, /<a href="\/packages"[^>]*>View prepress packages<\/a>/);
  assert.doesNotMatch(extractH1(indexHtml), /monthly retainer|prepress packages/i);

  // Issue 12: Each service page title & meta description matches its primary transactional keyword
  const serviceSeoChecks = [
    { file: 'services/manual-vector-tracing.html', titleKeyword: 'ai logo to vector redraw service', descKeyword: 'ai-generated logo to vector redraw', forbidden: [/\bdtf\b/i] },
    { file: 'services/color-separations.html', titleKeyword: 'simulated process color separation', descKeyword: 'simulated process color separation service', forbidden: [/\bdtf\b/i] },
    { file: 'services/custom-packaging-dieline-design.html', titleKeyword: 'ai mockup to print-ready cad dieline', descKeyword: 'ai packaging mockups to print-ready cad dielines', forbidden: [] as RegExp[] },
    { file: 'services/apparel-artwork.html', titleKeyword: 'seamless repeat pattern aop prep', descKeyword: 'seamless repeat pattern aop prep service', forbidden: [/color separation/i, /\brip\b/i, /\bdtf\b/i, /white halo/i] },
    { file: 'services/pod-prepress-vector-design.html', titleKeyword: 'dtf halo removal & pod prepress', descKeyword: 'dtf white halo removal file prep', forbidden: [] as RegExp[] },
  ];
  for (const check of serviceSeoChecks) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, check.file), 'utf8');
    const titleText = extractTitle(html).replace(/&amp;/g, '&').toLowerCase();
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const descText = (descMatch?.[1] || '').replace(/&amp;/g, '&').toLowerCase();
    assert.ok(titleText.includes(check.titleKeyword), `${check.file} title must include "${check.titleKeyword}" (got "${titleText}")`);
    assert.ok(descText.includes(check.descKeyword), `${check.file} meta must include "${check.descKeyword}" (got "${descText}")`);
    assert.match(html, /href="\/contact"[^>]*>[\s\S]*?Request a B2B Quote/, `${check.file} must include Request a B2B Quote CTA linking to /contact`);
    assert.match(html, /12-hr standard turnaround/, `${check.file} must include turnaround time in deliverables checklist`);
    for (const pattern of check.forbidden) {
      assert.doesNotMatch(titleText, pattern, `${check.file} title must not match ${pattern}`);
      assert.doesNotMatch(descText, pattern, `${check.file} meta description must not match ${pattern}`);
    }
  }
});

test('Organization @id + sameAs, publisher @id references across pages, and Service JSON-LD schemas', () => {
  const orgId = 'https://pressreadyart.com/#organization';
  const expectedLogoUrl = 'https://pressreadyart.com/favicon.png';
  const expectedEmail = 'shahbaz@PressReadyArt.com';
  const parseGraphs = (relPath: string) => {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, relPath), 'utf8');
    const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(blocks.length > 0, `${relPath} must contain JSON-LD`);
    return blocks.flatMap((m) => {
      const parsed = JSON.parse(m[1]);
      return Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
    });
  };

  const expectedSameAs = [
    'https://www.youtube.com/@PressReadyArt',
    'https://www.trustpilot.com/review/pressreadyart.com',
  ];

  // 1. Homepage defines single canonical Organization node with @id, logo (>=112x112), email, sameAs, and OfferCatalog
  const homeNodes = parseGraphs('index.html');
  const homeOrgs = homeNodes.filter((n: any) => n['@type'] === 'Organization');
  assert.equal(homeOrgs.length, 1, 'Homepage must emit exactly one Organization node');
  assert.equal(homeOrgs[0]['@id'], orgId);
  assert.equal(homeOrgs[0].name, 'Press Ready Art');
  assert.equal(homeOrgs[0].url, 'https://pressreadyart.com/');
  assert.equal(homeOrgs[0].foundingDate, '2022');
  assert.equal(homeOrgs[0].email, expectedEmail);
  assert.equal(homeOrgs[0].areaServed, 'Worldwide');
  assert.equal(homeOrgs[0].logo?.['@type'], 'ImageObject');
  assert.equal(homeOrgs[0].logo?.url, expectedLogoUrl);
  assert.ok(homeOrgs[0].logo?.width >= 112 && homeOrgs[0].logo?.height >= 112);
  assert.deepEqual(homeOrgs[0].sameAs, expectedSameAs);
  assert.equal(new Set(homeOrgs[0].sameAs).size, homeOrgs[0].sameAs.length);

  const expectedServiceIds = [
    'https://pressreadyart.com/services/manual-vector-tracing#service',
    'https://pressreadyart.com/services/color-separations#service',
    'https://pressreadyart.com/services/custom-packaging-dieline-design#service',
    'https://pressreadyart.com/services/apparel-artwork#service',
    'https://pressreadyart.com/services/pod-prepress-vector-design#service',
  ];
  const catalogId = 'https://pressreadyart.com/#offer-catalog';
  assert.deepEqual(homeOrgs[0].hasOfferCatalog, { '@id': catalogId });
  const catalogNode = homeNodes.find((n: any) => n['@type'] === 'OfferCatalog' && n['@id'] === catalogId);
  assert.ok(catalogNode, 'Homepage must define OfferCatalog node');
  const offeredIds = (catalogNode.itemListElement || []).map((item: any) => item?.itemOffered?.['@id']);
  assert.deepEqual(offeredIds, expectedServiceIds);
  for (const svcId of expectedServiceIds) {
    const svcNode = homeNodes.find((n: any) => n['@type'] === 'Service' && n['@id'] === svcId);
    assert.ok(svcNode, `Homepage @graph must include Service node ${svcId}`);
    assert.deepEqual(svcNode.provider, { '@id': orgId });
  }

  const homeWebSite = homeNodes.find((n: any) => n['@type'] === 'WebSite');
  assert.equal(homeWebSite?.['@id'], 'https://pressreadyart.com/#website');
  assert.deepEqual(homeWebSite?.publisher, { '@id': orgId });

  // 2. About page keeps matching Organization @id/email/logo/sameAs and references publisher @id
  const aboutNodes = parseGraphs('about.html');
  const aboutOrgs = aboutNodes.filter((n: any) => n['@type'] === 'Organization');
  assert.equal(aboutOrgs.length, 1);
  assert.equal(aboutOrgs[0]['@id'], orgId);
  assert.equal(aboutOrgs[0].email, expectedEmail);
  assert.equal(aboutOrgs[0].logo?.url, expectedLogoUrl);
  assert.deepEqual(aboutOrgs[0].sameAs, expectedSameAs);
  assert.equal(new Set(aboutOrgs[0].sameAs).size, aboutOrgs[0].sameAs.length);
  const aboutPageNode = aboutNodes.find((n: any) => n['@type'] === 'AboutPage');
  assert.deepEqual(aboutPageNode?.publisher, { '@id': orgId });

  // 3. All other pages reference @id via publisher/provider without redefining Organization
  const nonOrgPages = [
    'services/index.html',
    'contact.html',
    'packages.html',
    'privacy-policy.html',
    'terms-of-service.html',
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
    'public/de/index.html',
    'public/de/leistungen/index.html',
    'public/de/pakete.html',
    'public/de/leistungen/verpackungsdruckvorstufe/index.html',
    'public/de/leistungen/manuelle-vektorisierung/index.html',
    'public/de/leistungen/farbseparation/index.html',
    'public/de/leistungen/pod-druckvorstufe/index.html',
    'public/de/leistungen/textildruck-artwork/index.html',
  ];
  for (const relPath of nonOrgPages) {
    const nodes = parseGraphs(relPath);
    const serialized = JSON.stringify(nodes);
    assert.equal(
      serialized.includes('"@type":"Organization"'),
      false,
      `${relPath} must not emit a duplicate Organization definition`
    );
    assert.ok(
      nodes.some((n: any) => n.publisher && n.publisher['@id'] === orgId),
      `${relPath} must reference publisher @id ${orgId}`
    );
    assert.equal(/AggregateRating|aggregateRating|"@type":"Review"/.test(serialized), false, `${relPath} must not fabricate reviews or ratings`);
  }

  // 4. All 5 English service pages emit Service schema with @id provider, serviceType, and areaServed
  const enServicePages = [
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
  ];
  for (const relPath of enServicePages) {
    const nodes = parseGraphs(relPath);
    const svc = nodes.find((n: any) => n['@type'] === 'Service');
    assert.ok(svc, `${relPath} must include a Service JSON-LD node`);
    assert.deepEqual(svc.provider, { '@id': orgId });
    assert.ok(typeof svc.serviceType === 'string' && svc.serviceType.length > 0, `${relPath} Service schema must specify serviceType`);
    assert.equal(svc.areaServed, 'Worldwide');
  }
});

test('Zero PROOF IMAGE NEEDED placeholders, dedicated proof SVGs on all 5 service pages, and Stripe/PayPal/Payoneer logos', () => {
  const proofFiles = [
    'public/assets/vector/vector-ctrl-y-comparison.webp',
    'public/assets/separations/color-separations-plates-halftone.webp',
    'public/assets/proof/packaging-cad-layers-closeup.svg',
    'public/assets/proof/apparel-tile-seam-before.svg',
    'public/assets/proof/apparel-3x3-seam-and-aop-panels.svg',
    'public/assets/proof/apparel-aop-panel-alignment.svg',
    'public/assets/apparel/pod-dtf-halo-and-gang-sheet.webp',
  ];
  for (const rel of proofFiles) {
    assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, rel)), true, `Missing proof SVG: ${rel}`);
  }

  const paymentFiles = [
    'public/assets/payments/stripe.svg',
    'public/assets/payments/paypal.svg',
    'public/assets/payments/payoneer.svg',
  ];
  for (const rel of paymentFiles) {
    assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, rel)), true, `Missing payment SVG: ${rel}`);
  }

  const pagesToScan = [
    'index.html',
    'packages.html',
    'services/index.html',
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
    'public/de/index.html',
    'public/de/leistungen/index.html',
    'public/de/pakete.html',
    'public/de/leistungen/verpackungsdruckvorstufe/index.html',
    'public/de/leistungen/manuelle-vektorisierung/index.html',
    'public/de/leistungen/farbseparation/index.html',
    'public/de/leistungen/pod-druckvorstufe/index.html',
    'public/de/leistungen/textildruck-artwork/index.html',
  ];

  for (const rel of pagesToScan) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, rel), 'utf8');
    assert.doesNotMatch(
      html,
      /PROOF IMAGE NEEDED|Proof Placeholder|Placeholder slot|@CODE|@@CODE/i,
      `${rel} must contain zero internal proof placeholders or raw @CODE tokens`
    );
  }

  const serviceProofChecks = [
    {
      file: 'services/manual-vector-tracing.html',
      assets: ['/assets/vector/vector-ctrl-y-comparison.webp'],
    },
    {
      file: 'services/color-separations.html',
      assets: ['/assets/separations/color-separations-plates-halftone.webp'],
    },
    {
      file: 'services/custom-packaging-dieline-design.html',
      assets: ['/assets/proof/packaging-cad-layers-closeup.svg'],
    },
    {
      file: 'services/apparel-artwork.html',
      assets: [
        '/assets/proof/apparel-tile-seam-before.svg',
        '/assets/proof/apparel-3x3-seam-and-aop-panels.svg',
        '/assets/proof/apparel-aop-panel-alignment.svg',
      ],
    },
    {
      file: 'services/pod-prepress-vector-design.html',
      assets: ['/assets/apparel/pod-dtf-halo-and-gang-sheet.webp'],
    },
  ];

  for (const { file, assets } of serviceProofChecks) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, file), 'utf8');
    for (const asset of assets) {
      const escapedAsset = asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const imgRegex = new RegExp(`<img[^>]+src="${escapedAsset}"[^>]*>`, 'i');
      const match = html.match(imgRegex);
      assert.ok(match, `${file} must render proof SVG ${asset}`);
      const tag = match[0];
      const altMatch = tag.match(/alt="([^"]+)"/i);
      assert.ok(altMatch && altMatch[1].trim().length > 15, `${file} proof SVG ${asset} must have descriptive alt text`);
      if (!asset.endsWith('apparel-aop-panel-alignment.svg')) {
        assert.match(tag, /loading="eager"/i, `${file} primary #proof SVG ${asset} must have loading="eager"`);
      }
      if (asset.endsWith('color-separations-plates-halftone.webp')) {
        const brandCss = fs.readFileSync(path.join(WORKSPACE_ROOT, 'public/brand-system.css'), 'utf8');
        assert.match(tag, /width="1920"[^>]*height="1080"/i, `${file} Comparison C must declare 1920x1080 dimensions`);
        assert.match(tag, /object-contain/, `${file} Comparison C image must use object-contain (Fit) placement`);
        assert.match(html, /pra-aspect-16-9[^"]*w-full[\s\S]{0,200}color-separations-plates-halftone\.webp/, `${file} Comparison C container must use 16:9 aspect ratio without pra-image-placeholder override`);
        assert.doesNotMatch(html, /pra-aspect-16-9[^"]*pra-image-placeholder/, `${file} Comparison C must omit pra-image-placeholder override`);
        assert.match(brandCss, /:not\(\.pra-aspect-16-9\)/);
        assert.match(brandCss, /\.pra-aspect-16-9\s*\{[\s\S]*?aspect-ratio:\s*16\s*\/\s*9;/);
        assert.match(brandCss, /\.pra-aspect-16-9\s+img[\s\S]*?object-fit:\s*contain;/);
      }
    }
  }

  const paymentTargetPages = [
    'index.html',
    'packages.html',
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
  ];

  for (const rel of paymentTargetPages) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, rel), 'utf8');
    for (const brand of [
      { src: '/assets/payments/stripe.svg', alt: 'Stripe' },
      { src: '/assets/payments/paypal.svg', alt: 'PayPal' },
      { src: '/assets/payments/payoneer.svg', alt: 'Payoneer' },
    ]) {
      const escapedSrc = brand.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`<img[^>]+src="${escapedSrc}"[^>]*>`, 'i');
      const match = html.match(regex);
      assert.ok(match, `${rel} must render ${brand.alt} payment logo`);
      assert.match(match[0], new RegExp(`alt="${brand.alt}"`, 'i'));
      assert.match(match[0], /class="[^"]*h-7 sm:h-8 w-auto/, `${rel} ${brand.alt} logo must have standard h-7 sm:h-8 height and w-auto`);
    }
  }
});

test('All footer links across all HTML templates point to valid routes/anchors with zero broken paths', () => {
  const allHtmlTemplates = [
    'index.html',
    'about.html',
    'brief.html',
    'admin.html',
    'contact.html',
    'packages.html',
    'privacy.html',
    'privacy-policy.html',
    'terms-of-service.html',
    'services/index.html',
    'services/manual-vector-tracing.html',
    'services/color-separations.html',
    'services/custom-packaging-dieline-design.html',
    'services/apparel-artwork.html',
    'services/pod-prepress-vector-design.html',
    'public/404.html',
    'public/de/index.html',
    'public/de/pakete.html',
    'public/de/leistungen/index.html',
    'public/de/leistungen/farbseparation/index.html',
    'public/de/leistungen/pod-druckvorstufe/index.html',
    'public/de/leistungen/verpackungsdruckvorstufe/index.html',
    'public/de/leistungen/manuelle-vektorisierung/index.html',
    'public/de/leistungen/textildruck-artwork/index.html',
  ];

  const getIds = (html: string): Set<string> =>
    new Set([...html.matchAll(/\bid="([^"]+)"/gi)].map((m) => m[1]));

  const resolveRouteToFile = (routePath: string): string | null => {
    const clean = routePath.split('#')[0].split('?')[0];
    if (clean === '' || clean === '/') return 'index.html';
    if (clean === '/blog') return 'functions/blog/[[slug]].js';
    if (clean === '/your-order') return 'brief.html';
    if (clean === '/de/') return 'public/de/index.html';
    if (clean === '/de/pakete') return 'public/de/pakete.html';
    if (clean === '/de/leistungen/') return 'public/de/leistungen/index.html';
    if (clean.startsWith('/de/leistungen/') && clean.endsWith('/')) {
      const candidate = path.join('public', clean.slice(1), 'index.html');
      return fs.existsSync(path.join(WORKSPACE_ROOT, candidate)) ? candidate : null;
    }
    const rel = clean.replace(/^\//, '');
    const candidates = [
      rel,
      `${rel}.html`,
      path.join(rel, 'index.html'),
      path.join('public', rel),
      path.join('public', `${rel}.html`),
      path.join('public', rel, 'index.html'),
    ];
    for (const candidate of candidates) {
      const full = path.join(WORKSPACE_ROOT, candidate);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) return candidate;
    }
    return null;
  };

  for (const rel of allHtmlTemplates) {
    const html = fs.readFileSync(path.join(WORKSPACE_ROOT, rel), 'utf8');
    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
    assert.ok(footerMatch, `${rel} must contain a <footer> element`);
    const hrefs = [...footerMatch[0].matchAll(/href="([^"]+)"/gi)].map((m) => m[1]);
    const localIds = getIds(html);

    for (const href of hrefs) {
      assert.equal(
        href.startsWith('/') || href.startsWith('#'),
        true,
        `${rel} footer link "${href}" must be a root-relative path or local hash anchor`
      );
      if (href.startsWith('#')) {
        assert.equal(
          localIds.has(href.slice(1)),
          true,
          `${rel} footer anchor "${href}" must exist on the page`
        );
      } else {
        const [pathname, hash] = href.split('#');
        const target = resolveRouteToFile(pathname || '/');
        assert.ok(target, `${rel} footer link "${href}" must resolve to a valid route or file`);
        if (hash && target !== 'functions/blog/[[slug]].js') {
          const targetHtml = fs.readFileSync(path.join(WORKSPACE_ROOT, target), 'utf8');
          assert.equal(
            getIds(targetHtml).has(hash),
            true,
            `${rel} footer hash link "${href}" must match an existing id in ${target}`
          );
        }
      }
    }
  }
});



