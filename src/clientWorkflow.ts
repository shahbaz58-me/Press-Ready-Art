export const SUPABASE_PROJECT_ID = 'gjafmjbsnkkoofxhybky';
export const SUPABASE_PROJECT_URL = 'https://gjafmjbsnkkoofxhybky.supabase.co';
export const CANONICAL_BRIEFS_TABLE = 'briefs';

export const MIN_REVISION_NOTE_LENGTH = 5;
export const MAX_REVISION_NOTE_LENGTH = 1000;

export interface ClientIdentity {
  id?: string | null;
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  email_confirmed_at?: string | null;
}

export interface ClientBriefOwnershipFields {
  client_id?: unknown;
  clientUid?: unknown;
  userId?: unknown;
  client_email?: unknown;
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
  payment_status?: unknown;
  paymentVerifiedAt?: unknown;
  payment_verified_at?: unknown;
  paymentVerifiedBy?: unknown;
  payment_verified_by?: unknown;
  paymentLink?: unknown;
  payment_link?: unknown;
  quotedPrice?: unknown;
  quoteAmount?: unknown;
  quote_amount?: unknown;
  price?: unknown;
  amount?: unknown;
  currency?: unknown;
  deliveryTime?: unknown;
  delivery_time?: unknown;
  numberOfRevisions?: unknown;
  number_of_revisions?: unknown;
  proofApproved?: unknown;
  acceptanceStatus?: unknown;
  approvalStatus?: unknown;
  proofUrl?: unknown;
  proofImageUrl?: unknown;
  finalFilesUrl?: unknown;
  finalFileUrl?: unknown;
  revisionNote?: unknown;
  revision_note?: unknown;
  revisionFeedback?: unknown;
  acceptedAt?: unknown;
  accepted_at?: unknown;
  acceptedByUid?: unknown;
  accepted_by?: unknown;
  clientDeletedAt?: unknown;
}

export const INTERNAL_ONLY_BRIEF_FIELDS = [
  'adminNotes',
  'admin_notes',
  'internalNotes',
  'internalActivityLogs',
  'activityLog',
  'activityLogs',
  'paymentVerifiedAt',
  'payment_verified_at',
  'paymentVerifiedBy',
  'payment_verified_by',
  'paymentVerificationMetadata',
  'privateFilePath',
  'storagePath',
  'storage_path',
  'trackingToken',
] as const;

export function stripSensitiveInternalFields<T extends Record<string, unknown>>(
  raw: T | null | undefined
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if ((INTERNAL_ONLY_BRIEF_FIELDS as readonly string[]).includes(key)) {
      continue;
    }
    cleaned[key] = value;
  }
  return cleaned;
}

export interface ChatAttachmentItem {
  name: string;
  url: string;
  contentType: string;
  sizeBytes: number;
}

export interface ChatReadReceipts {
  clientUid?: string;
  clientReadAt?: unknown;
  adminUid?: string;
  adminReadAt?: unknown;
}

export interface NormalizedChatMessageInput {
  briefId: string;
  clientUid: string;
  clientEmail: string;
  senderUid: string;
  senderName: string;
  senderRole: 'client' | 'admin';
  kind: 'message' | 'revision_request' | 'delivery_note' | 'status_update';
  text: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentContentType?: string;
  attachmentSizeBytes?: number;
  attachments?: ChatAttachmentItem[];
}

export interface NormalizedChatMessageRecord {
  id: string;
  briefId: string;
  clientUid: string;
  clientEmail: string;
  senderUid: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'admin';
  kind: 'message' | 'revision_request' | 'delivery_note' | 'status_update';
  text: string;
  content: string;
  attachmentName: string;
  attachmentUrl: string;
  attachments: ChatAttachmentItem[];
  readReceipts: ChatReadReceipts;
}

export function isVerifiedClientIdentity<T extends ClientIdentity>(
  user: T | null | undefined
): user is T & { uid: string; email: string; emailVerified: true } {
  if (!user) return false;
  const uid =
    typeof user.uid === 'string' && user.uid.trim()
      ? user.uid.trim()
      : typeof user.id === 'string'
      ? user.id.trim()
      : '';
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  const isVerified = user.emailVerified === true || Boolean(user.email_confirmed_at);
  return Boolean(uid && email && email.includes('@') && isVerified);
}

export function isClientRecordOwner(
  record: ClientBriefOwnershipFields | null | undefined,
  user: ClientIdentity | null | undefined
): boolean {
  if (!record || !isVerifiedClientIdentity(user)) return false;
  const effectiveUserId = (user.uid || user.id || '').trim();
  const userEmail = user.email.trim().toLowerCase();
  const recordEmailLower =
    typeof record.clientEmailLower === 'string'
      ? record.clientEmailLower.trim().toLowerCase()
      : '';
  const recordEmail =
    typeof record.clientEmail === 'string'
      ? record.clientEmail.trim().toLowerCase()
      : typeof record.client_email === 'string'
      ? record.client_email.trim().toLowerCase()
      : '';
  const effectiveRecordEmail = recordEmailLower || recordEmail;
  if (effectiveRecordEmail.length === 0 || effectiveRecordEmail !== userEmail) {
    return false;
  }

  const recordUid =
    typeof record.client_id === 'string' && record.client_id.trim()
      ? record.client_id.trim()
      : typeof record.clientUid === 'string'
      ? record.clientUid.trim()
      : '';
  const recordUserId = typeof record.userId === 'string' ? record.userId.trim() : '';
  if (recordUid === effectiveUserId || recordUserId === effectiveUserId) {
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
    | Pick<ClientBriefWorkflowFields, 'paymentStatus' | 'payment_status'>
    | null
    | undefined
): boolean {
  if (!docData) return false;
  const raw = docData.payment_status ?? docData.paymentStatus;
  const payStatus = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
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

export interface SafeSupabaseErrorDetails {
  code: string;
  status: number | null;
  message: string;
}

export function extractSupabaseErrorDetails(error: unknown): SafeSupabaseErrorDetails {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').trim().toLowerCase()
      : typeof error === 'object' && error !== null && 'error_code' in error
      ? String((error as { error_code?: unknown }).error_code || '').trim().toLowerCase()
      : '';
  const rawStatus =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;
  const status = Number.isFinite(rawStatus) && rawStatus > 0 ? rawStatus : null;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : typeof error === 'object' && error !== null && 'msg' in error
      ? String((error as { msg?: unknown }).msg || '')
      : typeof error === 'string'
      ? error
      : '';
  return { code, status, message: message.trim() };
}

export function describeSupabaseActionError(
  error: unknown,
  actionLabel = 'complete action'
): string {
  const { code, status, message: rawMessage } = extractSupabaseErrorDetails(error);
  const msgLower = rawMessage.toLowerCase();

  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'Too many verification requests were made. Wait a few minutes before requesting another email code.';
  }

  if (code === 'flow_state_not_found' || code === 'flow_state_expired' || code === 'bad_code_verifier') {
    const lowerAction = actionLabel.toLowerCase();
    if (lowerAction.includes('google') || lowerAction.includes('linkedin') || lowerAction.includes('oauth')) {
      return 'Your social sign-in session expired before completion. Please try signing in again in the same browser tab.';
    }
    return 'This verification session expired before completion. Request a new 6-digit OTP code and verify in the same browser tab.';
  }

  if (code === 'signup_disabled' || msgLower.includes('signups not allowed')) {
    return 'New account signups via email OTP are currently disabled for this workspace.';
  }

  if (code === 'email_provider_disabled' || code === 'otp_disabled') {
    return 'Email OTP sign-in is disabled in the Supabase authentication configuration.';
  }

  if (code === 'email_not_confirmed') {
    return 'This email address is not confirmed yet. Enter the 6-digit verification code from your email or request a new code.';
  }

  if (code === 'bad_otp' || msgLower.includes('invalid otp') || msgLower.includes('invalid code')) {
    return 'The 6-digit verification code does not match. Check the latest email or request a new 6-digit OTP code.';
  }

  if (
    code === 'otp_expired' ||
    code === 'token_expired' ||
    msgLower.includes('otp expired') ||
    msgLower.includes('token expired') ||
    msgLower.includes('code expired') ||
    msgLower.includes('token has expired')
  ) {
    return 'The verification code has expired or is invalid. Please request a new 6-digit OTP code.';
  }

  if (code === 'invalid_grant' || code === 'invalid_credentials') {
    return rawMessage
      ? `Verification could not be completed (${rawMessage}). Request a new 6-digit OTP code and try again.`
      : 'Verification could not be completed. Request a new 6-digit OTP code and try again.';
  }

  if (
    code === 'oauth_error' ||
    code === 'access_denied' ||
    msgLower.includes('popup_closed') ||
    msgLower.includes('oauth') ||
    msgLower.includes('provider')
  ) {
    return `Social sign-in could not complete (${actionLabel}). Please try again or use Email OTP.`;
  }

  const isOtpAction = actionLabel.toLowerCase().includes('send email otp');

  // Keep the production OTP configuration diagnostic distinct from an expired
  // access token returned by PostgREST for an authenticated API request.
  if (status === 401 && isOtpAction) {
    return 'Supabase rejected the production sign-in request (HTTP 401). Refresh the page and try again; if it continues, the production publishable-key configuration must be checked.';
  }

  // PostgREST's PGRST301 and explicit JWT/authentication errors identify an
  // invalid or expired bearer token. Handle these before the generic HTTP 401
  // session message so callers receive the actionable authentication error.
  if (
    code === 'pgrst301' ||
    msgLower.includes('jwt') ||
    msgLower.includes('not authenticated') ||
    msgLower.includes('unauthenticated') ||
    msgLower.includes('invalid login')
  ) {
    return `Authentication required to ${actionLabel}. Please sign in again with a verified account.`;
  }

  if (status === 401) {
    return 'Your saved sign-in session is no longer valid. Please sign in again.';
  }

  if (code === 'validation_failed' || status === 422) {
    return rawMessage
      ? `Validation error (${rawMessage}). Check your email address and 6-digit code.`
      : 'The submitted email or verification code format was rejected. Check your input and try again.';
  }

  if (status !== null && status >= 500) {
    return `Authentication service returned a temporary server error (HTTP ${status}). Wait a moment and try again.`;
  }

  if (
    status === 403 ||
    code === '42501' ||
    code === 'permission-denied' ||
    msgLower.includes('row-level security') ||
    msgLower.includes('permission denied') ||
    msgLower.includes('insufficient_privilege') ||
    msgLower.includes('not authorized')
  ) {
    return `Permission denied while attempting to ${actionLabel} (${code || 'rls-denied'}). Check account verification or order permissions.`;
  }

  if (msgLower.includes('supabase is not configured')) {
    return 'Supabase environment configuration is missing (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).';
  }

  if (
    status === 413 ||
    msgLower.includes('payload too large') ||
    msgLower.includes('exceeded the maximum allowed size')
  ) {
    return `File exceeds storage size limits while attempting to ${actionLabel}.`;
  }

  if (
    status === 429 ||
    code === 'resource-exhausted' ||
    msgLower.includes('rate limit') ||
    msgLower.includes('quota exceeded')
  ) {
    return `Service rate or usage limit reached while attempting to ${actionLabel}. Please try again shortly.`;
  }

  if (
    msgLower.includes('failed to fetch') ||
    msgLower.includes('networkerror') ||
    msgLower.includes('network request failed') ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return `Network connection interrupted while trying to ${actionLabel}. Please check your internet connection and retry.`;
  }

  if (code === '23505') {
    return `Duplicate record detected while attempting to ${actionLabel}. Please refresh and try again.`;
  }

  if (code === '22p02' || code === '23514' || code === 'p0001') {
    return rawMessage || `Validation failed while attempting to ${actionLabel}. Please review your input and try again.`;
  }

  if (rawMessage && rawMessage.length <= 220) {
    return rawMessage;
  }

  return `Could not ${actionLabel}. Please verify your permissions and input, then try again.`;
}

export function isReviewStageStatus(status: unknown): boolean {
  return (
    status === 'Ready for Review' ||
    status === 'Order Delivered' ||
    status === 'Files Delivered' ||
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
    | Pick<ClientBriefWorkflowFields, 'proofApproved' | 'status' | 'acceptanceStatus' | 'approvalStatus' | 'accepted_at' | 'acceptedAt'>
    | null
    | undefined
): boolean {
  if (!docData) return false;
  return (
    Boolean(docData.accepted_at) ||
    Boolean(docData.acceptedAt) ||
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
    | Pick<
        ClientBriefWorkflowFields,
        'paid' | 'paymentVerified' | 'paymentStatus' | 'payment_status' | 'proofApproved' | 'status' | 'acceptanceStatus' | 'accepted_at' | 'acceptedAt'
      >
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

export function sanitizeChatAttachments(
  inputAttachments: unknown,
  legacyNameRaw?: unknown,
  legacyUrlRaw?: unknown
): ChatAttachmentItem[] {
  const result: ChatAttachmentItem[] = [];
  if (Array.isArray(inputAttachments)) {
    for (const item of inputAttachments.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
      if (!isValidExternalHttpsUrl(rawUrl)) continue;
      const name =
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim().slice(0, 200)
          : 'Attachment';
      const contentType =
        typeof rec.contentType === 'string' && rec.contentType.trim()
          ? rec.contentType.trim().slice(0, 120)
          : 'application/octet-stream';
      const rawSize = typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) ? rec.sizeBytes : 0;
      const sizeBytes = Math.min(MAX_CLIENT_UPLOAD_BYTES, Math.max(0, Math.floor(rawSize)));
      result.push({ name, url: rawUrl, contentType, sizeBytes });
    }
  }
  const legacyUrl = typeof legacyUrlRaw === 'string' ? legacyUrlRaw.trim() : '';
  if (result.length === 0 && isValidExternalHttpsUrl(legacyUrl)) {
    const legacyName =
      typeof legacyNameRaw === 'string' && legacyNameRaw.trim()
        ? legacyNameRaw.trim().slice(0, 200)
        : 'Attachment';
    result.push({
      name: legacyName,
      url: legacyUrl,
      contentType: 'application/octet-stream',
      sizeBytes: 0,
    });
  }
  return result;
}

export function buildNormalizedChatMessagePayload(
  input: NormalizedChatMessageInput,
  createdAtPlaceholder: unknown,
  updatedAtPlaceholder: unknown = createdAtPlaceholder
): Record<string, unknown> {
  const safeBriefId = input.briefId.trim().slice(0, 128);
  const safeClientUid = input.clientUid.trim().slice(0, 128);
  const safeClientEmail = input.clientEmail.trim().toLowerCase().slice(0, 180);
  const safeSenderUid = input.senderUid.trim().slice(0, 128);
  const safeSenderName =
    input.senderName.trim().slice(0, 120) || (input.senderRole === 'admin' ? 'Press Ready Art' : 'Client');
  const safeAttachments = sanitizeChatAttachments(
    input.attachments,
    input.attachmentName,
    input.attachmentUrl
  );
  if (safeAttachments.length === 1 && input.attachmentContentType && safeAttachments[0].contentType === 'application/octet-stream') {
    safeAttachments[0].contentType = input.attachmentContentType.trim().slice(0, 120) || 'application/octet-stream';
  }
  if (safeAttachments.length === 1 && typeof input.attachmentSizeBytes === 'number' && Number.isFinite(input.attachmentSizeBytes)) {
    safeAttachments[0].sizeBytes = Math.min(MAX_CLIENT_UPLOAD_BYTES, Math.max(0, Math.floor(input.attachmentSizeBytes)));
  }

  const primaryAtt = safeAttachments[0];
  const attachmentName = primaryAtt ? primaryAtt.name : '';
  const attachmentUrl = primaryAtt ? primaryAtt.url : '';
  const bodyText = (input.text.trim() || (attachmentName ? `Attached file: ${attachmentName}` : 'Message')).slice(
    0,
    2000
  );

  const readReceipts: ChatReadReceipts =
    input.senderRole === 'client'
      ? { clientUid: safeSenderUid, clientReadAt: createdAtPlaceholder, adminReadAt: null }
      : { adminUid: safeSenderUid, adminReadAt: createdAtPlaceholder, clientReadAt: null };

  return {
    briefId: safeBriefId,
    clientUid: safeClientUid,
    clientEmail: safeClientEmail,
    senderUid: safeSenderUid,
    senderId: safeSenderUid,
    senderName: safeSenderName,
    senderRole: input.senderRole,
    kind: input.kind,
    text: bodyText,
    content: bodyText,
    attachmentName,
    attachmentUrl,
    attachments: safeAttachments,
    readReceipts,
    createdAt: createdAtPlaceholder,
    updatedAt: updatedAtPlaceholder,
  };
}

export function normalizeChatMessageRecord(
  id: string,
  rawDoc: Record<string, unknown>,
  fallbackBriefId: string,
  fallbackClientUid: string
): NormalizedChatMessageRecord {
  const safeData = stripSensitiveInternalFields(rawDoc);
  const senderUid =
    typeof safeData.senderUid === 'string' && safeData.senderUid.trim()
      ? safeData.senderUid.trim()
      : typeof safeData.senderId === 'string'
      ? safeData.senderId.trim()
      : '';
  const senderId =
    typeof safeData.senderId === 'string' && safeData.senderId.trim()
      ? safeData.senderId.trim()
      : senderUid;
  const senderRole: 'client' | 'admin' = safeData.senderRole === 'admin' ? 'admin' : 'client';
  const rawKind = typeof safeData.kind === 'string' ? safeData.kind : 'message';
  const kind: NormalizedChatMessageRecord['kind'] =
    rawKind === 'revision_request' ||
    rawKind === 'delivery_note' ||
    rawKind === 'status_update'
      ? rawKind
      : 'message';

  const attachments = sanitizeChatAttachments(
    safeData.attachments,
    safeData.attachmentName,
    safeData.attachmentUrl
  );
  const primaryAtt = attachments[0];
  const attachmentUrl = primaryAtt ? primaryAtt.url : '';
  const attachmentName = primaryAtt ? primaryAtt.name : '';

  const extracted = extractMessageText(safeData);
  const body =
    extracted ||
    (attachmentName
      ? `Shared attachment: ${attachmentName}`
      : kind === 'status_update'
      ? 'Order status updated.'
      : kind === 'delivery_note'
      ? 'Delivery update posted.'
      : kind === 'revision_request'
      ? 'Revision requested.'
      : '');

  const rawReceipts =
    safeData.readReceipts && typeof safeData.readReceipts === 'object' && !Array.isArray(safeData.readReceipts)
      ? (safeData.readReceipts as Record<string, unknown>)
      : {};

  return {
    id,
    briefId: typeof safeData.briefId === 'string' && safeData.briefId ? safeData.briefId : fallbackBriefId,
    clientUid: typeof safeData.clientUid === 'string' && safeData.clientUid ? safeData.clientUid : fallbackClientUid,
    clientEmail: typeof safeData.clientEmail === 'string' ? safeData.clientEmail.trim().toLowerCase() : '',
    senderUid,
    senderId,
    senderName:
      typeof safeData.senderName === 'string' && safeData.senderName.trim()
        ? safeData.senderName.trim()
        : senderRole === 'admin'
        ? 'Press Ready Art'
        : 'Participant',
    senderRole,
    kind,
    text: body,
    content: body,
    attachmentName,
    attachmentUrl,
    attachments,
    readReceipts: {
      clientUid: typeof rawReceipts.clientUid === 'string' ? rawReceipts.clientUid : undefined,
      clientReadAt: rawReceipts.clientReadAt ?? null,
      adminUid: typeof rawReceipts.adminUid === 'string' ? rawReceipts.adminUid : undefined,
      adminReadAt: rawReceipts.adminReadAt ?? null,
    },
  };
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

export function buildClientAcceptDeliveryPayload(
  isPaid: boolean,
  acceptedByUid?: string
): {
  status: 'Order Completed';
  proofApproved: true;
  acceptanceStatus: 'accepted';
  acceptedByUid?: string;
  lastUpdateSummary: string;
} {
  const payload: {
    status: 'Order Completed';
    proofApproved: true;
    acceptanceStatus: 'accepted';
    acceptedByUid?: string;
    lastUpdateSummary: string;
  } = {
    status: 'Order Completed',
    proofApproved: true,
    acceptanceStatus: 'accepted',
    lastUpdateSummary: isPaid
      ? 'Client accepted delivery. Final print-ready files unlocked.'
      : 'Client accepted delivery. Awaiting admin payment verification to unlock final files.',
  };
  if (typeof acceptedByUid === 'string' && acceptedByUid.trim()) {
    payload.acceptedByUid = acceptedByUid.trim().slice(0, 128);
  }
  return payload;
}

export type RealtimeSubscriptionStatus =
  | 'CONNECTING'
  | 'SUBSCRIBING'
  | 'SUBSCRIBED'
  | 'CHANNEL_ERROR'
  | 'TIMED_OUT'
  | 'CLOSED';

export interface BriefsPanelViewInput {
  isInitialLoading: boolean;
  hasCompletedInitialFetch: boolean;
  visibleCount: number;
  fetchErrorMessage: string | null;
  realtimeUnavailable: boolean;
  isOffline: boolean;
}

export interface BriefsPanelViewState {
  showLoading: boolean;
  showEmpty: boolean;
  showErrorBanner: boolean;
  showConnectionBanner: boolean;
}

export function isAbortedOrTeardownError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as Record<string, unknown>;
  const name = typeof rec.name === 'string' ? rec.name.toLowerCase() : '';
  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  return (
    name === 'aborterror' ||
    msg.includes('user aborted a request') ||
    msg.includes('signal is aborted') ||
    msg.includes('operation was aborted')
  );
}

export function isTransientBriefFetchError(error: unknown): boolean {
  if (!error) return false;
  if (isAbortedOrTeardownError(error)) return false;
  const details = extractSupabaseErrorDetails(error);
  const codeLower = (details.code || '').toLowerCase();
  const msgLower = (details.message || '').toLowerCase();

  // Deterministic auth / RLS / SQL / validation failures must fail fast
  if (
    details.status !== null &&
    (details.status === 400 ||
      details.status === 401 ||
      details.status === 403 ||
      details.status === 404 ||
      details.status === 422)
  ) {
    return false;
  }
  if (
    codeLower.startsWith('pgrst') ||
    codeLower === '42501' ||
    codeLower === '42p01' ||
    codeLower === '22p02' ||
    codeLower === 'bad_jwt' ||
    codeLower === 'session_not_found'
  ) {
    return false;
  }

  if (
    details.status !== null &&
    (details.status === 408 || details.status === 429 || details.status >= 500)
  ) {
    return true;
  }

  return (
    msgLower.includes('failed to fetch') ||
    msgLower.includes('networkerror') ||
    msgLower.includes('network request failed') ||
    msgLower.includes('load failed') ||
    msgLower.includes('timeout') ||
    msgLower.includes('temporarily unavailable')
  );
}

export function isRealtimeConnectingStatus(status: unknown): boolean {
  if (typeof status !== 'string') return false;
  const upper = status.toUpperCase();
  return upper === 'CONNECTING' || upper === 'SUBSCRIBING' || upper === 'JOINING';
}

export function resolveBriefsPanelViewState(
  input: BriefsPanelViewInput
): BriefsPanelViewState {
  const hasFetchError = Boolean(input.fetchErrorMessage && input.fetchErrorMessage.trim());

  // 1. Initial load still in flight without a hard failure yet:
  //    Show loading spinner ONLY; never flash empty state, DB error, or transient sync banner.
  if (!input.hasCompletedInitialFetch && input.isInitialLoading && !hasFetchError) {
    return {
      showLoading: true,
      showEmpty: false,
      showErrorBanner: false,
      showConnectionBanner: input.isOffline,
    };
  }

  // 2. Hard initial fetch error before any briefs snapshot has succeeded:
  if (!input.hasCompletedInitialFetch && hasFetchError) {
    return {
      showLoading: false,
      showEmpty: false,
      showErrorBanner: true,
      showConnectionBanner: input.isOffline,
    };
  }

  // 3. Initial fetch completed cleanly:
  //    Show "No briefs submitted yet" ONLY when hasCompletedInitialFetch === true && visibleCount === 0.
  return {
    showLoading: false,
    showEmpty: input.hasCompletedInitialFetch && input.visibleCount === 0,
    showErrorBanner: false,
    showConnectionBanner: input.isOffline || input.realtimeUnavailable || hasFetchError,
  };
}

export function isPortalPagePath(pathname: string): boolean {
  return /(^|\/)(?:brief(?:\.html)?|your-order)\/?$/i.test(String(pathname || '').trim());
}

export function getOAuthRedirectUrl(origin: string): string {
  const cleanOrigin = String(origin || '').trim().replace(/\/+$/, '');
  return `${cleanOrigin}/brief.html`;
}

export interface OAuthCallbackErrorDetails {
  error: string;
  errorCode: string;
  errorDescription: string;
}

export function extractOAuthCallbackErrorFromUrl(href: string): OAuthCallbackErrorDetails | null {
  try {
    const parsed = new URL(href);
    const hashParams = new URLSearchParams(parsed.hash ? parsed.hash.replace(/^#/, '') : '');
    const getParam = (key: string): string =>
      (parsed.searchParams.get(key) || hashParams.get(key) || '').trim();

    const error = getParam('error');
    const errorCode = getParam('error_code');
    const errorDescription = getParam('error_description');
    if (!error && !errorCode && !errorDescription) {
      return null;
    }
    return {
      error,
      errorCode,
      errorDescription,
    };
  } catch {
    return null;
  }
}

export function formatOAuthCallbackErrorMessage(
  details: Partial<OAuthCallbackErrorDetails>,
  actionLabel = 'complete social sign-in'
): string {
  const errorLower = String(details.error || '').trim().toLowerCase();
  const codeLower = String(details.errorCode || '').trim().toLowerCase();
  const descRaw = String(details.errorDescription || '').trim();
  const descLower = descRaw.toLowerCase();

  if (
    errorLower === 'invalid_scope_error' ||
    errorLower === 'openid_insufficient_scope_error' ||
    codeLower === 'invalid_scope_error' ||
    descLower.includes('invalid_scope_error') ||
    descLower.includes('openid_insufficient_scope_error') ||
    descLower.includes('requested permission scope is not valid') ||
    descLower.includes('insufficient_scope')
  ) {
    return 'LinkedIn OpenID sign-in is not yet enabled in the LinkedIn app configuration (invalid OpenID scope). Please sign in with Google or Email & Code in the meantime.';
  }

  if (errorLower === 'access_denied' || codeLower === 'access_denied') {
    return 'Social sign-in was cancelled before completion. Please try again or sign in with Email & Code.';
  }

  if (
    codeLower === 'flow_state_not_found' ||
    codeLower === 'flow_state_expired' ||
    codeLower === 'bad_code_verifier' ||
    descLower.includes('flow_state_not_found') ||
    descLower.includes('code verifier')
  ) {
    return 'Your social sign-in session expired or could not be verified across tabs. Please try signing in again in the same browser tab.';
  }

  if (descLower.includes('redirect_uri') || descLower.includes('redirect url')) {
    return 'Social sign-in redirect URL did not match the authorized callback configuration. Please try again or use Email & Code.';
  }

  if (descRaw && descRaw.length <= 220) {
    return `Social sign-in could not complete: ${descRaw}`;
  }

  return `Could not ${actionLabel}. Please try again or sign in with Email & Code.`;
}


