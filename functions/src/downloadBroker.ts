export interface DownloadAuth {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  claims?: Record<string, unknown>;
}

export interface AuthorizedDeliverable {
  storagePath: string;
  fileName: string;
  contentType: string;
}

export class DownloadAuthorizationError extends Error {
  constructor(public readonly code: 'unauthenticated' | 'permission-denied' | 'not-found' | 'failed-precondition', message: string) {
    super(message);
    this.name = 'DownloadAuthorizationError';
  }
}

interface BrokerDocumentSnapshot {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface BrokerFirestore {
  doc(path: string): { get(): Promise<BrokerDocumentSnapshot> };
}

function isTimestamp(value: unknown): boolean {
  return Boolean(value && typeof (value as { toDate?: unknown }).toDate === 'function');
}

function paymentIsVerified(brief: Record<string, unknown>): boolean {
  return brief.paymentVerified === true || brief.paid === true ||
    brief.paymentStatus === 'paid' || brief.paymentStatus === 'Paid';
}

function deliveryIsAccepted(brief: Record<string, unknown>): boolean {
  return brief.acceptanceStatus === 'accepted' || brief.proofApproved === true ||
    isTimestamp(brief.acceptedAt) || brief.status === 'Order Completed' || brief.status === 'Completed';
}

function isSafeStoragePath(path: unknown, clientUid: string, briefId: string): path is string {
  if (typeof path !== 'string') return false;
  const prefix = `briefs/${clientUid}/${briefId}/deliverables/`;
  if (!path.startsWith(prefix)) return false;
  const name = path.slice(prefix.length);
  return name.length > 0 && name.length <= 200 && !name.includes('/') &&
    !name.includes('..') && !name.includes('\\') && !name.startsWith('proof_');
}

async function hasAdminIdentity(db: BrokerFirestore, auth: DownloadAuth): Promise<boolean> {
  const email = auth.email?.trim().toLowerCase() || '';
  if (email === 'txrespect6@gmail.com' || auth.claims?.admin === true) return true;
  if (await db.doc(`admins/${auth.uid}`).get().then((snap) => snap.exists)) return true;
  if (!email) return false;
  return db.doc(`adminInvites/${email}`).get().then((snap) => snap.exists);
}

/** Checks current server-side ownership, payment, acceptance and file metadata on every request. */
export async function authorizeFinalFileDownload(
  db: BrokerFirestore,
  auth: DownloadAuth | null | undefined,
  briefId: string,
  fileId: string
): Promise<AuthorizedDeliverable> {
  if (!auth?.uid || auth.emailVerified !== true || !auth.email?.includes('@')) {
    throw new DownloadAuthorizationError('unauthenticated', 'A verified sign-in is required.');
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(briefId) || !/^[A-Za-z0-9_-]{1,128}$/.test(fileId)) {
    throw new DownloadAuthorizationError('not-found', 'The requested delivery file was not found.');
  }

  const briefSnapshot = await db.doc(`briefs/${briefId}`).get();
  if (!briefSnapshot.exists) {
    throw new DownloadAuthorizationError('not-found', 'The requested delivery file was not found.');
  }
  const brief = briefSnapshot.data() as Record<string, unknown>;
  const isAdmin = await hasAdminIdentity(db, auth);
  if (!isAdmin) {
    const sameEmail = String(brief.clientEmail || '').trim().toLowerCase() === auth.email.trim().toLowerCase();
    if (brief.clientUid !== auth.uid || !sameEmail) {
      throw new DownloadAuthorizationError('permission-denied', 'You do not own this order.');
    }
    if (!paymentIsVerified(brief)) {
      throw new DownloadAuthorizationError('permission-denied', 'Payment has not been verified.');
    }
    if (!deliveryIsAccepted(brief)) {
      throw new DownloadAuthorizationError('permission-denied', 'Delivery has not been accepted.');
    }
  }

  const fileSnapshot = await db.doc(`briefs/${briefId}/files/${fileId}`).get();
  if (!fileSnapshot.exists) {
    throw new DownloadAuthorizationError('not-found', 'The requested delivery file was not found.');
  }
  const file = fileSnapshot.data() as Record<string, unknown>;
  if (file.category !== 'deliverable' || file.clientUid !== brief.clientUid ||
      !isSafeStoragePath(file.storagePath, String(brief.clientUid), briefId)) {
    throw new DownloadAuthorizationError('not-found', 'The requested delivery file was not found.');
  }

  // Legacy download tokens are long-lived bearer URLs and bypass Storage Rules.
  // Require their revocation and metadata cleanup before issuing a new URL.
  if (typeof file.downloadUrl === 'string' && file.downloadUrl.trim()) {
    throw new DownloadAuthorizationError('failed-precondition', 'This file needs legacy token revocation before download.');
  }

  return {
    storagePath: file.storagePath,
    fileName: typeof file.name === 'string' ? file.name.slice(0, 200) : 'delivery-file',
    contentType: typeof file.contentType === 'string' ? file.contentType.slice(0, 120) : 'application/octet-stream',
  };
}

