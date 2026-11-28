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
  clientEmail?: unknown;
}

export interface ClientBriefWorkflowFields {
  status?: unknown;
  paid?: unknown;
  paymentVerified?: unknown;
  paymentStatus?: unknown;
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
    if (currentResult?.claims?.email_verified === true) {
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

    const refreshedResult = await user.getIdTokenResult(false);
    if (refreshedResult?.claims?.email_verified === true) {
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
  const recordUid = typeof record.clientUid === 'string' ? record.clientUid.trim() : '';
  const recordEmail = typeof record.clientEmail === 'string' ? record.clientEmail.trim().toLowerCase() : '';
  const userEmail = user.email.trim().toLowerCase();
  return recordUid === user.uid && recordEmail.length > 0 && recordEmail === userEmail;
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
  docData: Pick<ClientBriefWorkflowFields, 'paid' | 'paymentVerified' | 'paymentStatus'> | null | undefined
): boolean {
  if (!docData) return false;
  return (
    docData.paid === true ||
    docData.paymentVerified === true ||
    docData.paymentStatus === 'paid'
  );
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
  const aliases: Record<string, CanonicalWorkflowStatus> = {
    'Brief Received': 'Brief Submitted',
    'Brief Review': 'Brief Reviewed',
    'Brief Under Review': 'Brief Reviewed',
    'Under Review': 'Brief Reviewed',
    'Order in Progress': 'Order In Progress',
    'In Progress': 'Order In Progress',
    Delivered: 'Order Delivered',
    'Revision Requested': 'Revision',
    'In Revision': 'Revision',
    Completed: 'Order Completed',
  };
  if (
    typeof status === 'string' &&
    CANONICAL_WORKFLOW_STATUSES.includes(status as CanonicalWorkflowStatus)
  ) {
    return status as CanonicalWorkflowStatus;
  }
  return typeof status === 'string' ? aliases[status.trim()] || 'Brief Submitted' : 'Brief Submitted';
}

export function shouldShowQuotePaymentPanel(docData: ClientBriefWorkflowFields): boolean {
  if (isOrderPaymentVerified(docData)) return false;
  const status = typeof docData.status === 'string' ? normalizeWorkflowStatus(docData.status) : 'Brief Submitted';
  if (status === 'Quote Ready' || status === 'Payment Pending') return true;
  const hasQuote = resolveQuotedPrice(docData as Record<string, unknown>).amount !== null;
  const hasLink = isValidExternalHttpsUrl(docData.paymentLink);
  return (
    (hasQuote || hasLink) &&
    status !== 'Order Completed' &&
    status !== 'Files Delivered'
  );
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
  docData: Pick<ClientBriefWorkflowFields, 'proofApproved' | 'status' | 'acceptanceStatus'> | null | undefined
): boolean {
  if (!docData) return false;
  return (
    docData.acceptanceStatus === 'accepted' ||
    docData.proofApproved === true ||
    docData.status === 'Order Completed' ||
    docData.status === 'Completed' ||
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
