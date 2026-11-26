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
];
