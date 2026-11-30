export const SHARED_FIREBASE_PROJECT_ID = 'round-benefit-5zp2g';
export const SHARED_FIRESTORE_DATABASE_ID = 'ai-studio-7913c6fb-2aa9-4386-acf7-210eb4b17b26';
export const CANONICAL_BRIEFS_COLLECTION = 'briefs';

export const MIN_REVISION_NOTE_LENGTH = 5;
export const MAX_REVISION_NOTE_LENGTH = 1000;

export interface ClientIdentity {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}

export interface ClientBriefOwnershipFields {
  clientUid?: unknown;
  userId?: unknown;
  clientEmail?: unknown;
  clientEmailLower?: unknown;
}

export interface ClientBriefWorkflowFields {
  status?: unknown;
  paid?: unknown;
  paymentVerified?: unknown;
  paymentConfirmed?: unknown;
  isPaid?: unknown;
  paymentStatus?: unknown;
  paymentVerifiedAt?: unknown;
  paymentVerifiedBy?: unknown;
  paymentLink?: unknown;
  quotedPrice?: unknown;
  quoteAmount?: unknown;
  price?: unknown;
  amount?: unknown;
  currency?: unknown;
  deliveryTime?: unknown;
  numberOfRevisions?: unknown;
  proofApproved?: unknown;
  acceptanceStatus?: unknown;
  approvalStatus?: unknown;
  proofUrl?: unknown;
  proofImageUrl?: unknown;
  finalFilesUrl?: unknown;
  finalFileUrl?: unknown;
  revisionNote?: unknown;
  revisionFeedback?: unknown;
}

export function isVerifiedClientIdentity<T extends ClientIdentity>(
  user: T | null | undefined
): user is T & { uid: string; email: string; emailVerified: true } {
  if (!user) return false;
  const uid = typeof user.uid === 'string' ? user.uid.trim() : '';
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  return Boolean(uid && email && email.includes('@') && user.emailVerified === true);
}

export interface TokenCapableClientIdentity extends ClientIdentity {
  reload?: () => Promise<void>;
  getIdToken?: (forceRefresh?: boolean) => Promise<string>;
  getIdTokenResult?: (forceRefresh?: boolean) => Promise<{
    claims?: Record<string, unknown>;
  } | null>;
}

export interface VerifiedClientTokenCheckResult {
  verified: boolean;
  refreshed: boolean;
  reason?:
    | 'unauthenticated'
    | 'unverified_identity'
    | 'unverified_token_claim'
    | 'token_check_failed';
}

export async function ensureVerifiedClientTokenClaims(
  user: TokenCapableClientIdentity | null | undefined
): Promise<VerifiedClientTokenCheckResult> {
  if (!user) {
    return { verified: false, refreshed: false, reason: 'unauthenticated' };
  }

  if (!isVerifiedClientIdentity(user)) {
    if (typeof user.reload === 'function') {
      try {
        await user.reload();
      } catch {
        return { verified: false, refreshed: false, reason: 'token_check_failed' };
      }
    }
    if (!isVerifiedClientIdentity(user)) {
      return { verified: false, refreshed: false, reason: 'unverified_identity' };
    }
  }

  if (typeof user.getIdTokenResult !== 'function') {
    return { verified: true, refreshed: false };
  }

  try {
    const currentResult = await user.getIdTokenResult(false);
    const isCurrentVerified =
      currentResult?.claims?.email_verified === true ||
      currentResult?.claims?.email_verified === 'true';
    if (isCurrentVerified) {
      return { verified: true, refreshed: false };
    }

    if (typeof user.reload === 'function') {
      await user.reload();
    }
    if (!isVerifiedClientIdentity(user)) {
      return { verified: false, refreshed: false, reason: 'unverified_identity' };
    }
    if (typeof user.getIdToken === 'function') {
      await user.getIdToken(true);
    }

    const refreshedResult = await user.getIdTokenResult(true);
    const isRefreshedVerified =
      refreshedResult?.claims?.email_verified === true ||
      refreshedResult?.claims?.email_verified === 'true';
    if (isRefreshedVerified) {
      return { verified: true, refreshed: true };
    }

    return { verified: false, refreshed: true, reason: 'unverified_token_claim' };
  } catch {
    return { verified: false, refreshed: false, reason: 'token_check_failed' };
  }
}

export function isClientRecordOwner(
  record: ClientBriefOwnershipFields | null | undefined,
  user: ClientIdentity | null | undefined
): boolean {
  if (!record || !isVerifiedClientIdentity(user)) return false;
  const userEmail = user.email.trim().toLowerCase();
  const recordEmailLower =
    typeof record.clientEmailLower === 'string'
      ? record.clientEmailLower.trim().toLowerCase()
      : '';
  const recordEmail =
    typeof record.clientEmail === 'string'
      ? record.clientEmail.trim().toLowerCase()
      : '';
  const effectiveRecordEmail = recordEmailLower || recordEmail;
  if (effectiveRecordEmail.length === 0 || effectiveRecordEmail !== userEmail) {
    return false;
  }

  const recordUid = typeof record.clientUid === 'string' ? record.clientUid.trim() : '';
  const recordUserId = typeof record.userId === 'string' ? record.userId.trim() : '';
  if (recordUid === user.uid || recordUserId === user.uid) {
    return true;
  }
  return effectiveRecordEmail === userEmail;
}

export function isValidExternalHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || !host.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

export function resolveQuotedPrice(docData: Record<string, unknown>): {
  amount: number | null;
  currency: string;
  formatted: string;
} {
  const candidates = [docData.quotedPrice, docData.quoteAmount, docData.price, docData.amount];
  let amount: number | null = null;
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0) {
      amount = candidate;
      break;
    }
    if (typeof candidate === 'string' && candidate.trim()) {
      const parsed = Number(candidate.trim().replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(parsed) && parsed >= 0) {
        amount = parsed;
        break;
      }
    }
  }

  const rawCurrency =
    typeof docData.currency === 'string' ? docData.currency.trim().toUpperCase() : '';
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : 'USD';

  if (amount === null) {
    return { amount: null, currency, formatted: '' };
  }

  try {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return { amount, currency, formatted };
  } catch {
    return { amount, currency, formatted: `${currency} ${amount.toFixed(2)}` };
  }
}

export function isOrderPaymentVerified(
  docData:
    | Pick<
        ClientBriefWorkflowFields,
        'paymentStatus'
      >
    | null
    | undefined
): boolean {
  if (!docData) return false;
  const payStatus =
    typeof docData.paymentStatus === 'string' ? docData.paymentStatus.trim().toLowerCase() : '';
  return payStatus === 'verified' || payStatus === 'paid' || payStatus === 'confirmed';
}

export type CanonicalWorkflowStatus =
  | 'Brief Submitted'
  | 'Brief Reviewed'
  | 'Quote Ready'
  | 'Payment Pending'
  | 'Order In Progress'
  | 'Ready for Review'
  | 'Order Delivered'
  | 'Files Delivered'
  | 'Revision'
  | 'Order Completed';

export const CANONICAL_WORKFLOW_STATUSES: readonly CanonicalWorkflowStatus[] = [
  'Brief Submitted',
  'Brief Reviewed',
  'Quote Ready',
  'Payment Pending',
  'Order In Progress',
  'Ready for Review',
  'Order Delivered',
  'Files Delivered',
  'Revision',
  'Order Completed',
] as const;

export function normalizeWorkflowStatus(status: unknown): CanonicalWorkflowStatus {
  if (
    typeof status === 'string' &&
    CANONICAL_WORKFLOW_STATUSES.includes(status as CanonicalWorkflowStatus)
  ) {
    return status as CanonicalWorkflowStatus;
  }
  if (typeof status !== 'string') return 'Brief Submitted';

  const normalizedKey = status.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  const aliases: Record<string, CanonicalWorkflowStatus> = {
    'brief submitted': 'Brief Submitted',
    'brief received': 'Brief Submitted',
    'brief reviewed': 'Brief Reviewed',
    'brief review': 'Brief Reviewed',
    'brief under review': 'Brief Reviewed',
    'under review': 'Brief Reviewed',
    'quote ready': 'Quote Ready',
    'payment pending': 'Payment Pending',
    'order in progress': 'Order In Progress',
    'in progress': 'Order In Progress',
    'ready for review': 'Ready for Review',
    'order delivered': 'Order Delivered',
    delivered: 'Order Delivered',
    'files delivered': 'Files Delivered',
    revision: 'Revision',
    'revision requested': 'Revision',
    'in revision': 'Revision',
    'order completed': 'Order Completed',
    completed: 'Order Completed',
    complete: 'Order Completed',
  };
  return aliases[normalizedKey] || 'Brief Submitted';
}

export function shouldShowQuotePaymentPanel(docData: ClientBriefWorkflowFields): boolean {
  if (isOrderPaymentVerified(docData)) return false;
  const status = typeof docData.status === 'string' ? normalizeWorkflowStatus(docData.status) : 'Brief Submitted';
  if (status === 'Quote Ready' || status === 'Payment Pending') return true;
  const payStatus =
    typeof docData.paymentStatus === 'string' ? docData.paymentStatus.trim().toLowerCase() : '';
  if (payStatus === 'pending') return true;
  const hasQuote = resolveQuotedPrice(docData as Record<string, unknown>).amount !== null;
  const hasLink = isValidExternalHttpsUrl(docData.paymentLink);
  return (
    (hasQuote || hasLink) &&
    status !== 'Order Completed' &&
    status !== 'Files Delivered'
  );
}

export function resolvePaymentBadgeState(docData: ClientBriefWorkflowFields): {
  verified: boolean;
  showCard: boolean;
  badgeLabel: 'Paid' | 'Payment Pending' | 'Quote Ready' | 'Unpaid';
  heading: 'Quote Invoice Summary' | 'Payment Invoice Summary';
} {
  if (isOrderPaymentVerified(docData)) {
    return {
      verified: true,
      showCard: false,
      badgeLabel: 'Paid',
      heading: 'Payment Invoice Summary',
    };
  }

  const status = typeof docData.status === 'string' ? normalizeWorkflowStatus(docData.status) : 'Brief Submitted';
  const payStatus =
    typeof docData.paymentStatus === 'string' ? docData.paymentStatus.trim().toLowerCase() : '';
  const hasLink = isValidExternalHttpsUrl(docData.paymentLink);
  const showCard = shouldShowQuotePaymentPanel(docData);

  if (!showCard) {
    return {
      verified: false,
      showCard: false,
      badgeLabel: 'Unpaid',
      heading: 'Payment Invoice Summary',
    };
  }

  const isQuoteOnly = status === 'Quote Ready' && payStatus !== 'pending' && !hasLink;
  return {
    verified: false,
    showCard: true,
    badgeLabel: isQuoteOnly ? 'Quote Ready' : 'Payment Pending',
    heading: isQuoteOnly ? 'Quote Invoice Summary' : 'Payment Invoice Summary',
  };
}

export function describeFirebaseActionError(
  error: unknown,
  actionLabel = 'complete action'
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').trim().toLowerCase()
      : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : '';
  const msgLower = rawMessage.toLowerCase();

  if (
    code === 'unauthenticated' ||
    code.startsWith('auth/') ||
    msgLower.includes('unauthenticated') ||
    msgLower.includes('auth/')
  ) {
    return `Authentication required to ${actionLabel}. Please sign in again with a verified account.`;
  }

  if (code === 'storage/unauthorized') {
    return `Storage upload denied (storage/unauthorized). Verify you are signed in with a verified email account and the file path is permitted.`;
  }

  if (code === 'storage/quota-exceeded') {
    return `Storage quota exceeded (storage/quota-exceeded). Please reduce file size or share a link instead.`;
  }

  if (code === 'storage/canceled') {
    return `File upload was canceled before completing.`;
  }

  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msgLower.includes('permission_denied') ||
    msgLower.includes('missing or insufficient permissions')
  ) {
    return `Permission denied while attempting to ${actionLabel} (${code || 'permission-denied'}). Check account verification or order permissions.`;
  }

  if (
    code === 'unavailable' ||
    code === 'storage/retry-limit-exceeded' ||
    msgLower.includes('network-request-failed') ||
    msgLower.includes('client is offline') ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return `Network connection interrupted while trying to ${actionLabel}. Please check your internet connection and retry.`;
  }

  if (code === 'invalid-argument' || code === 'failed-precondition') {
    return `Validation failed while attempting to ${actionLabel} (${code}). Please review your input and try again.`;
  }

  if (code) {
    return `Could not ${actionLabel} (${code}). Please try again.`;
  }

  return `Could not ${actionLabel}. Please verify your permissions and input, then try again.`;
}

export function isReviewStageStatus(status: unknown): boolean {
  return (
    status === 'Ready for Review' ||
    status === 'Order Delivered' ||
    status === 'Delivered'
  );
}

export function isRevisionStageStatus(status: unknown): boolean {
  return (
    status === 'Revision' ||
    status === 'Revision Requested' ||
    status === 'In Revision'
  );
}

export function isDeliveryAccepted(
  docData:
    | Pick<ClientBriefWorkflowFields, 'proofApproved' | 'status' | 'acceptanceStatus' | 'approvalStatus'>
    | null
    | undefined
): boolean {
  if (!docData) return false;
  return (
    docData.acceptanceStatus === 'accepted' ||
    docData.approvalStatus === 'approved' ||
    docData.proofApproved === true ||
    docData.status === 'Order Completed' ||
    docData.status === 'Completed' ||
    docData.status === 'Complete' ||
    docData.status === 'Files Delivered'
  );
}

export function canDownloadFinalFiles(
  docData:
    | Pick<ClientBriefWorkflowFields, 'paid' | 'paymentVerified' | 'paymentStatus' | 'proofApproved' | 'status' | 'acceptanceStatus'>
    | null
    | undefined
): boolean {
  return isOrderPaymentVerified(docData) && isDeliveryAccepted(docData);
}

export function extractMessageText(docData: Record<string, unknown> | null | undefined): string {
  if (!docData || typeof docData !== 'object') return '';
  const candidateKeys = ['text', 'content', 'message', 'body', 'caption', 'note'];
  for (const key of candidateKeys) {
    const val = docData[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const nested = val as Record<string, unknown>;
      for (const nestedKey of ['text', 'content', 'body', 'value']) {
        const nestedVal = nested[nestedKey];
        if (typeof nestedVal === 'string' && nestedVal.trim().length > 0) {
          return nestedVal.trim();
        }
      }
    }
  }
  return '';
}

export function isImageAttachment(name: unknown, url: unknown): boolean {
  const nameStr = typeof name === 'string' ? name.trim().toLowerCase() : '';
  const urlStr = typeof url === 'string' ? url.trim().toLowerCase() : '';
  const imgExtRegex = /\.(png|jpe?g|webp|gif|bmp|avif|svg)(\?.*)?$/i;
  if (nameStr && imgExtRegex.test(nameStr)) return true;
  if (urlStr) {
    try {
      const parsed = new URL(urlStr);
      const decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
      if (imgExtRegex.test(decodedPath)) return true;
    } catch {
      if (imgExtRegex.test(urlStr)) return true;
    }
  }
  return false;
}

export function resolveProofPreviewUrl(
  docData: Pick<ClientBriefWorkflowFields, 'proofUrl' | 'proofImageUrl'>
): string {
  if (isValidExternalHttpsUrl(docData.proofUrl)) {
    return docData.proofUrl.trim();
  }
  if (isValidExternalHttpsUrl(docData.proofImageUrl)) {
    return docData.proofImageUrl.trim();
  }
  return '';
}

export function resolveFinalFilesUrl(docData: ClientBriefWorkflowFields): string {
  if (!canDownloadFinalFiles(docData)) return '';
  if (isValidExternalHttpsUrl(docData.finalFilesUrl)) {
    return docData.finalFilesUrl.trim();
  }
  if (isValidExternalHttpsUrl(docData.finalFileUrl)) {
    return docData.finalFileUrl.trim();
  }
  return '';
}

export const MAX_CLIENT_UPLOAD_BYTES = 50 * 1024 * 1024;
export const ALLOWED_CLIENT_FILE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'bmp',
  'avif',
  'tif',
  'tiff',
  'ai',
  'eps',
  'pdf',
  'psd',
  'zip',
]);
export const ALLOWED_RECEIPT_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'pdf',
]);

export function validateClientUploadFile(
  file: { name: string; size: number; type?: string } | null | undefined,
  options: { maxBytes?: number; allowedKinds?: 'all' | 'receipt' } = {}
): { valid: boolean; error: string } {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  const maxBytes = options.maxBytes ?? MAX_CLIENT_UPLOAD_BYTES;
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: `“${file.name}” is empty and cannot be uploaded.` };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `“${file.name}” exceeds the ${maxMb} MB file size limit.`,
    };
  }
  const extMatch = (file.name || '').trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';
  const allowedSet =
    options.allowedKinds === 'receipt'
      ? ALLOWED_RECEIPT_EXTENSIONS
      : ALLOWED_CLIENT_FILE_EXTENSIONS;

  const isAllowedImageMime =
    typeof file.type === 'string' &&
    file.type.startsWith('image/') &&
    !file.type.includes('html') &&
    !file.type.includes('javascript');

  if (!allowedSet.has(ext) && !(options.allowedKinds !== 'receipt' && isAllowedImageMime)) {
    return {
      valid: false,
      error:
        options.allowedKinds === 'receipt'
          ? 'Receipt must be an image (PNG, JPG, WEBP, GIF) or PDF.'
          : `Unsupported file type for “${file.name}”. Please upload PNG, JPG, WEBP, SVG, AI, EPS, PDF, PSD, or ZIP.`,
    };
  }
  return { valid: true, error: '' };
}

export function sanitizePaymentConfirmationInput(
  referenceRaw: unknown,
  noteRaw: unknown,
  hasAttachment = false
): {
  valid: boolean;
  reference: string;
  note: string;
  error: string;
} {
  const reference = typeof referenceRaw === 'string' ? referenceRaw.trim().slice(0, 120) : '';
  const note = typeof noteRaw === 'string' ? noteRaw.trim().slice(0, 500) : '';
  if (!reference && !note && !hasAttachment) {
    return {
      valid: false,
      reference,
      note,
      error: 'Please enter a transaction reference, payment note, or attach a payment receipt.',
    };
  }
  return {
    valid: true,
    reference,
    note,
    error: '',
  };
}

export function buildClientPaymentConfirmationMessage(
  reference: string,
  note: string,
  attachmentName = ''
): {
  messageText: string;
  lastUpdateSummary: string;
} {
  const parts: string[] = ['Payment Confirmation Submitted (awaiting manual admin verification)'];
  if (reference) parts.push(`Reference: ${reference}`);
  if (note) parts.push(`Note: ${note}`);
  if (attachmentName && !reference && !note) parts.push(`Receipt attached: ${attachmentName}`);
  const messageText = parts.join('\n').slice(0, 2000);
  const lastUpdateSummary = reference
    ? `Client submitted payment confirmation (Ref: ${reference.slice(0, 60)}).`
    : 'Client submitted payment confirmation for manual admin verification.';
  return {
    messageText,
    lastUpdateSummary: lastUpdateSummary.slice(0, 300),
  };
}

export function sanitizeRevisionNote(raw: unknown): {
  valid: boolean;
  note: string;
  error: string;
} {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (trimmed.length < MIN_REVISION_NOTE_LENGTH) {
    return {
      valid: false,
      note: trimmed,
      error: `Please enter at least ${MIN_REVISION_NOTE_LENGTH} characters describing the requested revision.`,
    };
  }
  const bounded = trimmed.slice(0, MAX_REVISION_NOTE_LENGTH);
  return {
    valid: true,
    note: bounded,
    error: '',
  };
}

export interface RevisionAllowance {
  total: number | null;
  used: number;
  remaining: number | null;
  isUnlimited: boolean;
  canRequestRevision: boolean;
  displayText: string;
  remainingLabel: string;
}

export function computeRevisionAllowance(
  numberOfRevisionsRaw: unknown,
  revisionRequestCount: number,
  hasActiveRevisionSignal = false
): RevisionAllowance {
  const safeUsed = Math.max(
    Number.isFinite(revisionRequestCount) ? Math.floor(revisionRequestCount) : 0,
    hasActiveRevisionSignal ? 1 : 0
  );

  const rawStr =
    typeof numberOfRevisionsRaw === 'number' && Number.isFinite(numberOfRevisionsRaw)
      ? String(Math.floor(numberOfRevisionsRaw))
      : typeof numberOfRevisionsRaw === 'string'
      ? numberOfRevisionsRaw.trim()
      : '';

  if (!rawStr) {
    return {
      total: null,
      used: safeUsed,
      remaining: null,
      isUnlimited: false,
      canRequestRevision: true,
      displayText: 'Pending confirmation',
      remainingLabel: safeUsed > 0 ? `${safeUsed} requested` : '',
    };
  }

  if (/unlimited/i.test(rawStr)) {
    return {
      total: null,
      used: safeUsed,
      remaining: null,
      isUnlimited: true,
      canRequestRevision: true,
      displayText: 'Unlimited revisions',
      remainingLabel: safeUsed > 0 ? `Unlimited (${safeUsed} used)` : 'Unlimited included',
    };
  }

  const numMatch = rawStr.match(/\b(\d+)\b/);
  if (!numMatch) {
    return {
      total: null,
      used: safeUsed,
      remaining: null,
      isUnlimited: false,
      canRequestRevision: true,
      displayText: rawStr,
      remainingLabel: safeUsed > 0 ? `${safeUsed} requested` : rawStr,
    };
  }

  const total = Math.max(0, Number(numMatch[1]));
  const remaining = Math.max(0, total - safeUsed);
  const canRequestRevision = remaining > 0;
  const revWord = total === 1 ? 'revision' : 'revisions';
  const leftWord = remaining === 1 ? 'revision left' : 'revisions left';

  return {
    total,
    used: safeUsed,
    remaining,
    isUnlimited: false,
    canRequestRevision,
    displayText: `${remaining} of ${total} ${revWord} remaining`,
    remainingLabel:
      remaining === 0
        ? `0 of ${total} ${leftWord}`
        : `${remaining} of ${total} ${leftWord}`,
  };
}

export function buildClientRevisionUpdatePayload(note: string): {
  status: 'Revision';
  proofApproved: false;
  revisionNote: string;
  revisionFeedback: string;
  lastUpdateSummary: string;
} {
  const sanitized = sanitizeRevisionNote(note);
  const boundedNote = sanitized.note.slice(0, MAX_REVISION_NOTE_LENGTH);
  return {
    status: 'Revision',
    proofApproved: false,
    revisionNote: boundedNote,
    revisionFeedback: boundedNote,
    lastUpdateSummary: `Client requested revision: ${boundedNote.slice(0, 120)}`.slice(0, 300),
  };
}

export function buildClientAcceptDeliveryPayload(isPaid: boolean): {
  status: 'Order Completed';
  proofApproved: true;
  acceptanceStatus: 'accepted';
  lastUpdateSummary: string;
} {
  return {
    status: 'Order Completed',
    proofApproved: true,
    acceptanceStatus: 'accepted',
    lastUpdateSummary: isPaid
      ? 'Client accepted delivery. Final print-ready files unlocked.'
      : 'Client accepted delivery. Awaiting admin payment verification to unlock final files.',
  };
}
