/**
 * Phase 0: Security Rules Verification Specification (Dirty Dozen Test Matrix)
 * Validates that all 12 adversarial payloads against /admins, /briefs,
 * /briefs/{briefId}/files, and /briefs/{briefId}/messages are rejected with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: {
    uid: string;
    email: string;
    email_verified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Reject unverified email on brief creation',
    collectionPath: '/briefs/brief_001',
    operation: 'create',
    auth: { uid: 'user_1', email: 'client@example.com', email_verified: false },
    payload: { clientUid: 'user_1', status: 'Brief Submitted' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Reject cross-tenant clientUid spoofing on brief creation',
    collectionPath: '/briefs/brief_002',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { clientUid: 'victim_uid', status: 'Brief Submitted' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Reject status shortcutting on brief creation',
    collectionPath: '/briefs/brief_003',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { clientUid: 'user_1', status: 'Completed' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Reject shadow field injection on brief update',
    collectionPath: '/briefs/brief_004',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { status: 'Completed', isVerifiedAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Reject self-assigned admin creation in /admins',
    collectionPath: '/admins/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker_uid', label: 'Studio Admin' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Reject client jumping from Payment Pending to Delivered',
    collectionPath: '/briefs/brief_006',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { status: 'Delivered' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Reject client mutation of terminal Completed state',
    collectionPath: '/briefs/brief_007',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { status: 'Order in Progress' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Reject oversized description payload (>3000 chars)',
    collectionPath: '/briefs/brief_008',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { description: 'A'.repeat(3500) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Reject invalid document ID characters',
    collectionPath: '/briefs/invalid$id!with*chars',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { clientUid: 'user_1' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Reject message creation on another client brief',
    collectionPath: '/briefs/victim_brief/messages/msg_001',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { briefId: 'victim_brief', clientUid: 'victim_uid', senderUid: 'attacker_uid', text: 'Intrusion' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Reject client forging admin deliverable upload',
    collectionPath: '/briefs/brief_001/files/file_001',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { briefId: 'brief_001', clientUid: 'user_1', uploadedByRole: 'admin', category: 'deliverable' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Reject forged client timestamp on message creation',
    collectionPath: '/briefs/brief_001/messages/msg_002',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { briefId: 'brief_001', clientUid: 'user_1', senderUid: 'user_1', createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Reject client creating notification for another user',
    collectionPath: '/notifications/notif_001',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { briefId: 'brief_001', clientUid: 'victim_uid', actorUid: 'attacker_uid', recipientRole: 'client', recipientUid: 'victim_uid' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Reject non-owner client reading another user brief document',
    collectionPath: '/briefs/victim_brief',
    operation: 'get',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Reject non-admin client creating email job in /mail',
    collectionPath: '/mail/mail_001',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { briefId: 'brief_001', to: 'user1@example.com' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'Reject client modifying paid, quotedPrice, or finalFileUrl on own brief',
    collectionPath: '/briefs/brief_001',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { paid: true, paymentStatus: 'paid', quotedPrice: 1, finalFileUrl: 'https://example.com/file.zip' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 17,
    name: 'Reject listing /orderTracking collection without exact trackingToken',
    collectionPath: '/orderTracking',
    operation: 'list',
    auth: null,
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 18,
    name: 'Allow public single-doc get on /orderTracking with exact 24+ char trackingToken',
    collectionPath: '/orderTracking/trk_8f9a2b4c6d8e1f3a5b7c9d0e',
    operation: 'get',
    auth: null,
    expectedOutcome: 'ALLOWED',
  },
  {
    id: 19,
    name: 'Deny client reading/listing deliverable files before delivery acceptance',
    collectionPath: '/briefs/brief_001/files/deliv_001',
    operation: 'get',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 20,
    name: 'Allow client reading deliverable files after delivery acceptance',
    collectionPath: '/briefs/brief_completed/files/deliv_001',
    operation: 'get',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    expectedOutcome: 'ALLOWED',
  },
  {
    id: 21,
    name: 'Allow client reading watermarked proof_preview files on own brief',
    collectionPath: '/briefs/brief_001/files/proof_001',
    operation: 'get',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    expectedOutcome: 'ALLOWED',
  },
  {
    id: 22,
    name: 'Allow admin update with optional custom HTTPS paymentLink during Payment Pending',
    collectionPath: '/briefs/brief_001',
    operation: 'update',
    auth: { uid: 'admin_uid', email: 'txrespect6@gmail.com', email_verified: true },
    payload: { status: 'Payment Pending', paymentLink: 'https://checkout.stripe.com/c/pay/cs_123' },
    expectedOutcome: 'ALLOWED',
  },
  {
    id: 23,
    name: 'Deny client modifying paymentVerified flag on own brief',
    collectionPath: '/briefs/brief_001',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { paymentVerified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 24,
    name: 'Deny duplicate client revision update when brief is already in Revision stage',
    collectionPath: '/briefs/brief_in_revision',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { status: 'Revision', proofApproved: false, revisionNote: 'Duplicate revision request' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];

