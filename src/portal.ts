import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase, requireSupabase, getSupabaseProjectHost, resolveOAuthAuthorizationUrl } from './supabase';
import type { Json, Tables } from './supabase.types';
import {
  SUPABASE_BUCKETS,
  createPrivateDownloadUrl,
  resolveStorageLocation,
  uploadPrivateFile,
} from './supabaseStorage';
import {
  addMessage,
  addClientReferenceFiles,
  archiveClientBrief,
  createBrief,
  insertOrderEvent,
  listMessages,
  markAllNotificationsReadForUser,
  markMessageClientRead,
  markNotificationRead,
  requestClientRevision,
  acceptLatestDelivery,
  submitClientReview,
  updateClientBriefDetails,
  subscribeClientBriefs,
  subscribeDeliverables,
  subscribeMessages,
  subscribeNotifications,
  type SupabaseBrief,
} from './supabaseWorkflow';
import {
  formatCompactMessageNotification,
  getNotificationMeta,
  isIncomingChatMessage,
  isIncomingMessageNotification,
  toTimestampMillis,
  type BriefWorkflowStatus,
  type NotificationRecord,
  type NotificationType,
  type PortalTimestamp,
} from './notificationService';
import { incomingMessageSound } from './notificationSound';
import {
  applyTurnaroundBadgeElement,
  bindSharedBriefOrderFields,
  buildSupabaseBriefInsertPayload,
  formatBriefSummaryWithSpecs,
  isActiveTurnaroundOrderStatus,
  normalizeArtworkComplexity,
  parsePositiveWholeNumber,
  refreshLiveTurnaroundTimers,
  resolveBriefDeliveryTime,
  resolveBriefNumberOfRevisions,
  resolveBriefOrderNumber,
  validateArtworkComplexityInput,
  validateNumberOfItemsInput,
  type ArtworkComplexityLevel,
} from './briefFormShared';
import { showToastNotification } from './toastNotification';
import { sendBriefReceivedEmail } from './emailjsService';
import {
  canDownloadFinalFiles,
  computeRevisionAllowance,
  describeSupabaseActionError,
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
  isValidExternalHttpsUrl,
  isVerifiedClientIdentity,
  normalizeWorkflowStatus,
  resolveBriefsPanelViewState,
  resolvePaymentBadgeState,
  resolveProofPreviewUrl,
  resolveQuotedPrice,
  sanitizeRevisionNote,
  stripSensitiveInternalFields,
  validateClientUploadFile,
  type ChatAttachmentItem,
  type ChatReadReceipts,
  type RealtimeSubscriptionStatus,
} from './clientWorkflow';
import { evaluateFinalFilesAccess, type VerifiedDeliverableFileDescriptor } from './backendVerification';

// ============================================================================
// 1. SUPABASE AUTH & CLIENT PORTAL SETUP
// ============================================================================
incomingMessageSound.bindAutoplayUnlock();

type Unsubscribe = () => void;
let isPageUnloading = false;
let hasPageBeenHidden = false;
let oauthNavigationWatchdog: number | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    isPageUnloading = true;
  });
  window.addEventListener('pagehide', () => {
    isPageUnloading = true;
    hasPageBeenHidden = true;
    if (oauthNavigationWatchdog !== null) {
      window.clearTimeout(oauthNavigationWatchdog);
      oauthNavigationWatchdog = null;
    }
  });
  window.addEventListener('pageshow', () => {
    isPageUnloading = false;
    if (hasPageBeenHidden) {
      hasPageBeenHidden = false;
      recoverAbandonedClientOAuthFlowOnPageReturn();
    }
  });
}

export interface PortalUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  email_confirmed_at: string | null;
  raw: SupabaseUser;
}

function mapSupabaseUser(user: SupabaseUser | null | undefined): PortalUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const givenName = typeof meta.given_name === 'string' ? meta.given_name.trim() : '';
  const familyName = typeof meta.family_name === 'string' ? meta.family_name.trim() : '';
  const combinedGivenFamily = [givenName, familyName].filter(Boolean).join(' ').trim();
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    combinedGivenFamily ||
    (typeof meta.user_name === 'string' && meta.user_name.trim()) ||
    null;
  const photoURL =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    null;
  const resolvedEmail =
    (typeof user.email === 'string' && user.email.trim()) ||
    (typeof meta.email === 'string' && meta.email.trim()) ||
    null;
  const emailConfirmedAt =
    user.email_confirmed_at ||
    ((user as { confirmed_at?: string | null }).confirmed_at ?? null);
  const emailVerified = Boolean(
    emailConfirmedAt || meta.email_verified === true || meta.email_verified === 'true'
  );
  return {
    id: user.id,
    uid: user.id,
    email: resolvedEmail,
    displayName,
    photoURL,
    emailVerified,
    email_confirmed_at: emailConfirmedAt,
    raw: user,
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function logPortalError(operationType: OperationType, contextPath: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    'Supabase Portal Error:',
    JSON.stringify({ operationType, path: contextPath, error: message, userId: currentUser?.uid ?? null })
  );
}

// ============================================================================
// 2. DATA MODELS & EXACT WORKFLOW STATUSES
// ============================================================================
export type BriefStatus =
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

export const WORKFLOW_STATUSES: BriefStatus[] = [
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
];

export interface PortalChatAttachment extends ChatAttachmentItem {
  storagePath?: string;
  bucket?: string;
}

export interface BriefRecord {
  id: string;
  orderNumber: string;
  clientUid: string;
  clientName: string;
  clientEmail: string;
  title: string;
  description: string;
  serviceCategory: string;
  printMethod: string;
  specs: string;
  numberOfItems?: number | null;
  artworkComplexity?: ArtworkComplexityLevel | '';
  deliveryTime: string;
  numberOfRevisions: string;
  revisionsUsed: number;
  quotedPrice: number | null;
  currency: string;
  paymentLink: string;
  paymentInstructions: string;
  paid: boolean;
  paymentVerified: boolean;
  paymentStatus: string;
  proofApproved: boolean;
  acceptanceStatus: string;
  proofApprovedAt?: PortalTimestamp;
  proofUrl: string;
  proofImageUrl: string;
  finalFileUrl: string;
  finalFilesUrl: string;
  revisionFeedback: string;
  revisionNote: string;
  status: BriefStatus;
  lastUpdateSummary: string;
  createdAt: PortalTimestamp;
  startedAt: PortalTimestamp;
  updatedAt: PortalTimestamp;
  clientDeletedAt: PortalTimestamp;
  referenceFiles: BriefFileRecord[];
  rawBriefData: Record<string, unknown>;
  rawSupabaseRow: SupabaseBrief;
}

export interface BriefFileRecord {
  id: string;
  briefId: string;
  clientUid: string;
  uploadedByUid: string;
  uploadedByRole: 'client' | 'admin';
  category: 'reference' | 'proof_preview' | 'deliverable';
  name: string;
  sizeBytes: number;
  contentType: string;
  storagePath?: string;
  bucket?: string;
  downloadUrl: string;
  downloadEndpoint?: string;
  createdAt: PortalTimestamp;
}

export interface BriefMessageRecord {
  id: string;
  briefId: string;
  clientUid: string;
  clientEmail?: string;
  senderUid: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'admin';
  kind: 'message' | 'revision_request' | 'delivery_note' | 'status_update';
  text: string;
  content: string;
  attachmentName: string;
  attachmentUrl: string;
  attachments: PortalChatAttachment[];
  readReceipts: ChatReadReceipts;
  createdAt: PortalTimestamp;
  updatedAt?: PortalTimestamp;
}

// ============================================================================
// 3. EXACT STATUS STYLING (Neutral, Subtle, Red, Blue, Distinct, Green)
// ============================================================================
export function getStatusAppearance(status: BriefStatus): {
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'Brief Submitted':
      return {
        badgeClass: 'bg-[#e4fef1] border-[#a7dfc0] text-[#0b7a4b]',
        dotClass: 'bg-[#17b978]',
      };
    case 'Brief Reviewed':
    case 'Quote Ready':
      return {
        badgeClass: 'bg-[#e4fef1] border-[#b9e6cc] text-[#0e633d]',
        dotClass: 'bg-[#2cd48b]',
      };
    case 'Payment Pending':
      return {
        badgeClass: 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c] font-semibold',
        dotClass: 'bg-[#f97316]',
      };
    case 'Order In Progress':
      return {
        badgeClass: 'bg-[#f0f9ff] border-[#bae6fd] text-[#0369a1] font-semibold',
        dotClass: 'bg-[#0ea5e9]',
      };
    case 'Ready for Review':
    case 'Order Delivered':
      return {
        badgeClass: 'bg-[#fefce8] border-[#fde047] text-[#854d0e] font-bold shadow-xs',
        dotClass: 'bg-[#eab308]',
      };
    case 'Revision':
      return {
        badgeClass: 'bg-[#faf5ff] border-[#e9d5ff] text-[#7e22ce] font-semibold',
        dotClass: 'bg-[#a855f7]',
      };
    case 'Files Delivered':
    case 'Order Completed':
      return {
        badgeClass: 'bg-[#e4fef1] border-[#86d5ab] text-[#0f603d] font-bold',
        dotClass: 'bg-[#17b978]',
      };
  }
}

export function getBriefCardStatusLabel(status: BriefStatus): string {
  switch (status) {
    case 'Brief Submitted':
      return 'Brief Received';
    case 'Brief Reviewed':
      return 'Brief Under Review';
    case 'Quote Ready':
      return 'Quote Ready';
    case 'Payment Pending':
      return 'Payment Pending';
    case 'Order In Progress':
      return 'Order In Progress';
    case 'Ready for Review':
      return 'Ready for Review';
    case 'Order Delivered':
      return 'Delivered';
    case 'Files Delivered':
      return 'Files Delivered';
    case 'Revision':
      return 'Revision Requested';
    case 'Order Completed':
      return 'Completed';
  }
}

// ============================================================================
// 4. HELPERS (Formatting, Sanitization, ID Generation)
// ============================================================================

function generateSafeId(prefix: string): string {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(9)))
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 16);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function deriveTitleFromDescription(rawTitle: string, description: string): string {
  const cleanedTitle = rawTitle.trim();
  if (cleanedTitle.length >= 3) {
    return cleanedTitle.slice(0, 160);
  }
  const firstLine = description
    .trim()
    .split(/[\r\n]+/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  if (firstLine.length <= 72 && firstLine.length >= 3) {
    return firstLine;
  }
  const truncated = firstLine.slice(0, 68).trim();
  return truncated.length >= 3 ? `${truncated}...` : 'Custom Print Production Brief';
}

export function formatRelativeOrDate(ts: PortalTimestamp): string {
  const millis = toTimestampMillis(ts);
  if (!millis) return 'Just now';
  const date = new Date(millis);
  const diffSec = Math.floor((Date.now() - millis) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) {
    const mins = Math.max(1, Math.floor(diffSec / 60));
    return `${mins}m ago`;
  }
  if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    return `${hrs}h ago`;
  }
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatFullTimestamp(ts: PortalTimestamp): string {
  const millis = toTimestampMillis(ts);
  if (!millis) return 'Just now';
  const date = new Date(millis);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  const kb = Math.max(1, Math.round((bytes || 0) / 1024));
  return kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

function isValidPaymentUrl(value: string): boolean {
  return isValidExternalHttpsUrl(value);
}

function normalizeBriefStatus(status: unknown): BriefStatus {
  return normalizeWorkflowStatus(status);
}

function resolveOrderClientEmail(
  brief: Pick<BriefRecord, 'clientEmail'> | null | undefined,
  user: { email?: string | null } | null | undefined
): string {
  return (brief?.clientEmail || user?.email || '').trim().toLowerCase().slice(0, 180);
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

async function resolveSignedUrlForStoragePath(
  storagePath: string,
  defaultBucket: string,
  expiresIn = 300
): Promise<string> {
  const trimmed = (storagePath || '').trim();
  if (!trimmed) return '';
  if (isValidExternalHttpsUrl(trimmed)) return trimmed;
  const cacheKey = `${defaultBucket}::${trimmed}`;
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 10_000) {
    return cached.url;
  }
  const { bucket, path } = resolveStorageLocation(trimmed, defaultBucket);
  if (!path) return '';
  const signedUrl = await createPrivateDownloadUrl(bucket, path, expiresIn);
  signedUrlCache.set(cacheKey, {
    url: signedUrl,
    expiresAt: Date.now() + Math.max(30, expiresIn - 30) * 1000,
  });
  return signedUrl;
}

async function uploadFileToPortalStorage(
  file: File,
  clientUid: string,
  briefId: string,
  category: 'reference' | 'deliverable'
): Promise<{ bucket: string; objectPath: string; storagePath: string; sizeBytes: number; contentType: string }> {
  const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const bucket = category === 'deliverable' ? SUPABASE_BUCKETS.deliverables : SUPABASE_BUCKETS.references;
  const objectPath = `${clientUid}/${briefId}/${Date.now()}_${safeFilename}`;
  const uploaded = await uploadPrivateFile(bucket, objectPath, file);
  return {
    bucket: uploaded.bucket,
    objectPath: uploaded.path,
    storagePath: `${uploaded.bucket}/${uploaded.path}`,
    sizeBytes: uploaded.sizeBytes,
    contentType: uploaded.contentType,
  };
}

// ============================================================================
// 5. GLOBAL AUTH STATE & HEADER NAVIGATION UPDATER
// ============================================================================
let currentUser: PortalUser | null = null;
let authReady = false;
const authListeners: Array<(user: PortalUser | null) => void> = [];

function notifyAuthListeners(): void {
  authListeners.forEach((cb) => cb(currentUser));
}

export function onPortalAuthChange(cb: (user: PortalUser | null) => void): void {
  authListeners.push(cb);
  if (authReady) {
    cb(currentUser);
  }
}

export interface AuthActionDiagnostics {
  stage: 'send_otp' | 'verify_otp' | 'oauth';
  attemptTimestamp: string;
  sendRequestCount: number;
  multipleSendRequests: boolean;
  code: string | null;
  status: number | null;
  message: string | null;
}

export interface OtpDiagnosticEntry {
  stage: 'send_otp' | 'verify_otp';
  outcome:
    | 'requesting'
    | 'sent'
    | 'verified'
    | 'failed'
    | 'duplicate_blocked'
    | 'validation_rejected'
    | 'email_mismatch';
  supabaseHost: string;
  maskedEmail: string;
  options: {
    shouldCreateUser: boolean;
    hasRedirectOption: boolean;
  } | null;
  verificationType: 'email' | null;
  emailMatchesSendRequest: boolean | null;
  tokenIsString: boolean | null;
  tokenLength: number | null;
  preservesLeadingZeros: boolean | null;
  requestTimestamp: string;
  sendRequestCount: number;
  verifyRequestCount: number;
  duplicateSendDetected: boolean;
  duplicateVerifyDetected: boolean;
  errorCode: string | null;
  httpStatus: number | null;
  responseMessage: string | null;
}

const CLIENT_OAUTH_FLOW_LOCK_KEY = 'pra-client-oauth-flow-lock-v1';
const CLIENT_OAUTH_FLOW_OWNER_KEY = 'pra-client-oauth-flow-owner-v1';
const CLIENT_OAUTH_FLOW_LOCK_TTL_MS = 5 * 60 * 1000;

type ClientOAuthFlowLock = { owner?: unknown; expiresAt?: unknown };
let currentOAuthFlowOwner: string | null = null;
let isStartingOAuthSignIn = false;

function hasOAuthCallbackParams(rawUrl: string): boolean {
  try {
    const callbackUrl = new URL(rawUrl);
    const hashParams = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
    return (
      callbackUrl.searchParams.has('code') ||
      callbackUrl.searchParams.has('error') ||
      callbackUrl.searchParams.has('error_code') ||
      hashParams.has('code') ||
      hashParams.has('error') ||
      hashParams.has('error_code')
    );
  } catch {
    return false;
  }
}

const WAS_INITIAL_OAUTH_CALLBACK =
  typeof window !== 'undefined' ? hasOAuthCallbackParams(window.location.href) : false;

function clearClientOAuthFlowLockAfterCallback(): void {
  if (typeof window === 'undefined') return;
  try {
    const isOAuthCallback =
      WAS_INITIAL_OAUTH_CALLBACK || hasOAuthCallbackParams(window.location.href);
    if (!isOAuthCallback) return;

    const owner = window.sessionStorage.getItem(CLIENT_OAUTH_FLOW_OWNER_KEY);
    if (owner) {
      const rawLock = window.localStorage.getItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
      if (rawLock) {
        const lock = JSON.parse(rawLock) as ClientOAuthFlowLock;
        if (lock.owner === owner) {
          window.localStorage.removeItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
        }
      }
      window.sessionStorage.removeItem(CLIENT_OAUTH_FLOW_OWNER_KEY);
    }
  } catch {
    // Storage may be unavailable in privacy-restricted browser contexts.
  }
}

function beginClientOAuthFlow(): boolean {
  if (isStartingOAuthSignIn) return false;
  const owner = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

  if (typeof window !== 'undefined') {
    try {
      const rawLock = window.localStorage.getItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
      if (rawLock) {
        let existing: ClientOAuthFlowLock | null = null;
        try {
          existing = JSON.parse(rawLock) as ClientOAuthFlowLock;
        } catch {
          existing = null;
        }
        const expiresAt = Number(existing?.expiresAt);
        if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
          return false;
        }
        window.localStorage.removeItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
      }

      window.localStorage.setItem(
        CLIENT_OAUTH_FLOW_LOCK_KEY,
        JSON.stringify({ owner, expiresAt: Date.now() + CLIENT_OAUTH_FLOW_LOCK_TTL_MS })
      );
      const storedLock = JSON.parse(
        window.localStorage.getItem(CLIENT_OAUTH_FLOW_LOCK_KEY) || '{}'
      ) as ClientOAuthFlowLock;
      if (storedLock.owner !== owner) return false;

      try {
        window.sessionStorage.setItem(CLIENT_OAUTH_FLOW_OWNER_KEY, owner);
      } catch {
        // Keep the cross-tab lock when localStorage works, even if sessionStorage is blocked.
      }
    } catch {
      // Fall back to the in-page guard when browser storage is unavailable.
    }
  }

  currentOAuthFlowOwner = owner;
  isStartingOAuthSignIn = true;
  return true;
}

function releaseClientOAuthFlow(): void {
  const owner = currentOAuthFlowOwner;
  if (typeof window !== 'undefined' && owner) {
    try {
      const rawLock = window.localStorage.getItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
      if (rawLock) {
        const lock = JSON.parse(rawLock) as ClientOAuthFlowLock;
        if (lock.owner === owner) {
          window.localStorage.removeItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
        }
      }
      if (window.sessionStorage.getItem(CLIENT_OAUTH_FLOW_OWNER_KEY) === owner) {
        window.sessionStorage.removeItem(CLIENT_OAUTH_FLOW_OWNER_KEY);
      }
    } catch {
      // Storage cleanup is best-effort; the lock expires automatically.
    }
  }
  currentOAuthFlowOwner = null;
  isStartingOAuthSignIn = false;
}

/**
 * If location.assign does not actually leave this document, release the lock
 * so the user can retry. A real pagehide cancels this watchdog and preserves
 * the PKCE lock until the OAuth callback completes.
 */
function startClientOAuthNavigationWatchdog(): void {
  if (typeof window === 'undefined') return;
  if (oauthNavigationWatchdog !== null) {
    window.clearTimeout(oauthNavigationWatchdog);
  }
  oauthNavigationWatchdog = window.setTimeout(() => {
    oauthNavigationWatchdog = null;
    if (isPageUnloading) return;
    releaseClientOAuthFlow();
    lastAuthNotice = 'Social sign-in did not open. Please try again.';
    pendingOAuthCallbackError = lastAuthNotice;
    portalOAuthNoticeRenderer?.();
  }, 15_000);
}

/**
 * Recover a lock owned by this tab when the browser returns to the app without
 * an OAuth callback (for example, after the authorization navigation fails or
 * the user presses Back). A real callback keeps the lock until Supabase finishes
 * the PKCE exchange in initialize(). Locks owned by other tabs stay untouched.
 */
function recoverAbandonedClientOAuthFlowOnPageReturn(): void {
  if (typeof window === 'undefined') return;
  try {
    const callbackUrl = new URL(window.location.href);
    const hashParams = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
    const isOAuthCallback =
      callbackUrl.searchParams.has('code') ||
      callbackUrl.searchParams.has('error') ||
      callbackUrl.searchParams.has('error_code') ||
      hashParams.has('code') ||
      hashParams.has('error') ||
      hashParams.has('error_code');
    if (isOAuthCallback) return;

    const owner = window.sessionStorage.getItem(CLIENT_OAUTH_FLOW_OWNER_KEY);
    if (!owner) return;

    const rawLock = window.localStorage.getItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
    if (!rawLock) return;
    const lock = JSON.parse(rawLock) as ClientOAuthFlowLock;
    if (lock.owner !== owner) return;

    window.localStorage.removeItem(CLIENT_OAUTH_FLOW_LOCK_KEY);
    window.sessionStorage.removeItem(CLIENT_OAUTH_FLOW_OWNER_KEY);
    currentOAuthFlowOwner = null;
    isStartingOAuthSignIn = false;
  } catch {
    // Recovery is best-effort; the lock still expires automatically.
  }
}

// Also recover after a full reload on the original tab, where pageshow cannot
// retain the prior document's in-memory pagehide flag.
recoverAbandonedClientOAuthFlowOnPageReturn();

let lastAuthNotice: string | null = null;
let pendingOAuthCallbackError: string | null =
  typeof window !== 'undefined'
    ? (() => {
        const oauthErr = extractOAuthCallbackErrorFromUrl(window.location.href);
        if (!oauthErr) return null;
        const msg = formatOAuthCallbackErrorMessage(oauthErr);
        try {
          const cleanedUrl = new URL(window.location.href);
          ['error', 'error_code', 'error_description'].forEach((param) => {
            cleanedUrl.searchParams.delete(param);
          });
          if (cleanedUrl.hash && /(?:^|[&#])(error|error_code|error_description)=/i.test(cleanedUrl.hash)) {
            const hashParams = new URLSearchParams(cleanedUrl.hash.replace(/^#/, ''));
            ['error', 'error_code', 'error_description'].forEach((param) => hashParams.delete(param));
            const nextHash = hashParams.toString();
            cleanedUrl.hash = nextHash ? `#${nextHash}` : '';
          }
          window.history.replaceState(window.history.state, '', cleanedUrl.toString());
        } catch {
          // Ignore URL cleanup errors
        }
        return msg;
      })()
    : null;
if (pendingOAuthCallbackError) {
  lastAuthNotice = pendingOAuthCallbackError;
}
let portalOAuthNoticeRenderer: (() => void) | null = null;
let lastAuthDiagnostics: AuthActionDiagnostics | null = null;
let otpSendRequestCount = 0;
let otpVerifyRequestCount = 0;
let otpSendTargetEmail = '';
let isSendingEmailOtp = false;
let isVerifyingEmailOtp = false;
const otpDiagnosticHistory: OtpDiagnosticEntry[] = [];

export function getLastAuthNotice(): string | null {
  return lastAuthNotice;
}

export function getLastAuthDiagnostics(): AuthActionDiagnostics | null {
  return lastAuthDiagnostics ? { ...lastAuthDiagnostics } : null;
}

export function getOtpDiagnosticHistory(): OtpDiagnosticEntry[] {
  return otpDiagnosticHistory.map((entry) => ({
    ...entry,
    options: entry.options ? { ...entry.options } : null,
  }));
}

export function maskEmailForDiagnostics(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0 || atIndex === clean.length - 1) {
    return '(invalid-email)';
  }
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  if (local.length === 1) {
    return `*@${domain}`;
  }
  if (local.length === 2) {
    return `${local[0]}*@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

function sanitizeOtpDiagnosticMessage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\b(?:sb_secret_|sb_publishable_|sbp_)[A-Za-z0-9_-]+\b/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\b\d{6,}\b/g, '[REDACTED_CODE]')
    .slice(0, 200);
}

function logSafeOtpDiagnostic(entry: OtpDiagnosticEntry): OtpDiagnosticEntry {
  const safeEntry: OtpDiagnosticEntry = {
    ...entry,
    options: entry.options ? { ...entry.options } : null,
    responseMessage: sanitizeOtpDiagnosticMessage(entry.responseMessage),
  };
  otpDiagnosticHistory.push(safeEntry);
  if (otpDiagnosticHistory.length > 25) {
    otpDiagnosticHistory.shift();
  }
  if (
    safeEntry.outcome === 'failed' ||
    safeEntry.outcome === 'duplicate_blocked' ||
    safeEntry.outcome === 'email_mismatch'
  ) {
    console.warn('[PRA Auth OTP Diagnostic]', safeEntry);
  } else {
    console.info('[PRA Auth OTP Diagnostic]', safeEntry);
  }
  return safeEntry;
}

function recordAuthDiagnostics(
  stage: AuthActionDiagnostics['stage'],
  error: unknown
): AuthActionDiagnostics {
  const details = extractSupabaseErrorDetails(error);
  const diagnostics: AuthActionDiagnostics = {
    stage,
    attemptTimestamp: new Date().toISOString(),
    sendRequestCount: otpSendRequestCount,
    multipleSendRequests: otpSendRequestCount > 1,
    code: details.code || null,
    status: details.status,
    message: sanitizeOtpDiagnosticMessage(details.message),
  };
  lastAuthDiagnostics = diagnostics;
  return diagnostics;
}

export async function triggerGoogleSignIn(): Promise<PortalUser | null> {
  if (!beginClientOAuthFlow()) {
    lastAuthNotice = 'A Google sign-in is already in progress in this browser. Finish that attempt or return to this tab before starting another.';
    pendingOAuthCallbackError = lastAuthNotice;
    portalOAuthNoticeRenderer?.();
    return null;
  }
  let navigationStarted = false;
  lastAuthNotice = null;
  pendingOAuthCallbackError = null;
  lastAuthDiagnostics = null;
  try {
    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getOAuthRedirectUrl(window.location.origin),
        queryParams: { prompt: 'select_account' },
        // Create and persist the PKCE verifier, but let this app navigate via
        // its same-origin Cloudflare proxy instead of the Supabase host.
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
    if (!data?.url) {
      throw new Error('Google sign-in URL could not be created.');
    }
    const authorizationUrl = resolveOAuthAuthorizationUrl(
      data.url,
      window.location.origin,
      window.location.hostname
    );
    window.location.assign(authorizationUrl);
    navigationStarted = true;
    startClientOAuthNavigationWatchdog();
    return currentUser;
  } catch (err) {
    const diagnostics = recordAuthDiagnostics('oauth', err);
    console.warn('Google Sign-In could not complete:', diagnostics);
    lastAuthNotice = describeSupabaseActionError(err, 'sign in with Google');
    pendingOAuthCallbackError = lastAuthNotice;
    portalOAuthNoticeRenderer?.();
    return null;
  } finally {
    // Keep the lock while the browser is at Google so another tab/click cannot
    // overwrite this PKCE verifier. The callback releases it on the return trip.
    if (!navigationStarted) releaseClientOAuthFlow();
  }
}

export async function triggerLinkedInSignIn(): Promise<PortalUser | null> {
  if (!beginClientOAuthFlow()) {
    lastAuthNotice = 'A social sign-in is already in progress in this browser. Finish that attempt before starting another.';
    pendingOAuthCallbackError = lastAuthNotice;
    portalOAuthNoticeRenderer?.();
    return null;
  }
  let navigationStarted = false;
  lastAuthNotice = null;
  pendingOAuthCallbackError = null;
  lastAuthDiagnostics = null;
  try {
    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'linkedin_oidc',
      options: {
        // LinkedIn's OIDC app only accepts the OpenID Connect scopes.
        // Request them explicitly so legacy LinkedIn permissions are not used.
        scopes: 'openid profile email',
        redirectTo: getOAuthRedirectUrl(window.location.origin),
        // Create and persist the PKCE verifier, but let this app navigate via
        // its same-origin Cloudflare proxy instead of the Supabase host.
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
    if (!data?.url) {
      throw new Error('LinkedIn sign-in URL could not be created.');
    }
    const authorizationUrl = resolveOAuthAuthorizationUrl(
      data.url,
      window.location.origin,
      window.location.hostname
    );
    window.location.assign(authorizationUrl);
    navigationStarted = true;
    startClientOAuthNavigationWatchdog();
    return currentUser;
  } catch (err) {
    const diagnostics = recordAuthDiagnostics('oauth', err);
    console.warn('LinkedIn Sign-In could not complete:', diagnostics);
    lastAuthNotice = describeSupabaseActionError(err, 'sign in with LinkedIn');
    pendingOAuthCallbackError = lastAuthNotice;
    portalOAuthNoticeRenderer?.();
    return null;
  } finally {
    // All OAuth providers share one PKCE verifier in this client instance.
    // Keep the lock while navigating and release it only on callback or failure.
    if (!navigationStarted) releaseClientOAuthFlow();
  }
}

export async function sendEmailOtp(email: string): Promise<boolean> {
  const cleanEmail = (email || '').trim().toLowerCase();
  const maskedEmail = maskEmailForDiagnostics(cleanEmail);
  const supabaseHost = getSupabaseProjectHost();
  const safeOptions = {
    shouldCreateUser: true,
    hasRedirectOption: false,
  };

  if (isSendingEmailOtp) {
    logSafeOtpDiagnostic({
      stage: 'send_otp',
      outcome: 'duplicate_blocked',
      supabaseHost,
      maskedEmail,
      options: safeOptions,
      verificationType: null,
      emailMatchesSendRequest: null,
      tokenIsString: null,
      tokenLength: null,
      preservesLeadingZeros: null,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: true,
      duplicateVerifyDetected: false,
      errorCode: 'duplicate_send_in_flight',
      httpStatus: null,
      responseMessage: 'Blocked concurrent sendEmailOtp call while request is already in flight',
    });
    return false;
  }
  lastAuthNotice = null;
  lastAuthDiagnostics = null;
  if (!cleanEmail || !cleanEmail.includes('@')) {
    lastAuthNotice = 'Please enter a valid email address.';
    logSafeOtpDiagnostic({
      stage: 'send_otp',
      outcome: 'validation_rejected',
      supabaseHost,
      maskedEmail,
      options: safeOptions,
      verificationType: null,
      emailMatchesSendRequest: null,
      tokenIsString: null,
      tokenLength: null,
      preservesLeadingZeros: null,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: false,
      duplicateVerifyDetected: false,
      errorCode: 'invalid_email',
      httpStatus: null,
      responseMessage: 'Invalid email address format before signInWithOtp',
    });
    return false;
  }

  isSendingEmailOtp = true;
  if (otpSendTargetEmail !== cleanEmail) {
    otpSendTargetEmail = cleanEmail;
    otpSendRequestCount = 0;
  }
  otpSendRequestCount += 1;
  otpVerifyRequestCount = 0;
  const duplicateSendDetected = otpSendRequestCount > 1;
  const requestTimestamp = new Date().toISOString();

  logSafeOtpDiagnostic({
    stage: 'send_otp',
    outcome: 'requesting',
    supabaseHost,
    maskedEmail,
    options: safeOptions,
    verificationType: null,
    emailMatchesSendRequest: null,
    tokenIsString: null,
    tokenLength: null,
    preservesLeadingZeros: null,
    requestTimestamp,
    sendRequestCount: otpSendRequestCount,
    verifyRequestCount: otpVerifyRequestCount,
    duplicateSendDetected,
    duplicateVerifyDetected: false,
    errorCode: null,
    httpStatus: null,
    responseMessage: 'Dispatching signInWithOtp request',
  });

  try {
    const client = requireSupabase();
    const { error } = await client.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
      },
    });
    if (error) throw error;
    logSafeOtpDiagnostic({
      stage: 'send_otp',
      outcome: 'sent',
      supabaseHost,
      maskedEmail,
      options: safeOptions,
      verificationType: null,
      emailMatchesSendRequest: true,
      tokenIsString: null,
      tokenLength: null,
      preservesLeadingZeros: null,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected,
      duplicateVerifyDetected: false,
      errorCode: null,
      httpStatus: 200,
      responseMessage: 'signInWithOtp accepted by Supabase Auth',
    });
    return true;
  } catch (err) {
    const diagnostics = recordAuthDiagnostics('send_otp', err);
    logSafeOtpDiagnostic({
      stage: 'send_otp',
      outcome: 'failed',
      supabaseHost,
      maskedEmail,
      options: safeOptions,
      verificationType: null,
      emailMatchesSendRequest: null,
      tokenIsString: null,
      tokenLength: null,
      preservesLeadingZeros: null,
      requestTimestamp: diagnostics.attemptTimestamp,
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected,
      duplicateVerifyDetected: false,
      errorCode: diagnostics.code,
      httpStatus: diagnostics.status,
      responseMessage: diagnostics.message,
    });
    const baseMsg = describeSupabaseActionError(err, 'send email OTP and code');
    const codeTag = [diagnostics.code, diagnostics.status ? `HTTP ${diagnostics.status}` : '']
      .filter(Boolean)
      .join(' / ');
    lastAuthNotice = codeTag ? `${baseMsg} [${codeTag}]` : baseMsg;
    return false;
  } finally {
    isSendingEmailOtp = false;
  }
}

export async function verifyEmailOtpCode(email: string, token: string): Promise<PortalUser | null> {
  const cleanEmail = (email || '').trim().toLowerCase();
  const maskedEmail = maskEmailForDiagnostics(cleanEmail);
  const supabaseHost = getSupabaseProjectHost();
  const cleanToken = String(token ?? '').replace(/\s+/g, '').trim();
  const tokenIsString = typeof cleanToken === 'string';
  const preservesLeadingZeros = tokenIsString && cleanToken.startsWith('0');
  const emailMatchesSendRequest = otpSendTargetEmail ? otpSendTargetEmail === cleanEmail : null;

  if (isVerifyingEmailOtp) {
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'duplicate_blocked',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: otpSendRequestCount > 1,
      duplicateVerifyDetected: true,
      errorCode: 'duplicate_verify_in_flight',
      httpStatus: null,
      responseMessage: 'Blocked concurrent verifyEmailOtpCode call while verification is already in flight',
    });
    return null;
  }
  lastAuthNotice = null;
  lastAuthDiagnostics = null;
  if (!cleanEmail || !cleanEmail.includes('@')) {
    lastAuthNotice = 'Please enter the email address you requested the code for.';
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'validation_rejected',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: otpSendRequestCount > 1,
      duplicateVerifyDetected: false,
      errorCode: 'invalid_email',
      httpStatus: null,
      responseMessage: 'Missing or invalid email before verifyOtp',
    });
    return null;
  }
  if (!/^\d{6}$/.test(cleanToken)) {
    lastAuthNotice = 'Please enter the 6-digit verification code from your email.';
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'validation_rejected',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: otpSendRequestCount > 1,
      duplicateVerifyDetected: false,
      errorCode: 'invalid_token_format',
      httpStatus: null,
      responseMessage: 'OTP input did not match 6 numeric digits',
    });
    return null;
  }
  if (emailMatchesSendRequest === false) {
    lastAuthNotice =
      'The email address does not match the email that requested the code. Please request a new 6-digit OTP for this email.';
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'email_mismatch',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest: false,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected: otpSendRequestCount > 1,
      duplicateVerifyDetected: false,
      errorCode: 'email_mismatch',
      httpStatus: null,
      responseMessage: 'Verification email differs from last OTP send target email',
    });
    return null;
  }

  isVerifyingEmailOtp = true;
  otpVerifyRequestCount += 1;
  const duplicateVerifyDetected = otpVerifyRequestCount > 1;
  const duplicateSendDetected = otpSendRequestCount > 1;
  const requestTimestamp = new Date().toISOString();

  logSafeOtpDiagnostic({
    stage: 'verify_otp',
    outcome: 'requesting',
    supabaseHost,
    maskedEmail,
    options: null,
    verificationType: 'email',
    emailMatchesSendRequest,
    tokenIsString,
    tokenLength: cleanToken.length,
    preservesLeadingZeros,
    requestTimestamp,
    sendRequestCount: otpSendRequestCount,
    verifyRequestCount: otpVerifyRequestCount,
    duplicateSendDetected,
    duplicateVerifyDetected,
    errorCode: null,
    httpStatus: null,
    responseMessage: 'Dispatching verifyOtp request with string 6-digit email token',
  });

  try {
    const client = requireSupabase();
    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'email',
    });
    if (error) throw error;
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'verified',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: new Date().toISOString(),
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected,
      duplicateVerifyDetected,
      errorCode: null,
      httpStatus: 200,
      responseMessage: data?.session ? 'OTP verified and authenticated session created' : 'OTP verified',
    });
    otpSendRequestCount = 0;
    otpVerifyRequestCount = 0;
    otpSendTargetEmail = '';
    if (data?.user) {
      applyPortalAuthState(data.user);
      return currentUser;
    }
    return currentUser;
  } catch (err) {
    const diagnostics = recordAuthDiagnostics('verify_otp', err);
    logSafeOtpDiagnostic({
      stage: 'verify_otp',
      outcome: 'failed',
      supabaseHost,
      maskedEmail,
      options: null,
      verificationType: 'email',
      emailMatchesSendRequest,
      tokenIsString,
      tokenLength: cleanToken.length,
      preservesLeadingZeros,
      requestTimestamp: diagnostics.attemptTimestamp,
      sendRequestCount: otpSendRequestCount,
      verifyRequestCount: otpVerifyRequestCount,
      duplicateSendDetected,
      duplicateVerifyDetected,
      errorCode: diagnostics.code,
      httpStatus: diagnostics.status,
      responseMessage: diagnostics.message,
    });
    let message = describeSupabaseActionError(err, 'verify email code');
    if (
      diagnostics.code === 'otp_expired' ||
      diagnostics.code === 'bad_otp' ||
      diagnostics.multipleSendRequests
    ) {
      message += ` A new code has been sent. Please use the 6-digit code from the MOST RECENT email, as older codes expire instantly.`;
    }
    const codeTag = [diagnostics.code, diagnostics.status ? `HTTP ${diagnostics.status}` : '']
      .filter(Boolean)
      .join(' / ');
    lastAuthNotice = codeTag ? `${message} [${codeTag}]` : message;
    return null;
  } finally {
    isVerifyingEmailOtp = false;
  }
}

export function showAuthModal(): void {
  let modal = document.getElementById('studioAuthModal');
  if (modal) {
    const existingNotice = modal.querySelector('#studioAuthModalNotice');
    if (existingNotice) {
      existingNotice.textContent = '';
      existingNotice.classList.add('hidden');
    }
    modal.classList.remove('hidden');
    return;
  }

  let pendingOtpEmail = '';

  modal = document.createElement('div');
  modal.id = 'studioAuthModal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'studioAuthModalTitle');
  modal.className = 'fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-[#e4fef1] backdrop-blur-sm animate-fadeIn';
  modal.innerHTML = `
    <div class="relative w-full max-w-[36.5rem] max-h-[92dvh] overflow-y-auto overscroll-contain bg-white border border-[#d4e6dc] rounded-3xl p-4 sm:p-6 lg:p-8 shadow-2xl space-y-4 sm:space-y-5 text-[#0f3325]">
      <div class="flex items-center justify-between gap-3 pb-4 border-b border-[#e3efe8]">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-10 h-10 rounded-2xl bg-[#e4fef1] border border-[#a7dfc0] flex items-center justify-center text-[#0b7a4b] shrink-0">
            <i class="fa-solid fa-lock text-sm"></i>
          </div>
          <div class="min-w-0">
            <h3 id="studioAuthModalTitle" class="font-display text-lg sm:text-xl font-bold leading-tight"><span class="text-[#111111]">Sign in to</span> <span class="text-[#15803D]">Press Ready Art</span></h3>
            <p class="mt-0.5 font-sans font-normal text-[15px] leading-relaxed text-[#4B5563]">Passwordless sign-in for orders, briefs &amp; live chat</p>
          </div>
        </div>
        <button type="button" id="closeStudioAuthModal" class="w-11 h-11 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#0f3325] flex items-center justify-center cursor-pointer transition-colors" aria-label="Close">
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <!-- (1) Top: Passwordless Email Login ('Send Email OTP & Code') + Inline 6-digit OTP -->
      <div class="space-y-3">
        <form id="modalEmailOtpForm" class="space-y-2.5">
          <div>
            <div class="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <label for="modalEmailOtpEmail" class="text-xs sm:text-sm font-bold text-[#0f3325]">Email address</label>
              <span class="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-bold text-[#0b7a4b] whitespace-nowrap">
                <i class="fa-solid fa-shield-halved text-[10px] sm:text-[11px]" aria-hidden="true"></i>
                <span>Private &amp; Secure Sign-In</span>
              </span>
            </div>
            <div class="relative">
              <i class="fa-regular fa-envelope absolute left-3.5 top-1/2 -translate-y-1/2 text-[#567365] text-xs pointer-events-none" aria-hidden="true"></i>
              <input type="email" id="modalEmailOtpEmail" required autocomplete="email" placeholder="name@company.com" class="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-[#b9d7c7] text-[#0f3325] text-xs sm:text-sm placeholder-[#8caaa0] focus:outline-none focus:border-[#17b978] transition-colors" />
            </div>
          </div>
          <button type="submit" id="modalEmailOtpSubmitBtn" class="w-full py-3 px-4 rounded-xl btn-emerald-gradient text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-[#17b978]">
            <i class="fa-solid fa-paper-plane text-[11px]" aria-hidden="true"></i>
            <span>Send 6-Digit OTP</span>
          </button>
        </form>

        <div id="modalEmailOtpSuccess" class="hidden p-4 rounded-2xl bg-[#e4fef1] border border-[#a7dfc0] text-xs text-[#095d39] space-y-3" role="status">
          <div class="space-y-1.5">
            <p class="font-semibold flex items-center gap-1.5"><i class="fa-solid fa-circle-check text-[#17b978]" aria-hidden="true"></i><span>6-digit OTP sent!</span></p>
            <p class="text-[#3d5a4c] leading-relaxed">Enter the 6-digit OTP sent to <strong id="modalOtpEmailTarget" class="text-[#0f3325]"></strong> below:</p>
            <p class="text-[11px] text-[#0b7a4b] font-medium leading-snug">A new code has been sent. Please use the 6-digit code from the MOST RECENT email, as older codes expire instantly.</p>
          </div>
          <form id="modalOtpVerifyForm" class="space-y-2">
            <div>
              <label for="modalOtpCodeInput" class="sr-only">6-digit verification code</label>
              <input type="text" id="modalOtpCodeInput" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required placeholder="Enter 6-digit OTP" class="w-full px-4 py-2.5 rounded-xl bg-white border border-[#b9d7c7] text-center font-mono tracking-[0.35em] text-sm font-bold text-[#0f3325] placeholder-[#8caaa0] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal focus:outline-none focus:border-[#17b978] transition-colors" />
            </div>
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button type="submit" id="modalOtpVerifyBtn" class="flex-1 py-2.5 min-h-[42px] px-4 rounded-xl btn-emerald-gradient text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-[#17b978]">
                <i class="fa-solid fa-shield-check text-[11px]" aria-hidden="true"></i>
                <span>Verify OTP</span>
              </button>
              <button type="button" id="modalOtpResetBtn" class="px-3 py-2.5 min-h-[42px] rounded-xl bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-xs font-medium text-[#3d5a4c] cursor-pointer transition-colors">
                Resend OTP
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- (2) Divider: 'OR CONTINUE WITH' -->
      <div class="relative py-1 text-center">
        <div class="absolute inset-0 flex items-center" aria-hidden="true">
          <div class="w-full border-t border-[#d4e6dc]"></div>
        </div>
        <span class="relative bg-white px-3 text-[11px] text-[#567365] font-semibold uppercase tracking-wider">OR CONTINUE WITH</span>
      </div>

      <!-- (3) Below: Google & LinkedIn OAuth -->
      <div class="space-y-2.5">
        <button type="button" id="modalGoogleSignInBtn" class="w-full py-3 px-5 rounded-2xl bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-sm font-semibold text-[#0f3325] flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-xs focus-visible:outline-2 focus-visible:outline-[#17b978]">
          <i class="fa-brands fa-google text-[#0b7a4b] text-base" aria-hidden="true"></i>
          <span>Continue with Google</span>
        </button>

        <button type="button" id="modalLinkedInSignInBtn" class="w-full py-3 px-5 rounded-2xl bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-sm font-semibold text-[#0f3325] flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-xs focus-visible:outline-2 focus-visible:outline-[#17b978]">
          <i class="fa-brands fa-linkedin text-[#0a66c2] text-base" aria-hidden="true"></i>
          <span>Continue with LinkedIn</span>
        </button>
      </div>

      <p id="studioAuthModalNotice" class="hidden text-xs text-center text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2" role="alert"></p>

      <p class="text-xs text-center text-[#567365] leading-relaxed">
        By continuing, you agree to our <a href="/privacy-policy" class="text-[#0b7a4b] hover:underline font-medium">Privacy Policy</a> and <a href="/terms-of-service" class="text-[#0b7a4b] hover:underline font-medium">Terms of Service</a>.
      </p>
    </div>
  `;
  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('#closeStudioAuthModal');
  const emailOtpForm = modal.querySelector('#modalEmailOtpForm') as HTMLFormElement | null;
  const emailOtpEmail = modal.querySelector('#modalEmailOtpEmail') as HTMLInputElement | null;
  const emailOtpSubmitBtn = modal.querySelector('#modalEmailOtpSubmitBtn') as HTMLButtonElement | null;
  const emailOtpSuccess = modal.querySelector('#modalEmailOtpSuccess') as HTMLElement | null;
  const otpEmailTarget = modal.querySelector('#modalOtpEmailTarget') as HTMLElement | null;
  const otpVerifyForm = modal.querySelector('#modalOtpVerifyForm') as HTMLFormElement | null;
  const otpCodeInput = modal.querySelector('#modalOtpCodeInput') as HTMLInputElement | null;
  const otpVerifyBtn = modal.querySelector('#modalOtpVerifyBtn') as HTMLButtonElement | null;
  const otpResetBtn = modal.querySelector('#modalOtpResetBtn') as HTMLButtonElement | null;
  const googleBtn = modal.querySelector('#modalGoogleSignInBtn') as HTMLButtonElement | null;
  const linkedInBtn = modal.querySelector('#modalLinkedInSignInBtn') as HTMLButtonElement | null;
  const noticeEl = modal.querySelector('#studioAuthModalNotice');

  const closeModal = () => {
    modal?.classList.add('hidden');
  };

  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  emailOtpEmail?.addEventListener('input', () => {
    const typed = emailOtpEmail.value.trim().toLowerCase();
    if (pendingOtpEmail && typed !== pendingOtpEmail) {
      pendingOtpEmail = '';
      if (emailOtpSuccess) emailOtpSuccess.classList.add('hidden');
      if (otpCodeInput) otpCodeInput.value = '';
    }
  });

  emailOtpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSendingEmailOtp || !emailOtpEmail || !emailOtpEmail.value.trim()) return;
    if (noticeEl) noticeEl.classList.add('hidden');
    if (emailOtpSubmitBtn) emailOtpSubmitBtn.disabled = true;

    const cleanEmail = emailOtpEmail.value.trim().toLowerCase();
    const ok = await sendEmailOtp(cleanEmail);
    if (emailOtpSubmitBtn) emailOtpSubmitBtn.disabled = false;

    if (ok) {
      pendingOtpEmail = cleanEmail;
      if (otpEmailTarget) otpEmailTarget.textContent = cleanEmail;
      if (emailOtpSuccess) emailOtpSuccess.classList.remove('hidden');
      if (otpCodeInput) {
        otpCodeInput.value = '';
        otpCodeInput.focus();
      }
    } else if (lastAuthNotice && noticeEl) {
      noticeEl.textContent = lastAuthNotice;
      noticeEl.classList.remove('hidden');
    }
  });

  otpResetBtn?.addEventListener('click', async () => {
    if (isSendingEmailOtp) return;
    const emailToUse = (pendingOtpEmail || emailOtpEmail?.value.trim() || '').toLowerCase();
    if (!emailToUse) return;
    if (noticeEl) noticeEl.classList.add('hidden');
    otpResetBtn.disabled = true;
    const ok = await sendEmailOtp(emailToUse);
    otpResetBtn.disabled = false;
    if (ok) {
      pendingOtpEmail = emailToUse;
      if (otpEmailTarget) otpEmailTarget.textContent = emailToUse;
      if (otpCodeInput) {
        otpCodeInput.value = '';
        otpCodeInput.focus();
      }
    } else if (lastAuthNotice && noticeEl) {
      noticeEl.textContent = lastAuthNotice;
      noticeEl.classList.remove('hidden');
    }
  });

  otpCodeInput?.addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text');
    if (typeof pasted !== 'string') return;
    const normalized = pasted.replace(/\D+/g, '').slice(0, 6);
    if (normalized) {
      e.preventDefault();
      otpCodeInput.value = normalized;
    }
  });

  otpVerifyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isVerifyingEmailOtp) return;
    const emailToUse = (pendingOtpEmail || emailOtpEmail?.value.trim() || '').toLowerCase();
    const code = String(otpCodeInput?.value ?? '').replace(/\s+/g, '').trim();
    if (noticeEl) noticeEl.classList.add('hidden');
    if (otpVerifyBtn) otpVerifyBtn.disabled = true;

    const user = await verifyEmailOtpCode(emailToUse, code);
    if (otpVerifyBtn) otpVerifyBtn.disabled = false;

    if (lastAuthNotice && noticeEl) {
      noticeEl.textContent = lastAuthNotice;
      noticeEl.classList.remove('hidden');
    } else if (user) {
      pendingOtpEmail = '';
      closeModal();
    }
  });

  googleBtn?.addEventListener('click', async () => {
    googleBtn.disabled = true;
    const user = await triggerGoogleSignIn();
    googleBtn.disabled = false;
    if (lastAuthNotice && noticeEl) {
      noticeEl.textContent = lastAuthNotice;
      noticeEl.classList.remove('hidden');
    } else if (user) {
      closeModal();
    }
  });

  linkedInBtn?.addEventListener('click', async () => {
    linkedInBtn.disabled = true;
    const user = await triggerLinkedInSignIn();
    linkedInBtn.disabled = false;
    if (lastAuthNotice && noticeEl) {
      noticeEl.textContent = lastAuthNotice;
      noticeEl.classList.remove('hidden');
    } else if (user) {
      closeModal();
    }
  });
}

document.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest('[data-open-auth-modal]');
  if (target) {
    e.preventDefault();
    showAuthModal();
  }
});

export async function triggerSignOut(): Promise<void> {
  lastAuthNotice = null;
  pendingOAuthCallbackError = null;
  if (!supabase) return;
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } finally {
    applyPortalAuthState(null);
  }
}

let headerAuthAbortController: AbortController | null = null;

function renderHeaderAuthControls(): void {
  if (headerAuthAbortController) {
    headerAuthAbortController.abort();
  }
  headerAuthAbortController = new AbortController();
  const signal = headerAuthAbortController.signal;

  const slots = document.querySelectorAll<HTMLElement>('[data-portal-auth-slot]');
  slots.forEach((slot) => {
    slot.innerHTML = '';

    if (!authReady) {
      const loadingSpan = document.createElement('span');
      loadingSpan.className = 'text-xs text-[#567365] px-3 h-10 inline-flex items-center whitespace-nowrap';
      loadingSpan.textContent = 'Checking account...';
      slot.appendChild(loadingSpan);
      return;
    }

    if (!currentUser) {
      const signInBtn = document.createElement('button');
      signInBtn.type = 'button';
      signInBtn.className =
        'inline-flex items-center gap-2 px-4 h-10 rounded-[5px] bg-white hover:bg-[#e4fef1] border border-[#cde3d7] text-xs font-semibold text-[#0f3325] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#17b978]';
      signInBtn.innerHTML =
        '<i class="fa-solid fa-right-to-bracket text-[#0b7a4b]" aria-hidden="true"></i><span>Sign in</span>';
      signInBtn.addEventListener('click', () => {
        showAuthModal();
      });
      slot.appendChild(signInBtn);
      return;
    }

    const displayName =
      currentUser.displayName || currentUser.email?.split('@')[0] || 'Account';
    const initial = (displayName.trim().charAt(0) || 'A').toUpperCase();
    const photoUrl = currentUser.photoURL || '';

    const wrapper = document.createElement('div');
    wrapper.className = 'relative';

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className =
      'inline-flex items-center gap-2 pl-1.5 pr-3 h-10 rounded-[5px] bg-white hover:bg-[#e4fef1] border border-[#cde3d7] text-xs font-semibold text-[#0f3325] transition-colors cursor-pointer whitespace-nowrap max-w-full shadow-2xs focus-visible:outline-2 focus-visible:outline-[#17b978]';
    triggerBtn.setAttribute('aria-haspopup', 'menu');
    triggerBtn.setAttribute('aria-expanded', 'false');
    triggerBtn.setAttribute('aria-label', `${displayName} profile menu`);

    const avatarCircle = document.createElement('span');
    avatarCircle.className =
      'w-7 h-7 rounded-full overflow-hidden bg-[#e4fef1] border border-[#b9e6cc] text-[#0b7a4b] text-[11px] font-bold inline-flex items-center justify-center shrink-0';

    if (photoUrl) {
      const avatarImg = document.createElement('img');
      avatarImg.src = photoUrl;
      avatarImg.alt = displayName;
      avatarImg.referrerPolicy = 'no-referrer';
      avatarImg.loading = 'eager';
      avatarImg.decoding = 'async';
      avatarImg.className = 'w-full h-full object-cover';
      avatarImg.addEventListener('error', () => {
        avatarCircle.replaceChildren();
        avatarCircle.setAttribute('aria-hidden', 'true');
        avatarCircle.textContent = initial;
      });
      avatarCircle.appendChild(avatarImg);
    } else {
      avatarCircle.setAttribute('aria-hidden', 'true');
      avatarCircle.textContent = initial;
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'truncate max-w-[130px]';
    nameSpan.textContent = displayName;

    const chevron = document.createElement('i');
    chevron.className =
      'fa-solid fa-chevron-down text-[10px] text-[#567365] shrink-0 transition-transform duration-150';
    chevron.setAttribute('aria-hidden', 'true');

    triggerBtn.append(avatarCircle, nameSpan, chevron);

    const alignLeft = Boolean(slot.closest('#mobileMenu'));
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Profile menu');
    menu.className = `hidden absolute ${
      alignLeft ? 'left-0' : 'right-0'
    } top-12 z-[110] w-52 rounded-2xl bg-white border border-[#d4e6dc] shadow-xl py-1.5`;

    const orderListLink = document.createElement('a');
    orderListLink.href = '/your-order';
    orderListLink.setAttribute('role', 'menuitem');
    orderListLink.className =
      'flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#0f3325] hover:bg-[#e4fef1] hover:text-[#0b7a4b] transition-colors';
    orderListLink.innerHTML =
      '<i class="fa-regular fa-folder-open text-xs text-[#0b7a4b]" aria-hidden="true"></i><span>Your Order List</span>';

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.setAttribute('role', 'menuitem');
    logoutBtn.className =
      'w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#567365] hover:bg-[#fff1f2] hover:text-[#9f1239] transition-colors cursor-pointer text-left';
    logoutBtn.innerHTML =
      '<i class="fa-solid fa-arrow-right-from-bracket text-xs" aria-hidden="true"></i><span>Logout</span>';

    const closeMenu = () => {
      menu.classList.add('hidden');
      triggerBtn.setAttribute('aria-expanded', 'false');
      chevron.style.transform = 'rotate(0deg)';
    };

    const toggleMenu = () => {
      const isOpen = menu.classList.contains('hidden');
      if (isOpen) {
        menu.classList.remove('hidden');
        triggerBtn.setAttribute('aria-expanded', 'true');
        chevron.style.transform = 'rotate(180deg)';
      } else {
        closeMenu();
      }
    };

    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu();
    });

    orderListLink.addEventListener('click', () => {
      closeMenu();
    });

    logoutBtn.addEventListener('click', () => {
      closeMenu();
      void triggerSignOut();
    });

    document.addEventListener(
      'click',
      (e) => {
        if (!wrapper.contains(e.target as Node) && !menu.classList.contains('hidden')) {
          closeMenu();
        }
      },
      { signal }
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
          closeMenu();
          triggerBtn.focus();
        }
      },
      { signal }
    );

    menu.append(orderListLink, logoutBtn);
    wrapper.append(triggerBtn, menu);
    slot.appendChild(wrapper);
  });
}

let headerNotificationsUnsub: Unsubscribe | null = null;
let headerNotificationsAbortController: AbortController | null = null;
let activeHeaderNotificationsUid: string | null = null;
let latestClientMessageNotifications: NotificationRecord[] = [];
const recentToastDedupeMap = new Map<string, number>();

function navigateToBriefOrder(briefId: string, focusChat = false): void {
  const onPortalPage = isPortalPagePath(window.location.pathname);
  if (onPortalPage && briefId) {
    window.dispatchEvent(
      new CustomEvent('portal:select-brief', { detail: { briefId, focusChat } })
    );
    return;
  }
  const params = new URLSearchParams();
  if (briefId) params.set('brief', briefId);
  if (focusChat) params.set('chat', '1');
  const queryStr = params.toString();
  window.location.assign(queryStr ? `/your-order?${queryStr}` : '/your-order');
}

async function markBriefMessageNotificationsRead(briefId: string): Promise<void> {
  if (!briefId || !latestClientMessageNotifications.length) return;
  const unreadForBrief = latestClientMessageNotifications.filter(
    (item) => item.briefId === briefId && item.read !== true
  );
  if (!unreadForBrief.length) return;
  try {
    await markAllNotificationsReadForUser(unreadForBrief.map((item) => item.id));
  } catch (err) {
    console.warn('Could not mark brief message notifications as read:', err);
  }
}

function ensureToastStack(): HTMLElement {
  let stack = document.getElementById('portalToastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'portalToastStack';
    stack.className =
      'fixed bottom-5 right-5 z-[999990] flex flex-col gap-2.5 w-[min(22rem,calc(100vw-2rem))] pointer-events-none';
    stack.setAttribute('aria-live', 'polite');
    stack.setAttribute('aria-atomic', 'false');
    document.body.appendChild(stack);
  }
  return stack;
}

function showPortalToastNotification(params: {
  title: string;
  body: string;
  type?: NotificationType;
  status?: BriefWorkflowStatus;
  briefId?: string;
  notificationId?: string;
  dedupeKey?: string;
  triggerBrowserNotification?: boolean;
}): void {
  const now = Date.now();
  if (params.dedupeKey) {
    const prevTs = recentToastDedupeMap.get(params.dedupeKey) || 0;
    if (now - prevTs < 5000) return;
    recentToastDedupeMap.set(params.dedupeKey, now);
    for (const [k, ts] of recentToastDedupeMap.entries()) {
      if (now - ts > 15000) recentToastDedupeMap.delete(k);
    }
  }

  const fakeRecord: NotificationRecord = {
    id: params.notificationId || 'toast',
    briefId: params.briefId || '',
    briefTitle: params.title,
    clientUid: currentUser?.uid || '',
    actorUid: '',
    actorName: 'Press Ready Art',
    actorRole: 'admin',
    recipientRole: 'client',
    recipientUid: currentUser?.uid || '',
    type: params.type || 'status_update',
    status: params.status || 'Brief Submitted',
    title: params.title,
    body: params.body,
    read: false,
    link: params.briefId ? `/your-order?brief=${params.briefId}` : '/your-order',
    createdAt: null,
  };
  const meta = getNotificationMeta(fakeRecord);

  const stack = ensureToastStack();
  while (stack.children.length >= 4 && stack.firstElementChild) {
    stack.firstElementChild.remove();
  }

  const toast = document.createElement('div');
  toast.setAttribute('role', 'status');
  toast.className = `pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl bg-white border ${
    meta.isUrgent ? 'border-[#17b978] shadow-lg' : 'border-[#cde3d7] shadow-md'
  } transition-all duration-200`;

  const iconBox = document.createElement('div');
  iconBox.className = `w-9 h-9 rounded-xl border ${meta.iconWrapClass} flex items-center justify-center shrink-0 mt-0.5`;
  iconBox.innerHTML = `<i class="${meta.iconClass} text-xs" aria-hidden="true"></i>`;

  const content = document.createElement('div');
  content.className = 'min-w-0 flex-1';

  const kicker = document.createElement('span');
  kicker.className = 'block text-[10px] font-bold uppercase tracking-wider text-[#0b7a4b]';
  kicker.textContent = meta.typeLabel;

  const titleEl = document.createElement('p');
  titleEl.className = 'text-xs font-bold text-[#0f3325] mt-0.5 leading-snug';
  titleEl.textContent = params.title;

  const bodyEl = document.createElement('p');
  bodyEl.className = 'text-[11px] text-[#3d5a4c] mt-0.5 leading-relaxed line-clamp-2';
  bodyEl.textContent = params.body;

  content.append(kicker, titleEl, bodyEl);

  if (params.briefId) {
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className =
      'mt-1.5 text-[11px] font-semibold text-[#0b7a4b] hover:text-[#065333] inline-flex items-center gap-1 cursor-pointer';
    viewBtn.innerHTML = '<span>Open order</span><i class="fa-solid fa-arrow-right text-[9px]"></i>';
    viewBtn.addEventListener('click', () => {
      if (params.notificationId) {
        void markNotificationRead(params.notificationId).catch(() => {});
      }
      toast.remove();
      navigateToBriefOrder(params.briefId || '');
    });
    content.appendChild(viewBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.className =
    'w-6 h-6 rounded-lg text-[#567365] hover:text-[#0f3325] hover:bg-[#e4fef1] flex items-center justify-center shrink-0 cursor-pointer transition-colors';
  closeBtn.innerHTML = '<i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>';
  closeBtn.addEventListener('click', () => toast.remove());

  toast.append(iconBox, content, closeBtn);
  stack.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-1');
    window.setTimeout(() => toast.remove(), 220);
  }, 6500);

  if (
    params.triggerBrowserNotification !== false &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    document.hidden
  ) {
    try {
      const desktopNotif = new Notification(params.title, {
        body: params.body,
        icon: '/assets/brand/Art%20Logo.svg',
        tag: params.dedupeKey || params.notificationId || params.briefId || 'press-ready-art',
      });
      desktopNotif.onclick = () => {
        window.focus();
        if (params.briefId) navigateToBriefOrder(params.briefId);
        desktopNotif.close();
      };
    } catch (_err) {
      // Ignore browser notification errors in restricted contexts
    }
  }
}

// ============================================================================
// OUTSTANDING UNPAID BRIEF RESTRICTION & MODAL
// ============================================================================
export interface OutstandingBriefInfo {
  id: string;
  orderNumber: string;
  title: string;
  status: string;
  paymentLink?: string;
}

export async function checkOutstandingPayment(clientUid: string): Promise<OutstandingBriefInfo | null> {
  if (!clientUid || !isVerifiedClientIdentity(currentUser) || !supabase) return null;
  try {
    const { data: rows, error } = await supabase
      .from('briefs')
      .select('*')
      .eq('client_id', clientUid)
      .eq('status', 'Payment Pending');

    if (error || !rows?.length) return null;
    for (const row of rows) {
      const briefData =
        row.brief_data && typeof row.brief_data === 'object' && !Array.isArray(row.brief_data)
          ? stripSensitiveInternalFields(row.brief_data as Record<string, unknown>)
          : {};
      if (briefData.clientDeletedAt) continue;
      if (!isClientRecordOwner(row, currentUser)) continue;
      if (isOrderPaymentVerified(row)) continue;
      const rawLink = typeof row.payment_link === 'string' ? row.payment_link.trim() : '';
      return {
        id: row.id,
        orderNumber: resolveBriefOrderNumber(row.id, { orderNumber: row.order_number, ...briefData }),
        title: (typeof briefData.title === 'string' && briefData.title) || 'Project Brief',
        status: 'Payment Pending',
        paymentLink: isValidPaymentUrl(rawLink) ? rawLink : '',
      };
    }
    return null;
  } catch (err) {
    console.warn('Outstanding payment check warning:', err);
    return null;
  }
}

export function showOutstandingPaymentModal(unpaidBrief: OutstandingBriefInfo): void {
  const existingModal = document.getElementById('outstandingPaymentModal');
  if (existingModal) {
    existingModal.remove();
  }

  const backdrop = document.createElement('div');
  backdrop.id = 'outstandingPaymentModal';
  backdrop.className =
    'fixed inset-0 z-[999999] bg-[#0F172A]/45 backdrop-blur-xs flex items-center justify-center p-4 transition-opacity duration-200';

  const card = document.createElement('div');
  card.className =
    'bg-white rounded-2xl border border-[#fde68a] shadow-2xl max-w-md w-full p-6 relative flex flex-col gap-4';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className =
    'absolute top-4 right-4 text-[#719280] hover:text-[#0f3325] p-1.5 rounded-lg hover:bg-[#e4fef1] transition-colors cursor-pointer';
  closeBtn.setAttribute('aria-label', 'Close modal');
  closeBtn.innerHTML = '<i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>';
  closeBtn.addEventListener('click', () => backdrop.remove());

  const headerDiv = document.createElement('div');
  headerDiv.className = 'flex items-start gap-3.5';

  const iconDiv = document.createElement('div');
  iconDiv.className =
    'w-11 h-11 rounded-xl bg-[#fffbeb] text-[#b45309] border border-[#fde68a] flex items-center justify-center shrink-0 text-lg';
  iconDiv.innerHTML = '<i class="fa-solid fa-credit-card" aria-hidden="true"></i>';

  const titleWrap = document.createElement('div');
  const h3 = document.createElement('h3');
  h3.className = 'text-base font-bold text-[#0f3325]';
  h3.textContent = 'Outstanding Payment';

  const p = document.createElement('p');
  p.className = 'text-xs text-[#567365] mt-1 leading-relaxed';
  p.textContent =
    'You already have a project with pending payment. Please complete your current payment before submitting another project brief.';

  titleWrap.append(h3, p);
  headerDiv.append(iconDiv, titleWrap);

  const orderBox = document.createElement('div');
  orderBox.className =
    'p-3.5 rounded-xl bg-[#fffdf5] border border-[#fde68a] flex flex-col gap-1.5 text-xs';

  const refRow = document.createElement('div');
  refRow.className = 'flex items-center justify-between';
  refRow.innerHTML = `<span class="text-[#719280]">Order Reference:</span><strong class="font-mono text-[#0f3325] font-bold">${unpaidBrief.orderNumber}</strong>`;

  const titleRow = document.createElement('div');
  titleRow.className = 'flex items-center justify-between gap-2';
  titleRow.innerHTML = `<span class="text-[#719280]">Project Title:</span><span class="font-semibold text-[#0f3325] truncate max-w-[200px]">${unpaidBrief.title}</span>`;

  const statusRow = document.createElement('div');
  statusRow.className = 'flex items-center justify-between';
  statusRow.innerHTML = `<span class="text-[#719280]">Payment Status:</span><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#fef3c7] text-[#92400e] border border-[#fde68a]"><i class="fa-solid fa-clock text-[10px]" aria-hidden="true"></i>Payment Pending</span>`;

  orderBox.append(refRow, titleRow, statusRow);

  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'flex flex-col sm:flex-row items-center gap-2.5 pt-1';

  if (unpaidBrief.paymentLink && isValidPaymentUrl(unpaidBrief.paymentLink)) {
    const payBtn = document.createElement('a');
    payBtn.href = unpaidBrief.paymentLink;
    payBtn.target = '_blank';
    payBtn.rel = 'noopener noreferrer';
    payBtn.className =
      'w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#095d39] hover:bg-[#07472b] text-white text-xs font-semibold shadow-xs transition-colors';
    payBtn.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true"></i><span>Pay Now</span>';
    actionsDiv.appendChild(payBtn);
  }

  const viewOrderBtn = document.createElement('a');
  viewOrderBtn.href = `/your-order?brief=${unpaidBrief.id}`;
  viewOrderBtn.className =
    'w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#e4fef1] border border-[#d4e6dc] text-xs font-semibold text-[#0f3325] transition-colors';
  viewOrderBtn.textContent = 'View Pending Order';
  viewOrderBtn.addEventListener('click', () => backdrop.remove());
  actionsDiv.appendChild(viewOrderBtn);

  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className =
    'w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold text-[#567365] hover:text-[#0f3325] transition-colors cursor-pointer';
  okBtn.textContent = 'Close';
  okBtn.addEventListener('click', () => backdrop.remove());
  actionsDiv.appendChild(okBtn);

  card.append(closeBtn, headerDiv, orderBox, actionsDiv);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
}

async function emitPortalNotification(params: {
  briefId: string;
  briefTitle: string;
  clientUid: string;
  actorRole: 'client' | 'admin';
  recipientRole: 'client' | 'admin';
  recipientUid: string;
  type: NotificationType;
  status: BriefWorkflowStatus;
  title: string;
  body: string;
}): Promise<void> {
  if (!currentUser || !supabase || !params.briefId) return;
  try {
    await insertOrderEvent({
      brief_id: params.briefId,
      actor_id: currentUser.uid,
      actor_role: params.actorRole,
      action: params.type,
      details: {
        briefTitle: (params.briefTitle || 'Project Brief').slice(0, 160),
        status: params.status,
        title: params.title.slice(0, 180),
        body: params.body.slice(0, 500),
      },
      visible_to_client: true,
    });
  } catch (err) {
    console.warn('Order event dispatch skipped:', err);
  }
}

function mapSupabaseNotificationRow(
  row: Tables<'notifications'>,
  clientId: string
): NotificationRecord {
  return {
    id: row.id,
    briefId: row.brief_id || '',
    briefTitle: '',
    clientUid: clientId,
    actorUid: '',
    actorName: 'Press Ready Art',
    actorRole: 'admin',
    recipientRole: 'client',
    recipientUid: row.recipient_id,
    type: (row.type as NotificationType) || 'message',
    status: 'Brief Submitted',
    title: row.title,
    body: row.body,
    read: Boolean(row.read_at),
    link: row.brief_id ? `/your-order?brief=${row.brief_id}` : '/your-order',
    createdAt: row.created_at,
  };
}

function renderHeaderNotifications(user: PortalUser | null): void {
  const targetUid = user?.uid || null;
  if (
    targetUid &&
    activeHeaderNotificationsUid === targetUid &&
    headerNotificationsUnsub !== null
  ) {
    return;
  }

  if (headerNotificationsUnsub) {
    headerNotificationsUnsub();
    headerNotificationsUnsub = null;
  }
  if (headerNotificationsAbortController) {
    headerNotificationsAbortController.abort();
    headerNotificationsAbortController = null;
  }
  activeHeaderNotificationsUid = targetUid;
  latestClientMessageNotifications = [];

  const slots = document.querySelectorAll<HTMLElement>('[data-portal-notif-slot]');
  slots.forEach((slot) => {
    slot.replaceChildren();
  });
  if (!user || !supabase) return;

  headerNotificationsAbortController = new AbortController();
  const notifSignal = headerNotificationsAbortController.signal;

  type BellSlotUI = {
    badge: HTMLElement;
    markAllBtn: HTMLButtonElement;
    list: HTMLElement;
    panel: HTMLElement;
    toggle: HTMLButtonElement;
  };
  const slotUIs: BellSlotUI[] = [];

  const markAllNotificationsRead = async () => {
    const unread = latestClientMessageNotifications.filter((item) => item.read !== true);
    if (!unread.length) return;
    try {
      await markAllNotificationsReadForUser(unread.map((item) => item.id));
    } catch (err) {
      console.warn('Could not mark all notifications as read:', err);
    }
  };

  slots.forEach((slot) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'relative';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className =
      'relative w-10 h-10 rounded-full bg-white border border-[#cde3d7] text-[#0f3325] hover:bg-[#e4fef1] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
    toggle.setAttribute('aria-label', 'Message notifications');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<i class="fa-regular fa-bell" aria-hidden="true"></i>';
    const badge = document.createElement('span');
    badge.className =
      'hidden absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#17b978] text-white text-[9px] font-bold items-center justify-center tabular-nums';
    toggle.appendChild(badge);

    const panel = document.createElement('section');
    panel.className =
      'hidden fixed sm:absolute right-3 sm:right-0 top-[4.25rem] sm:top-12 z-[100] w-[calc(100vw-1.5rem)] sm:w-[23rem] max-h-[72vh] overflow-y-auto rounded-2xl bg-white border border-[#d4e6dc] shadow-xl';
    panel.setAttribute('aria-label', 'Message notifications');

    const heading = document.createElement('div');
    heading.className =
      'px-4 py-3 border-b border-[#e3efe8] flex items-center justify-between gap-2 bg-[#e4fef1] sticky top-0 z-10';
    const headingTitle = document.createElement('span');
    headingTitle.className = 'text-xs font-bold text-[#0f3325]';
    headingTitle.textContent = 'Messages';

    const markAllBtn = document.createElement('button');
    markAllBtn.type = 'button';
    markAllBtn.className =
      'hidden px-2.5 py-1 rounded-full text-[10px] font-semibold text-[#0b7a4b] hover:bg-[#e4fef1] cursor-pointer transition-colors';
    markAllBtn.textContent = 'Mark all read';
    markAllBtn.addEventListener('click', () => {
      void markAllNotificationsRead();
    });

    heading.append(headingTitle, markAllBtn);

    const list = document.createElement('div');
    list.className = 'divide-y divide-[#CFE3D4]';
    panel.append(heading, list);

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const opening = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !opening);
      toggle.setAttribute('aria-expanded', String(opening));
    });

    document.addEventListener(
      'click',
      (e) => {
        if (!wrapper.contains(e.target as Node) && !panel.classList.contains('hidden')) {
          panel.classList.add('hidden');
          toggle.setAttribute('aria-expanded', 'false');
        }
      },
      { signal: notifSignal }
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !panel.classList.contains('hidden')) {
          panel.classList.add('hidden');
          toggle.setAttribute('aria-expanded', 'false');
        }
      },
      { signal: notifSignal }
    );

    wrapper.append(toggle, panel);
    slot.appendChild(wrapper);
    slotUIs.push({ badge, markAllBtn, list, panel, toggle });
  });

  if (!slotUIs.length) return;

  let initialNotifSnapshotDone = false;
  const knownNotifIds = new Set<string>();
  headerNotificationsUnsub = subscribeNotifications(
    user.uid,
    (rows) => {
      const mapped = rows.map((row) => mapSupabaseNotificationRow(row, user.uid));
      const items = mapped
        .filter((item) => isIncomingMessageNotification(item, user.uid, 'client'))
        .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
      latestClientMessageNotifications = items;

      if (!initialNotifSnapshotDone) {
        items.forEach((d) => knownNotifIds.add(d.id));
        initialNotifSnapshotDone = true;
      } else {
        items.forEach((item) => {
          if (!knownNotifIds.has(item.id)) {
            knownNotifIds.add(item.id);
            if (!item.read) {
              incomingMessageSound.evaluateAndPlay({
                eventId: item.id,
                briefId: item.briefId,
                preview: item.body,
                senderUid: item.actorUid,
                senderRole: item.actorRole,
                currentUserUid: user.uid,
                viewerRole: 'client',
                createdAtMs: toTimestampMillis(item.createdAt) || null,
              });
            }
          }
        });
      }

      const unreadCount = items.filter((item) => item.read !== true).length;

      slotUIs.forEach(({ badge, markAllBtn, list, panel, toggle }) => {
        badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
        badge.style.display = unreadCount > 0 ? 'flex' : 'none';
        markAllBtn.classList.toggle('hidden', unreadCount === 0);
        list.replaceChildren();

        if (!items.length) {
          const empty = document.createElement('p');
          empty.className = 'px-4 py-6 text-center text-xs text-[#567365]';
          empty.textContent = 'No new messages.';
          list.appendChild(empty);
          return;
        }

        items.forEach((item) => {
          const isUnread = item.read !== true;
          const compact = formatCompactMessageNotification(item);

          const row = document.createElement('button');
          row.type = 'button';
          row.className = `w-full text-left px-4 py-3 hover:bg-[#e4fef1] flex items-start gap-3 transition-colors cursor-pointer ${
            isUnread ? 'bg-[#e4fef1]' : 'bg-white'
          }`;

          const brandBadge = document.createElement('span');
          brandBadge.className =
            'w-8 h-8 rounded-xl bg-[#e4fef1] border border-[#b9e6cc] text-[#0b7a4b] text-[10px] font-extrabold tracking-tight flex items-center justify-center shrink-0 mt-0.5';
          brandBadge.textContent = compact.brandLabel;

          const textWrap = document.createElement('div');
          textWrap.className = 'min-w-0 flex-1';

          const topLine = document.createElement('div');
          topLine.className = 'flex items-center justify-between gap-2';

          const metaLeft = document.createElement('div');
          metaLeft.className = 'flex items-center gap-1.5 min-w-0';

          const orderSpan = document.createElement('span');
          orderSpan.className = 'font-mono text-[11px] font-bold text-[#0b7a4b] shrink-0';
          orderSpan.textContent = compact.orderNumber;

          const timeSpan = document.createElement('span');
          timeSpan.className = 'text-[10px] text-[#789184] truncate';
          timeSpan.textContent = `· ${formatRelativeOrDate(item.createdAt || null)}`;

          metaLeft.append(orderSpan, timeSpan);
          topLine.appendChild(metaLeft);

          if (isUnread) {
            const dot = document.createElement('span');
            dot.className = 'w-2 h-2 rounded-full bg-[#17b978] shrink-0';
            dot.setAttribute('aria-label', 'Unread');
            topLine.appendChild(dot);
          }

          const senderEl = document.createElement('span');
          senderEl.className = 'mt-0.5 block text-xs font-semibold text-[#0f3325] truncate';
          senderEl.textContent = compact.senderName;

          const previewEl = document.createElement('span');
          previewEl.className = 'mt-0.5 block text-[11px] leading-snug text-[#3d5a4c] line-clamp-2';
          previewEl.textContent = compact.preview;

          textWrap.append(topLine, senderEl, previewEl);
          row.append(brandBadge, textWrap);

          row.addEventListener('click', () => {
            panel.classList.add('hidden');
            toggle.setAttribute('aria-expanded', 'false');
            const markRead = isUnread ? markNotificationRead(item.id) : Promise.resolve();
            void markRead
              .catch((error) => {
                console.warn('Could not mark notification as read:', error);
              })
              .then(() => {
                if (item.briefId) {
                  navigateToBriefOrder(item.briefId, true);
                } else {
                  const destination =
                    typeof item.link === 'string' &&
                    /^(?:\/?brief\.html|\/your-order)\?brief=[A-Za-z0-9_-]{1,128}$/.test(item.link)
                      ? `${item.link}&chat=1`
                      : '/your-order';
                  window.location.assign(destination);
                }
              });
          });
          list.appendChild(row);
        });
      });
    },
    (error) => {
      console.warn('Notifications could not be loaded:', error);
      slotUIs.forEach(({ list }) => {
        list.replaceChildren();
        const unavailable = document.createElement('p');
        unavailable.className = 'px-4 py-5 text-xs text-[#9f3b35]';
        unavailable.textContent =
          'Notifications could not be loaded. Check your connection and access.';
        list.appendChild(unavailable);
      });
    }
  );
}

function applyPortalAuthState(nextUser: SupabaseUser | null): void {
  const prevUser = currentUser;
  const wasReady = authReady;
  const mappedUser = mapSupabaseUser(nextUser);

  const sameIdentity =
    wasReady &&
    (prevUser?.uid ?? null) === (mappedUser?.uid ?? null) &&
    (prevUser?.email ?? null) === (mappedUser?.email ?? null) &&
    isVerifiedClientIdentity(prevUser) === isVerifiedClientIdentity(mappedUser);
  const sameProfile =
    sameIdentity &&
    (prevUser?.displayName ?? null) === (mappedUser?.displayName ?? null) &&
    (prevUser?.photoURL ?? null) === (mappedUser?.photoURL ?? null);

  currentUser = mappedUser;
  authReady = true;

  if (!sameProfile) {
    renderHeaderAuthControls();
  }
  if (!sameIdentity) {
    renderHeaderNotifications(currentUser);
    notifyAuthListeners();
  }
}

if (supabase) {
  // Use the single auth-state stream as the source of truth. INITIAL_SESSION
  // replaces the separate getSession() call, which could race and overwrite a
  // newer SIGNED_IN event with a stale local session.
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      pendingOAuthCallbackError = null;
    }
    applyPortalAuthState(session?.user ?? null);

    // Validate a restored local session once, outside the auth callback stack.
    // A rejected/stale token is cleared locally; transient non-auth failures do
    // not destroy a user's session.
    if (_event === 'INITIAL_SESSION' && session?.user) {
      const expectedUserId = session.user.id;
      void Promise.resolve().then(async () => {
        const { data, error } = await supabase.auth.getUser();
        if ((currentUser?.uid ?? null) !== expectedUserId) {
          return;
        }
        if (error) {
          const status =
            typeof error === 'object' && error !== null && 'status' in error
              ? Number((error as { status?: unknown }).status)
              : NaN;
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code?: unknown }).code || '').toLowerCase()
              : '';
          if (status === 401 || code === 'bad_jwt' || code === 'session_not_found') {
            await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
            applyPortalAuthState(null);
          }
          return;
        }
        if (data.user?.id === expectedUserId) {
          applyPortalAuthState(data.user);
        }
      }).catch((error) => {
        console.warn('Could not validate restored client session:', error);
      });
    }
  });

  // Surface PKCE exchange or OAuth redirect initialization errors instead of
  // silently emitting INITIAL_SESSION(null).
  void supabase.auth
    .initialize()
    .then((result) => {
      const initError = result?.error;
      if (initError && !currentUser) {
        const details = extractSupabaseErrorDetails(initError);
        const formatted = formatOAuthCallbackErrorMessage({
          error: details.code || undefined,
          errorCode: details.code || undefined,
          errorDescription: details.message || undefined,
        });
        if (!pendingOAuthCallbackError) {
          pendingOAuthCallbackError = formatted;
        }
        if (!lastAuthNotice) {
          lastAuthNotice = pendingOAuthCallbackError;
        }
        portalOAuthNoticeRenderer?.();
      }
    })
    .catch((err) => {
      console.warn('Supabase auth initialization check failed:', err);
    })
    .finally(() => {
      // Release only after Supabase has completed the PKCE callback exchange.
      clearClientOAuthFlowLockAfterCallback();
    });
} else {
  authReady = true;
}

// ============================================================================
// 6. HOMEPAGE & PORTAL SUBMIT BRIEF FORM
// ============================================================================
interface SelectedAttachment {
  file: File;
  name: string;
  sizeLabel: string;
  isImage: boolean;
  ext: string;
  objectUrl: string | null;
  dimensions: string;
}

function initBriefSubmissionForm(): void {
  const form = document.getElementById('projectBriefForm') as HTMLFormElement | null;
  if (!form) return;

  const authGateBanner = document.getElementById('briefAuthGateBanner');
  const feedback = document.getElementById('briefFormFeedback');
  const submitBtn = document.getElementById('submitBriefBtn') as HTMLButtonElement | null;
  const submitBtnText = document.getElementById('submitBtnText');
  const submitBtnIcon = document.getElementById('submitBtnIcon');

  const clientNameInput = document.getElementById('clientNameInput') as HTMLInputElement | null;
  const clientNameErrorEl = document.getElementById('clientNameError');
  const titleInput = document.getElementById('briefTitleInput') as HTMLInputElement | null;
  const titleErrorEl = document.getElementById('briefTitleError');
  const descInput = document.getElementById('projectScopeDesc') as HTMLTextAreaElement | null;
  const descErrorEl = document.getElementById('projectScopeDescError');
  const serviceInput = document.getElementById('briefProduct') as HTMLInputElement | null;
  const itemsInput = document.getElementById('briefNumberOfItems') as HTMLInputElement | null;
  const itemsErrorEl = document.getElementById('briefNumberOfItemsError');
  const complexitySelect = document.getElementById('briefArtworkComplexity') as HTMLSelectElement | null;
  const complexityErrorEl = document.getElementById('briefArtworkComplexityError');
  const complexityButtonsEl = document.getElementById('briefComplexityButtons');
  const methodInput = document.getElementById('briefPrintMethod') as HTMLInputElement | null;
  const specsInput = document.getElementById('briefDimensions') as HTMLInputElement | null;
  const turnaroundSelect = document.getElementById('briefTurnaround') as HTMLSelectElement | null;
  const selectedPackageInput = document.getElementById('briefSelectedPackageInput') as HTMLInputElement | null;

  const fileInput = document.getElementById('briefFileAttachment') as HTMLInputElement | null;
  const fileDropzone = document.getElementById('briefFileDropzone');
  const fileLabelText = document.getElementById('briefFileLabelText');
  const fileErrorEl = document.getElementById('briefFileError');
  const attachedFilesList = document.getElementById('briefAttachedFilesList');
  const clearAllFilesBtn = document.getElementById('briefFilesClearAllBtn');

  let selectedFiles: SelectedAttachment[] = [];
  let isSubmittingBrief = false;

  // Custom Service Dropdown is fully managed and polished by agency-animations.js

  function setFieldError(
    input: HTMLElement | null,
    errorEl: HTMLElement | null,
    message: string
  ): void {
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.classList.remove('border-[#b9d7c7]', 'focus:border-[#17b978]', 'bg-[#ffffff]');
      input.classList.add(
        'border-[#dc2626]',
        'focus:border-[#ef4444]',
        'ring-1',
        'ring-[#ef4444]/40',
        'bg-[#ffffff]'
      );
    }
    if (errorEl) {
      errorEl.innerHTML = '';
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-circle-exclamation text-[10px] shrink-0';
      icon.setAttribute('aria-hidden', 'true');
      const textSpan = document.createElement('span');
      textSpan.textContent = message;
      errorEl.appendChild(icon);
      errorEl.appendChild(textSpan);
      errorEl.classList.remove('hidden');
      errorEl.classList.add('flex');
    }
  }

  function clearFieldError(input: HTMLElement | null, errorEl: HTMLElement | null): void {
    if (input) {
      input.removeAttribute('aria-invalid');
      input.classList.remove(
        'border-[#dc2626]',
        'focus:border-[#ef4444]',
        'ring-1',
        'ring-[#ef4444]/40'
      );
      input.classList.add('border-[#b9d7c7]', 'focus:border-[#17b978]', 'bg-[#ffffff]');
    }
    if (errorEl) {
      errorEl.innerHTML = '';
      errorEl.classList.add('hidden');
      errorEl.classList.remove('flex');
    }
  }

  function validateTitle(): boolean {
    if (!titleInput) return true;
    const val = titleInput.value.trim();
    if (!val) {
      setFieldError(titleInput, titleErrorEl, 'Please enter a brief title.');
      return false;
    }
    if (val.length < 3) {
      setFieldError(titleInput, titleErrorEl, 'Brief title must be at least 3 characters.');
      return false;
    }
    if (val.length > 160) {
      setFieldError(titleInput, titleErrorEl, 'Brief title must be 160 characters or fewer.');
      return false;
    }
    clearFieldError(titleInput, titleErrorEl);
    return true;
  }

  function validateName(): boolean {
    if (!clientNameInput) return true;
    const val = clientNameInput.value.trim();
    if (!val) {
      setFieldError(clientNameInput, clientNameErrorEl, 'Please enter your name.');
      return false;
    }
    if (val.length > 120) {
      setFieldError(clientNameInput, clientNameErrorEl, 'Name must be 120 characters or fewer.');
      return false;
    }
    clearFieldError(clientNameInput, clientNameErrorEl);
    return true;
  }

  function validateDescription(): boolean {
    if (!descInput) return false;
    const val = descInput.value.trim();
    if (!val) {
      setFieldError(descInput, descErrorEl, 'Please describe your project requirements.');
      return false;
    }
    if (val.length < 10) {
      setFieldError(
        descInput,
        descErrorEl,
        'Please provide at least 10 characters about your artwork or print specs.'
      );
      return false;
    }
    if (val.length > 3000) {
      setFieldError(
        descInput,
        descErrorEl,
        'Project description must be 3,000 characters or fewer.'
      );
      return false;
    }
    clearFieldError(descInput, descErrorEl);
    return true;
  }

  if (titleInput) {
    ['input', 'change', 'blur'].forEach((evt) => {
      titleInput.addEventListener(evt, () => {
        validateTitle();
      });
    });
  }

  if (clientNameInput) {
    ['input', 'change', 'blur'].forEach((evt) => {
      clientNameInput.addEventListener(evt, () => {
        validateName();
      });
    });
  }

  if (descInput) {
    ['input', 'change', 'blur'].forEach((evt) => {
      descInput.addEventListener(evt, () => {
        validateDescription();
      });
    });
  }

  const orderFields = bindSharedBriefOrderFields({
    itemsInput,
    itemsErrorEl,
    complexitySelect,
    complexityErrorEl,
    complexityButtonsWrapEl: complexityButtonsEl,
    setFieldError,
    clearFieldError,
  });

  // ==========================================
  // LOCALSTORAGE AUTO-SAVE DRAFT FEATURE
  // ==========================================
  const AUTOSAVE_KEY = 'press_ready_art_brief_autosave';

  function saveBriefDraftToLocalStorage(): void {
    try {
      const draft = {
        title: titleInput?.value || '',
        clientName: clientNameInput?.value || '',
        description: descInput?.value || '',
        service: serviceInput?.value || '',
        numberOfItems: itemsInput?.value || '1',
        artworkComplexity: complexitySelect?.value || '',
        printMethod: methodInput?.value || '',
        specs: specsInput?.value || '',
        turnaround: turnaroundSelect?.value || '',
        selectedPackage: selectedPackageInput?.value || '',
        savedAt: Date.now(),
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(draft));
    } catch (_e) {
      // Ignore
    }
  }

  function restoreBriefDraftFromLocalStorage(): void {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return;

      if (titleInput && !titleInput.value.trim() && draft.title) {
        titleInput.value = draft.title;
      }
      if (clientNameInput && !clientNameInput.value.trim() && draft.clientName) {
        clientNameInput.value = draft.clientName;
      }
      if (descInput && !descInput.value.trim() && draft.description) {
        descInput.value = draft.description;
      }
      const hasDefaultServiceAttr = Boolean(serviceInput?.dataset?.defaultService?.trim());
      if (serviceInput && !hasDefaultServiceAttr && !serviceInput.value && draft.service) {
        serviceInput.value = draft.service;
        serviceInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (itemsInput && (!itemsInput.value || itemsInput.value === '1') && draft.numberOfItems) {
        itemsInput.value = draft.numberOfItems;
      }
      if (complexitySelect && !complexitySelect.value && draft.artworkComplexity) {
        complexitySelect.value = draft.artworkComplexity;
        orderFields.syncComplexityButtons();
      }
      if (methodInput && !methodInput.value.trim() && draft.printMethod) {
        methodInput.value = draft.printMethod;
      }
      if (specsInput && !specsInput.value.trim() && draft.specs) {
        specsInput.value = draft.specs;
      }
      if (turnaroundSelect && draft.turnaround) {
        turnaroundSelect.value = draft.turnaround;
      }
      if (selectedPackageInput && !selectedPackageInput.value.trim() && draft.selectedPackage) {
        selectedPackageInput.value = draft.selectedPackage;
      }

      if (feedback && (draft.title || draft.description)) {
        feedback.className =
          'mb-6 p-3.5 rounded-2xl text-xs font-medium bg-[#e4fef1] text-[#0b7a4b] border border-[#a7dfc0] flex items-center justify-between gap-2';
        feedback.innerHTML = `
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-cloud-arrow-down text-sm text-[#17b978]" aria-hidden="true"></i>
            <span>Restored your previously saved project brief draft from local storage.</span>
          </div>
          <button type="button" id="clearAutoSaveDraftBtn" class="text-[11px] underline text-[#567365] hover:text-[#dc2626] cursor-pointer">Discard Draft</button>
        `;
        document.getElementById('clearAutoSaveDraftBtn')?.addEventListener('click', () => {
          localStorage.removeItem(AUTOSAVE_KEY);
          form.reset();
          const resetStartedAt = form.querySelector<HTMLInputElement>('input[name="formStartedAt"]');
          if (resetStartedAt) resetStartedAt.value = String(Date.now());
          orderFields.resetDefaults();
          feedback.className = 'hidden';
        });
      }
    } catch (_e) {
      // Ignore
    }
  }

  const autoSaveInputs = [
    titleInput,
    clientNameInput,
    descInput,
    serviceInput,
    itemsInput,
    complexitySelect,
    methodInput,
    specsInput,
    turnaroundSelect,
    selectedPackageInput,
  ];
  autoSaveInputs.forEach((el) => {
    if (!el) return;
    ['input', 'change', 'blur'].forEach((evt) => {
      el.addEventListener(evt, () => {
        saveBriefDraftToLocalStorage();
      });
    });
  });

  restoreBriefDraftFromLocalStorage();

  function renderAuthBanner(user: PortalUser | null): void {
    if (!authGateBanner) return;
    authGateBanner.innerHTML = '';

    if (!authReady) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#e4fef1] border border-[#d4e6dc] text-xs text-[#3d5a4c]';
      authGateBanner.textContent = 'Checking authentication status...';
      return;
    }

    if (!user) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#e4fef1] border border-[#8ccaa9] flex flex-col sm:flex-row sm:items-center justify-between gap-3';
      const infoDiv = document.createElement('div');
      infoDiv.innerHTML = `
        <p class="text-xs font-semibold text-[#0f3325]">Sign in required to submit a brief</p>
        <p class="text-[11px] text-[#3d5a4c] mt-0.5">Your brief, reference files, live status, and studio conversation will be attached securely to your account.</p>
      `;
      const btnGroup = document.createElement('div');
      btnGroup.className = 'flex items-center gap-2 shrink-0 flex-wrap';

      const emailBtn = document.createElement('button');
      emailBtn.type = 'button';
      emailBtn.className =
        'px-4 py-2.5 rounded-full btn-emerald-gradient text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978]';
      emailBtn.innerHTML = '<i class="fa-regular fa-envelope"></i><span>Email &amp; Code</span>';
      emailBtn.addEventListener('click', () => {
        showAuthModal();
      });

      const bannerNotice = document.createElement('p');
      bannerNotice.className =
        'hidden w-full text-xs text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2';
      bannerNotice.setAttribute('role', 'alert');

      const showBannerNotice = (msg: string | null) => {
        if (msg) {
          bannerNotice.textContent = msg;
          bannerNotice.classList.remove('hidden');
        } else {
          bannerNotice.textContent = '';
          bannerNotice.classList.add('hidden');
        }
      };

      const googleBtn = document.createElement('button');
      googleBtn.type = 'button';
      googleBtn.className =
        'px-4 py-2.5 rounded-full bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-[#0f3325] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
      googleBtn.innerHTML = '<i class="fa-brands fa-google text-[#0b7a4b]"></i><span>Google</span>';
      googleBtn.addEventListener('click', async () => {
        showBannerNotice(null);
        googleBtn.disabled = true;
        await triggerGoogleSignIn();
        googleBtn.disabled = false;
        if (lastAuthNotice) showBannerNotice(lastAuthNotice);
      });

      const linkedInBtn = document.createElement('button');
      linkedInBtn.type = 'button';
      linkedInBtn.className =
        'px-4 py-2.5 rounded-full bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-[#0f3325] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
      linkedInBtn.innerHTML = '<i class="fa-brands fa-linkedin text-[#0a66c2]"></i><span>LinkedIn</span>';
      linkedInBtn.addEventListener('click', async () => {
        showBannerNotice(null);
        linkedInBtn.disabled = true;
        await triggerLinkedInSignIn();
        linkedInBtn.disabled = false;
        if (lastAuthNotice) showBannerNotice(lastAuthNotice);
      });

      btnGroup.appendChild(emailBtn);
      btnGroup.appendChild(googleBtn);
      btnGroup.appendChild(linkedInBtn);

      authGateBanner.appendChild(infoDiv);
      authGateBanner.appendChild(btnGroup);
      authGateBanner.appendChild(bannerNotice);
      if (pendingOAuthCallbackError) {
        showBannerNotice(pendingOAuthCallbackError);
      }
    } else if (!isVerifiedClientIdentity(user)) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#fffaf0] border border-[#ead7a8] text-xs text-[#513b0b] space-y-1';
      authGateBanner.innerHTML =
        '<p class="font-semibold">Verified email required before submitting a brief</p><p class="text-[11px] text-[#6d5a2d]">Please sign in with a verified Email code/email OTP, Google, or LinkedIn account matching your email address.</p>';
    } else {
      authGateBanner.className =
        'mb-5 px-4 py-3 rounded-2xl bg-[#e4fef1] border border-[#b9e6cc] flex flex-wrap items-center justify-between gap-2 text-xs';
      const left = document.createElement('div');
      left.className = 'flex items-center gap-2 text-[#3d5a4c]';
      left.innerHTML = `<i class="fa-solid fa-circle-check text-[#0b7a4b]"></i><span>Submitting as <strong class="text-[#0f3325]"></strong></span>`;
      const strong = left.querySelector('strong');
      if (strong) {
        strong.textContent = `${user.displayName || 'Client'} (${user.email || ''})`;
      }
      const portalLink = document.createElement('a');
      portalLink.href = '/your-order';
      portalLink.className = 'text-[#009FE3] hover:underline font-semibold text-xs';
      portalLink.textContent = 'View My Briefs →';
      authGateBanner.appendChild(left);
      authGateBanner.appendChild(portalLink);

      if (feedback && feedback.textContent?.includes('Sign-in popup')) {
        feedback.className = 'hidden';
      }
      if (clientNameInput && !clientNameInput.value.trim() && user.displayName) {
        clientNameInput.value = user.displayName.slice(0, 120);
      }
    }
  }

  onPortalAuthChange((user) => {
    renderAuthBanner(user);
    if (user) {
      try {
        const savedDraft = sessionStorage.getItem('pending_brief_draft');
        if (savedDraft) {
          const draft = JSON.parse(savedDraft);
          if (titleInput && !titleInput.value.trim() && draft.briefTitle) {
            titleInput.value = draft.briefTitle;
          }
          if (clientNameInput && !clientNameInput.value.trim() && draft.clientName) {
            clientNameInput.value = draft.clientName;
          }
          if (descInput && !descInput.value.trim() && draft.description) {
            descInput.value = draft.description;
          }
          if (serviceInput && draft.service) {
            serviceInput.value = draft.service;
            serviceInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (itemsInput && draft.numberOfItems) {
            itemsInput.value = String(draft.numberOfItems);
          }
          if (complexitySelect && draft.artworkComplexity) {
            complexitySelect.value = draft.artworkComplexity;
            orderFields.syncComplexityButtons();
          }
          sessionStorage.removeItem('pending_brief_draft');
        }
      } catch (_e) {
        // Ignore session draft errors
      }
    }
  });

  function isPreviewableImage(file: File): boolean {
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(file.name || '');
  }

  function getFileExtensionBadge(filename: string): string {
    const extMatch = (filename || '').match(/\.([a-z0-9]+)$/i);
    return extMatch ? extMatch[1].toUpperCase().slice(0, 4) : 'FILE';
  }

  function revokeUrls(): void {
    selectedFiles.forEach((item) => {
      if (item.objectUrl) {
        try {
          URL.revokeObjectURL(item.objectUrl);
        } catch (_e) {
          // Ignore
        }
      }
    });
  }

  function renderSelectedFiles(): void {
    if (!attachedFilesList || !fileLabelText) return;
    if (!selectedFiles.length) {
      fileLabelText.textContent =
        'Attach reference artwork (.PNG, .JPG, .SVG, .PDF, .AI)';
      attachedFilesList.innerHTML = '';
      attachedFilesList.classList.add('hidden');
      attachedFilesList.classList.remove('grid');
      if (clearAllFilesBtn) clearAllFilesBtn.classList.add('hidden');
      return;
    }

    const imageCount = selectedFiles.filter((f) => f.isImage).length;
    fileLabelText.textContent = `${selectedFiles.length} file${
      selectedFiles.length > 1 ? 's' : ''
    } selected${imageCount > 0 ? ` (${imageCount} image preview${imageCount > 1 ? 's' : ''})` : ''}`;

    attachedFilesList.innerHTML = '';
    attachedFilesList.classList.remove('hidden');
    attachedFilesList.classList.add('grid');
    if (clearAllFilesBtn) clearAllFilesBtn.classList.remove('hidden');

    selectedFiles.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className =
        'group relative flex items-center gap-3 p-2.5 rounded-xl bg-[#e4fef1] border border-[#b9d7c7]';

      const thumbContainer = document.createElement('div');
      thumbContainer.className =
        'w-14 h-14 rounded-lg bg-white border border-[#d4e6dc] flex items-center justify-center overflow-hidden shrink-0 relative';

      const metaDimensions = document.createElement('span');
      metaDimensions.className = 'text-[10px] text-[#567365]';
      metaDimensions.textContent = item.dimensions
        ? `${item.sizeLabel} · ${item.dimensions}`
        : item.sizeLabel;

      if (item.isImage && item.objectUrl) {
        const img = document.createElement('img');
        img.src = item.objectUrl;
        img.alt = `Preview of ${item.name}`;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.className = 'w-full h-full object-cover';
        img.addEventListener('load', () => {
          if (img.naturalWidth && img.naturalHeight) {
            item.dimensions = `${img.naturalWidth}×${img.naturalHeight}px`;
            metaDimensions.textContent = `${item.sizeLabel} · ${item.dimensions}`;
          }
        });
        thumbContainer.appendChild(img);

        const badge = document.createElement('span');
        badge.className =
          'absolute bottom-0.5 right-0.5 px-1 rounded bg-[#e4fef1] border border-[#a7dfc0] text-[8px] font-mono font-bold text-[#0b7a4b] uppercase';
        badge.textContent = item.ext;
        thumbContainer.appendChild(badge);
      } else {
        thumbContainer.innerHTML = `
          <div class="flex flex-col items-center justify-center text-center">
            <i class="fa-regular fa-file-lines text-[#0b7a4b] text-base mb-0.5"></i>
            <span class="text-[9px] font-mono font-bold text-[#0f3325] uppercase">${item.ext}</span>
          </div>
        `;
      }

      const infoCol = document.createElement('div');
      infoCol.className = 'min-w-0 flex-1';

      const titleRow = document.createElement('p');
      titleRow.className = 'text-xs font-semibold text-[#0f3325] truncate';
      titleRow.title = item.name;
      titleRow.textContent = item.name;

      const subRow = document.createElement('div');
      subRow.className = 'flex items-center gap-1.5 mt-0.5 flex-wrap';
      subRow.appendChild(metaDimensions);

      infoCol.appendChild(titleRow);
      infoCol.appendChild(subRow);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className =
        'w-7 h-7 rounded-lg bg-white hover:bg-[#fef2f2] border border-[#d4e6dc] text-[#567365] hover:text-[#dc2626] flex items-center justify-center shrink-0 cursor-pointer transition-colors';
      removeBtn.setAttribute('aria-label', `Remove ${item.name}`);
      removeBtn.innerHTML = '<i class="fa-solid fa-xmark text-xs"></i>';
      removeBtn.addEventListener('click', () => {
        if (item.objectUrl) {
          try {
            URL.revokeObjectURL(item.objectUrl);
          } catch (_e) {
            // Ignore
          }
        }
        selectedFiles.splice(idx, 1);
        if (fileInput && !selectedFiles.length) fileInput.value = '';
        renderSelectedFiles();
      });

      card.appendChild(thumbContainer);
      card.appendChild(infoCol);
      card.appendChild(removeBtn);
      attachedFilesList.appendChild(card);
    });
  }

  function showBriefFileError(msg: string): void {
    if (!fileErrorEl) return;
    if (!msg) {
      fileErrorEl.textContent = '';
      fileErrorEl.classList.add('hidden');
      fileErrorEl.classList.remove('flex');
      return;
    }
    fileErrorEl.innerHTML = '';
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-circle-exclamation text-xs mt-0.5 shrink-0';
    icon.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = msg;
    fileErrorEl.append(icon, span);
    fileErrorEl.classList.remove('hidden');
    fileErrorEl.classList.add('flex');
  }

  function handleIncomingFiles(fileList: FileList | null): void {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    showBriefFileError('');

    const rejectedMessages: string[] = [];
    for (const f of incoming) {
      if (selectedFiles.length >= 10) {
        rejectedMessages.push('Maximum of 10 reference files allowed per brief.');
        break;
      }
      const check = validateClientUploadFile(f);
      if (!check.valid) {
        rejectedMessages.push(check.error);
        continue;
      }
      const isImg = isPreviewableImage(f);
      selectedFiles.push({
        file: f,
        name: f.name,
        sizeLabel: formatFileSize(f.size),
        isImage: isImg,
        ext: getFileExtensionBadge(f.name),
        objectUrl: isImg ? URL.createObjectURL(f) : null,
        dimensions: '',
      });
    }
    if (rejectedMessages.length) {
      showBriefFileError(rejectedMessages[0]);
    }
    renderSelectedFiles();
  }

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      handleIncomingFiles(fileInput.files);
    });
  }

  if (clearAllFilesBtn) {
    clearAllFilesBtn.addEventListener('click', () => {
      revokeUrls();
      selectedFiles = [];
      showBriefFileError('');
      if (fileInput) fileInput.value = '';
      renderSelectedFiles();
    });
  }

  if (fileDropzone) {
    ['dragenter', 'dragover'].forEach((evtName) => {
      fileDropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        fileDropzone.classList.add('border-[#17b978]', 'bg-[#e4fef1]');
      });
    });
    ['dragleave', 'drop'].forEach((evtName) => {
      fileDropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        fileDropzone.classList.remove('border-[#17b978]', 'bg-[#e4fef1]');
      });
    });
    fileDropzone.addEventListener('drop', (e) => {
      const dt = (e as DragEvent).dataTransfer;
      if (dt?.files?.length) {
        handleIncomingFiles(dt.files);
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmittingBrief) return;

    const honeypot = form.querySelector<HTMLInputElement>('input[name="website"]');
    const startedAtInput = form.querySelector<HTMLInputElement>('input[name="formStartedAt"]');
    const elapsedMs = startedAtInput?.value
      ? Date.now() - Number(startedAtInput.value)
      : Number.POSITIVE_INFINITY;
    if (honeypot?.value.trim() || elapsedMs < 1500) {
      if (feedback) {
        feedback.className =
          'mb-6 p-4 rounded-2xl text-xs font-medium bg-[#fff7ed] text-[#9a3412] border border-[#fdba74]';
        feedback.textContent = 'Your submission could not be verified. Please wait a moment and try again.';
      }
      return;
    }
    try {
      const lastSubmission = Number(localStorage.getItem('pra_brief_last_submission') || '0');
      if (lastSubmission && Date.now() - lastSubmission < 60000) {
        if (feedback) {
          feedback.className =
            'mb-6 p-4 rounded-2xl text-xs font-medium bg-[#fff7ed] text-[#9a3412] border border-[#fdba74]';
          feedback.textContent = 'Please wait one minute before submitting another brief.';
        }
        return;
      }
    } catch (_error) {
      // Storage may be unavailable in privacy mode; continue without local throttling.
    }

    if (!isVerifiedClientIdentity(currentUser)) {
      try {
        sessionStorage.setItem(
          'pending_brief_draft',
          JSON.stringify({
            briefTitle: titleInput?.value || '',
            clientName: clientNameInput?.value || '',
            service: serviceInput?.value || '',
            numberOfItems: itemsInput?.value || '1',
            artworkComplexity: complexitySelect?.value || '',
            description: descInput?.value || '',
          })
        );
      } catch (_e) {
        // Ignore session storage errors
      }
      if (!currentUser) {
        showAuthModal();
      }
      if (feedback) {
        feedback.className =
          'mb-6 p-4 rounded-2xl text-xs font-medium bg-[#e4fef1] text-[#0f3325] border border-[#2cd48b] flex items-center gap-2.5';
        feedback.textContent = currentUser
          ? 'A verified email account is required to submit a project brief.'
          : 'Please sign in with Email, Google, or LinkedIn to submit your project brief.';
      }
      return;
    }

    const activeUser = currentUser;
    if (!activeUser) return;

    const titleOk = validateTitle();
    const nameOk = validateName();
    const itemsVal = orderFields.validateItems();
    const complexityVal = orderFields.validateComplexity();
    const descOk = validateDescription();
    if (!titleOk) {
      titleInput?.focus();
      return;
    }
    if (!nameOk) {
      clientNameInput?.focus();
      return;
    }
    if (itemsVal === null) {
      itemsInput?.focus();
      return;
    }
    if (complexityVal === null) {
      (complexityButtonsEl?.querySelector('button') as HTMLButtonElement | null)?.focus();
      return;
    }
    if (!descOk) {
      descInput?.focus();
      return;
    }

    const description = (descInput?.value.trim() || '').slice(0, 3000);
    const rawTitle = titleInput?.value.trim() || '';
    const title = (rawTitle || deriveTitleFromDescription('', description)).slice(0, 160);
    const serviceCategory = (serviceInput?.value.trim() || '').slice(0, 120);
    const turnaroundVal = (turnaroundSelect?.value.trim() || '').slice(0, 120);
    const selectedPkgVal = (selectedPackageInput?.value.trim() || '').slice(0, 120);
    const printMethod = (methodInput?.value.trim() || turnaroundVal || '').slice(0, 120);
    const specs = (
      specsInput?.value.trim() ||
      (selectedPkgVal ? `Package: ${selectedPkgVal}` : '') ||
      ''
    ).slice(0, 500);

    const typedName = clientNameInput?.value.trim() || '';
    const clientName = (
      typedName ||
      activeUser.displayName?.trim() ||
      activeUser.email?.trim().split('@')[0] ||
      'Client'
    ).slice(0, 120);
    const clientEmail = (activeUser.email || '').trim().toLowerCase().slice(0, 180);

    const briefId = crypto.randomUUID();
    const briefPath = `briefs/${briefId}`;

    isSubmittingBrief = true;
    if (submitBtn) submitBtn.disabled = true;
    if (submitBtnText) submitBtnText.textContent = 'Submitting Brief...';
    if (submitBtnIcon) submitBtnIcon.className = 'fa-solid fa-circle-notch fa-spin text-xs';
    if (feedback) feedback.className = 'hidden';

    try {
      // Business Rule: One-active-unpaid-brief restriction
      const unpaidBrief = await checkOutstandingPayment(activeUser.uid);
      if (unpaidBrief) {
        showOutstandingPaymentModal(unpaidBrief);
        return;
      }

      const supabaseBriefInsert = buildSupabaseBriefInsertPayload(briefId, {
        clientUid: activeUser.uid,
        clientName,
        clientEmail,
        title,
        description,
        serviceCategory,
        printMethod,
        specs,
        numberOfItems: itemsVal,
        artworkComplexity: complexityVal,
      });

      try {
        await createBrief(supabaseBriefInsert);
        void sendBriefReceivedEmail({
          briefId,
          title,
          description,
          clientName,
          clientEmail,
          serviceCategory,
          printMethod,
          specs,
          numberOfItems: itemsVal,
          artworkComplexity: complexityVal,
        });
        try {
          localStorage.removeItem('press_ready_art_brief_autosave');
        } catch (_e) {
          // Ignore
        }
      } catch (error) {
        if (feedback) {
          feedback.className =
            'mb-6 p-4 rounded-2xl text-xs font-medium bg-[#fef2f2] text-[#991b1b] border border-[#ef4444]/60 block';
          feedback.textContent = describeSupabaseActionError(error, 'save your brief');
        }
        logPortalError(OperationType.CREATE, briefPath, error);
        return;
      }

      // Upload any attached reference files to private Supabase Storage and save metadata in brief_data.referenceFiles
      let storageWarning = '';
      const uploadedReferenceFiles: Array<Record<string, unknown>> = [];
      for (const item of selectedFiles) {
        try {
          const uploaded = await uploadFileToPortalStorage(
            item.file,
            activeUser.uid,
            briefId,
            'reference'
          );
          uploadedReferenceFiles.push({
            id: generateSafeId('file'),
            briefId,
            clientUid: activeUser.uid,
            uploadedByUid: activeUser.uid,
            uploadedByRole: 'client',
            category: 'reference',
            name: item.name.slice(0, 200),
            sizeBytes: Math.min(52428800, Math.max(0, uploaded.sizeBytes || 0)),
            contentType: (uploaded.contentType || 'application/octet-stream').slice(0, 120),
            storagePath: uploaded.storagePath.slice(0, 500),
            bucket: uploaded.bucket,
            createdAt: new Date().toISOString(),
          });
        } catch (storageErr) {
          console.warn('Reference file upload issue:', storageErr);
          storageWarning =
            'Note: One or more reference files could not be uploaded to storage. You can also share file links in the brief conversation.';
        }
      }
      if (uploadedReferenceFiles.length > 0) {
        try {
          await addClientReferenceFiles(briefId, uploadedReferenceFiles);
        } catch (metaErr) {
          console.warn('Reference file metadata sync issue:', metaErr);
        }
      }

      // Create initial conversation message on the brief
      try {
        await addMessage({
          brief_id: briefId,
          sender_id: activeUser.uid,
          sender_name: clientName,
          sender_role: 'client',
          kind: 'message',
          content: description.slice(0, 2000),
          attachments: [],
        });
      } catch (msgErr) {
        console.warn('Initial message creation warning:', msgErr);
      }

      // Record brief submission activity event
      await emitPortalNotification({
        briefId,
        briefTitle: title,
        clientUid: activeUser.uid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'brief_submitted',
        status: 'Brief Submitted',
        title: 'New brief submitted',
        body: formatBriefSummaryWithSpecs(title, clientName, itemsVal, complexityVal),
      });

      try {
        localStorage.setItem('pra_brief_last_submission', String(Date.now()));
      } catch (_error) {
        // Storage may be unavailable in privacy mode.
      }

      form.reset();
      clearFieldError(titleInput, titleErrorEl);
      clearFieldError(clientNameInput, clientNameErrorEl);
      clearFieldError(descInput, descErrorEl);
      orderFields.resetDefaults();
      revokeUrls();
      selectedFiles = [];
      showBriefFileError('');
      renderSelectedFiles();

      const dlLabel = form.querySelector('[data-service-label]');
      const defaultSvc = (serviceInput?.dataset?.defaultService || '').trim();
      if (dlLabel) {
        if (defaultSvc && serviceInput) {
          serviceInput.value = defaultSvc;
          dlLabel.textContent = defaultSvc;
          dlLabel.classList.remove('text-[#64748B]', 'text-[#6b8779]');
          dlLabel.classList.add('text-[#111827]');
        } else {
          dlLabel.textContent = 'Select a service (optional)';
          dlLabel.classList.remove('text-[#111827]', 'text-[#0f3325]');
          dlLabel.classList.add('text-[#64748B]');
        }
      }

      if (feedback) {
        feedback.className =
          'mb-6 p-5 rounded-2xl text-xs font-medium bg-[#e4fef1] text-[#0f3325] border border-[#2cd48b] block';
        feedback.innerHTML = '';

        const titleP = document.createElement('p');
        titleP.className = 'font-semibold text-sm text-[#0f3325]';
        titleP.textContent = `Brief Submitted: “${title}”`;

        const subP = document.createElement('p');
        subP.className = 'text-xs text-[#3d5a4c] mt-1';
        subP.textContent =
          'Your brief has been submitted successfully and is under review by the studio.';

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'mt-3 flex flex-wrap items-center gap-2.5';

        const openLink = document.createElement('a');
        openLink.href = `/your-order?brief=${encodeURIComponent(briefId)}`;
        openLink.className =
          'inline-flex items-center gap-2 px-4 py-2 rounded-full btn-emerald-gradient font-semibold text-xs';
        openLink.innerHTML =
          '<i class="fa-solid fa-folder-open text-xs"></i><span>Open Brief & Conversation</span>';

        actionsDiv.appendChild(openLink);
        feedback.appendChild(titleP);
        feedback.appendChild(subP);

        if (storageWarning) {
          const warnP = document.createElement('p');
          warnP.className = 'mt-2 text-[11px] text-[#854d0e]';
          warnP.textContent = storageWarning;
          feedback.appendChild(warnP);
        }

        feedback.appendChild(actionsDiv);
      }

      showToastNotification({
        id: `brief-submitted-${briefId}`,
        variant: storageWarning ? 'warning' : 'success',
        title: `Brief submitted: ${title}`,
        message: storageWarning
          ? storageWarning
          : 'Your project brief has been received and is now under studio review.',
        durationMs: 7000,
        action: {
          label: 'Open Brief & Conversation',
          href: `/your-order?brief=${encodeURIComponent(briefId)}`,
        },
      });
    } finally {
      isSubmittingBrief = false;
      if (submitBtn) submitBtn.disabled = false;
      if (submitBtnText) submitBtnText.textContent = 'Submit Quick Brief';
      if (submitBtnIcon) submitBtnIcon.className = 'fa-solid fa-paper-plane text-xs';
    }
  });
}

// ============================================================================
// 7. CLIENT BRIEFS PORTAL (brief.html)
// ============================================================================
function initClientPortalDashboard(): void {
  const portalRoot = document.getElementById('clientPortalApp');
  if (!portalRoot) return;

  const pageHeaderEl = document.getElementById('portalPageHeader');
  const authPromptSection = document.getElementById('portalAuthRequiredSection');
  const authVerificationNotice = document.getElementById('portalAuthVerificationNotice');
  const authVerificationText = document.getElementById('portalAuthVerificationText');
  const authVerificationHeadingSpan = authVerificationNotice?.querySelector('p span') as HTMLElement | null;
  const portalGoogleSignInBtn = document.getElementById('portalGoogleSignInBtn') as HTMLButtonElement | null;
  const portalLinkedInSignInBtn = document.getElementById('portalLinkedInSignInBtn') as HTMLButtonElement | null;
  const workspaceSection = document.getElementById('portalWorkspaceSection');
  const ordersSectionHeaderEl = document.getElementById('portalOrdersSectionHeader');
  const statusFilterSelect = document.getElementById(
    'portalStatusFilter'
  ) as HTMLSelectElement | null;

  const briefsLoadingEl = document.getElementById('portalBriefsLoading');
  const briefsErrorEl = document.getElementById('portalBriefsError');
  const briefsEmptyEl = document.getElementById('portalBriefsEmpty');
  const briefsListEl = document.getElementById('portalBriefsList');
  const completedHistoryEl = document.getElementById('portalCompletedHistory');
  const completedToggleBtn = document.getElementById('portalCompletedToggle') as HTMLButtonElement | null;
  const completedChevron = document.getElementById('portalCompletedChevron');
  const completedCountEl = document.getElementById('portalCompletedCount');
  const completedBriefsListEl = document.getElementById('portalCompletedBriefsList');
  let completedHistoryExpanded = false;

  const detailEmptyPlaceholder = document.getElementById('portalDetailPlaceholder');
  const detailContainer = document.getElementById('portalDetailContainer');

  const detailClientNameEl = document.getElementById('detailBriefClientName');
  const detailOrderNumberEl = document.getElementById('detailBriefOrderNumber');
  const detailTitleEl = document.getElementById('detailBriefTitle');
  const detailStatusBadgeEl = document.getElementById('detailBriefStatusBadge');
  const detailTurnaroundBadgeEl = document.getElementById('detailBriefTurnaroundBadge');
  const detailStatusSummaryEl = document.getElementById('detailBriefStatusSummary');
  const clientEditBriefWrap = document.getElementById('clientEditBriefWrap');
  const clientEditBriefBtn = document.getElementById('clientEditBriefBtn') as HTMLButtonElement | null;
  const clientEditBriefForm = document.getElementById('clientEditBriefForm') as HTMLFormElement | null;
  const clientEditBriefTitle = document.getElementById('clientEditBriefTitle') as HTMLInputElement | null;
  const clientEditBriefDescription = document.getElementById('clientEditBriefDescription') as HTMLTextAreaElement | null;
  const clientEditBriefService = document.getElementById('clientEditBriefService') as HTMLInputElement | null;
  const clientEditBriefItems = document.getElementById('clientEditBriefItems') as HTMLInputElement | null;
  const clientEditBriefComplexity = document.getElementById('clientEditBriefComplexity') as HTMLSelectElement | null;
  const clientEditBriefComplexityButtons = document.getElementById('clientEditBriefComplexityButtons');
  const clientEditBriefMethod = document.getElementById('clientEditBriefPrintMethod') as HTMLInputElement | null;
  const clientEditBriefSpecs = document.getElementById('clientEditBriefSpecs') as HTMLInputElement | null;
  const clientEditBriefFeedback = document.getElementById('clientEditBriefError');
  const clientSaveBriefEditBtn = document.getElementById('clientEditBriefSaveBtn') as HTMLButtonElement | null;
  const clientCancelBriefEditBtn = document.getElementById('clientEditBriefCancelBtn') as HTMLButtonElement | null;
  const clientDeleteBriefBtn = document.getElementById('clientDeleteBriefBtn') as HTMLButtonElement | null;
  const clientDeleteBriefHint = document.getElementById('clientDeleteBriefHint');
  const clientDeleteBriefFeedback = document.getElementById('clientDeleteBriefFeedback');
  const detailDescriptionEl = document.getElementById('detailBriefDescription');
  const detailServiceEl = document.getElementById('detailBriefService');
  const detailDeliveryTimeEl = document.getElementById('detailBriefDeliveryTime');
  const detailRevisionsEl = document.getElementById('detailBriefRevisions');

  const clientEditOrderFields = bindSharedBriefOrderFields({
    itemsInput: clientEditBriefItems,
    itemsErrorEl: null,
    complexitySelect: clientEditBriefComplexity,
    complexityErrorEl: null,
    complexityButtonsWrapEl: clientEditBriefComplexityButtons,
    setFieldError: () => {},
    clearFieldError: () => {},
  });

  // Client Delivery Decision Banner (ONLY at Order Delivered)
  const deliveryDecisionBox = document.getElementById('clientDeliveryDecisionBox');
  const previewDeliverablesBtn = document.getElementById(
    'clientPreviewDeliverablesBtn'
  ) as HTMLButtonElement | null;
  const acceptDeliveryBtn = document.getElementById(
    'clientAcceptDeliveryBtn'
  ) as HTMLButtonElement | null;
  const toggleRevisionFormBtn = document.getElementById(
    'clientToggleRevisionBtn'
  ) as HTMLButtonElement | null;
  const revisionForm = document.getElementById('clientRevisionForm') as HTMLFormElement | null;
  const revisionInput = document.getElementById(
    'clientRevisionMessageInput'
  ) as HTMLTextAreaElement | null;
  const revisionErrorEl = document.getElementById('clientRevisionError');
  const decisionFeedbackEl = document.getElementById('clientDecisionFeedback');

  // Files lists & deliverables
  const studioDeliverablesPanel = document.getElementById('clientStudioDeliverablesPanel');
  const referenceFilesListEl = document.getElementById('detailReferenceFilesList');
  const deliverableFilesListEl = document.getElementById('detailDeliverableFilesList');

  // Client Review Section (ONLY when status is Order Completed)
  const reviewSection = document.getElementById('clientReviewSection');
  const savedReviewCard = document.getElementById('clientSavedReviewCard');
  const savedReviewStars = document.getElementById('clientSavedReviewStars');
  const savedReviewHeadline = document.getElementById('clientSavedReviewHeadline');
  const savedReviewComment = document.getElementById('clientSavedReviewComment');
  const savedReviewMeta = document.getElementById('clientSavedReviewMeta');
  const editReviewBtn = document.getElementById('clientEditReviewBtn') as HTMLButtonElement | null;
  const reviewForm = document.getElementById('clientReviewForm') as HTMLFormElement | null;
  const reviewRatingLabel = document.getElementById('clientReviewRatingLabel');
  const reviewHeadlineInput = document.getElementById(
    'clientReviewHeadlineInput'
  ) as HTMLInputElement | null;
  const reviewCommentInput = document.getElementById(
    'clientReviewCommentInput'
  ) as HTMLTextAreaElement | null;
  const reviewErrorEl = document.getElementById('clientReviewError');
  const reviewFeedbackEl = document.getElementById('clientReviewFeedback');
  const cancelReviewEditBtn = document.getElementById(
    'clientCancelReviewEditBtn'
  ) as HTMLButtonElement | null;
  const reviewSubmitBtn = document.getElementById(
    'clientReviewSubmitBtn'
  ) as HTMLButtonElement | null;
  const reviewSubmitText = document.getElementById('clientReviewSubmitText');
  let selectedRating: number = 5;
  let currentBriefReview: {
    id: string;
    rating: number;
    headline?: string;
    comment: string;
    createdAt?: PortalTimestamp;
    updatedAt?: PortalTimestamp;
  } | null = null;
  let reviewsUnsub: Unsubscribe | null = null;

  // Conversation elements
  const messagesListEl = document.getElementById('detailConversationMessages');
  const messageForm = document.getElementById('detailMessageForm') as HTMLFormElement | null;
  const messageInput = document.getElementById('detailMessageInput') as HTMLTextAreaElement | null;
  const messageAttachInput = document.getElementById(
    'detailMessageAttachment'
  ) as HTMLInputElement | null;
  const messageAttachLabel = document.getElementById('detailMessageAttachmentLabel');
  const messageAttachChip = document.getElementById('detailMessageAttachmentChip');
  const messageAttachChipName = document.getElementById('detailMessageAttachmentChipName');
  const messageAttachClearBtn = document.getElementById(
    'detailMessageAttachmentClearBtn'
  ) as HTMLButtonElement | null;
  const messageErrorEl = document.getElementById('detailMessageError');
  const messageSendBtn = document.getElementById('detailMessageSendBtn') as HTMLButtonElement | null;

  const detailFilesErrorEl = document.getElementById('detailFilesError');
  const detailMessagesErrorEl = document.getElementById('detailMessagesError');
  const connectionBannerEl = document.getElementById('portalConnectionBanner');
  const connectionBannerTextEl = document.getElementById('portalConnectionBannerText');
  const retryConnectionBtn = document.getElementById('portalRetryConnectionBtn') as HTMLButtonElement | null;

  let statusFilter: string = 'all';
  let briefs: BriefRecord[] = [];
  let currentDeliverablesList: BriefFileRecord[] = [];
  let currentProofPreviewFiles: BriefFileRecord[] = [];
  let currentReferenceFilesList: BriefFileRecord[] = [];
  let currentRevisionRequestCount = 0;
  const initialUrlParams = new URLSearchParams(window.location.search);
  let selectedBriefId: string | null = initialUrlParams.get('brief');
  let pendingFocusChat = initialUrlParams.get('chat') === '1';
  let subscribedBriefId: string | null = null;
  let subscribedDeliverablesBriefId: string | null = null;
  let resetProofPinsFn: () => void = () => {};

  function focusConversationComposer(): void {
    window.requestAnimationFrame(() => {
      if (messagesListEl) {
        messagesListEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        messagesListEl.scrollTop = messagesListEl.scrollHeight;
      }
      if (messageInput) {
        messageInput.focus({ preventScroll: true });
      }
    });
  }

  let briefsUnsub: Unsubscribe | null = null;
  let filesUnsub: Unsubscribe | null = null;
  let proofPreviewUnsub: Unsubscribe | null = null;
  let deliverablesUnsub: Unsubscribe | null = null;
  let messagesUnsub: Unsubscribe | null = null;
  const messageNodeMap = new Map<string, { el: HTMLElement; ts: number; signature: string }>();
  const serverConfirmedClientUpdatedAtMs = new Map<string, number>();
  const markingMessageReadSet = new Set<string>();

  interface BackendVerificationEntry {
    status: 'idle' | 'verifying' | 'unlocked' | 'locked';
    reason?: string;
    error?: string;
    files: VerifiedDeliverableFileDescriptor[];
    directDownloadEndpoint: string;
  }

  const backendVerificationState = new Map<string, BackendVerificationEntry>();
  const pendingVerificationRequests = new Map<string, Promise<void>>();

  let isSubmittingRevision = false;
  let isAcceptingDelivery = false;
  let isSendingMessage = false;

  const INITIAL_BRIEFS_TIMEOUT_MS = 12_000;
  const REALTIME_UNAVAILABLE_GRACE_MS = 8_000;

  let activeBriefsUserId: string | null = null;
  let briefsSubGeneration = 0;
  let isInitialBriefsLoading = false;
  let hasCompletedInitialBriefsFetch = false;
  let currentBriefsFetchError: string | null = null;
  let isRealtimeUnavailable = false;
  let briefsRequestTimeoutTimer: number | null = null;
  let realtimeGraceTimer: number | null = null;

  function logSnapshotErrorSafely(
    error: unknown,
    operationType: OperationType,
    path: string
  ): void {
    logPortalError(operationType, path, error);
  }

  function clearBriefsLifecycleTimers(): void {
    if (briefsRequestTimeoutTimer !== null) {
      window.clearTimeout(briefsRequestTimeoutTimer);
      briefsRequestTimeoutTimer = null;
    }
    if (realtimeGraceTimer !== null) {
      window.clearTimeout(realtimeGraceTimer);
      realtimeGraceTimer = null;
    }
  }

  function getVisibleBriefsCount(): number {
    return (statusFilter === 'all' ? briefs : briefs.filter((b) => b.status === statusFilter)).length;
  }

  function renderBriefsErrorBanner(message: string | null): void {
    if (!briefsErrorEl) return;
    if (!message) {
      briefsErrorEl.replaceChildren();
      briefsErrorEl.classList.add('hidden');
      return;
    }
    briefsErrorEl.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'flex flex-wrap items-center justify-between gap-3';
    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.id = 'portalBriefsRetryBtn';
    retryBtn.className =
      'px-3 py-1 rounded-full bg-white hover:bg-[#fee2e2] border border-[#ef4444]/60 text-[11px] font-semibold text-[#b91c1c] cursor-pointer transition-colors shrink-0';
    retryBtn.textContent = 'Retry Sync';
    retryBtn.addEventListener('click', () => {
      if (isVerifiedClientIdentity(currentUser)) {
        subscribeToBriefsList(true);
      }
    });
    wrap.append(msgSpan, retryBtn);
    briefsErrorEl.appendChild(wrap);
    briefsErrorEl.classList.remove('hidden');
  }

  function updateConnectionBanner(showBanner: boolean, customMessage?: string): void {
    if (!connectionBannerEl) return;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const shouldShow = showBanner || isOffline;
    if (!shouldShow) {
      connectionBannerEl.classList.add('hidden');
      return;
    }
    if (connectionBannerTextEl) {
      connectionBannerTextEl.textContent =
        customMessage ||
        (isOffline
          ? 'You appear to be offline. Real-time updates will resume automatically when reconnected.'
          : 'Live connection was interrupted. Click Retry Sync to refresh updates.');
    }
    connectionBannerEl.classList.remove('hidden');
  }

  function syncBriefsPanelVisibility(visibleCount: number): void {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const view = resolveBriefsPanelViewState({
      isInitialLoading: isInitialBriefsLoading,
      hasCompletedInitialFetch: hasCompletedInitialBriefsFetch,
      visibleCount,
      fetchErrorMessage: currentBriefsFetchError,
      realtimeUnavailable: isRealtimeUnavailable,
      isOffline,
    });

    if (ordersSectionHeaderEl) ordersSectionHeaderEl.classList.add('hidden');
    if (briefsLoadingEl) briefsLoadingEl.classList.toggle('hidden', !view.showLoading);
    if (briefsEmptyEl) briefsEmptyEl.classList.toggle('hidden', !view.showEmpty);
    if (briefsListEl) {
      briefsListEl.classList.toggle('hidden', view.showLoading || view.showEmpty || visibleCount === 0);
    }
    if (visibleCount === 0 && detailEmptyPlaceholder) {
      detailEmptyPlaceholder.classList.add('hidden');
    }
    renderBriefsErrorBanner(view.showErrorBanner ? currentBriefsFetchError : null);

    if (view.showConnectionBanner) {
      const msg = isOffline
        ? 'You appear to be offline. Real-time updates will resume automatically when reconnected.'
        : currentBriefsFetchError
        ? 'Could not refresh latest updates right now. Click Retry Sync when ready.'
        : 'Real-time updates are temporarily unavailable. Your loaded briefs remain accessible — click Retry Sync to reconnect.';
      updateConnectionBanner(true, msg);
    } else {
      updateConnectionBanner(false);
    }
  }

  function clearStalePortalErrors(): void {
    currentBriefsFetchError = null;
    isRealtimeUnavailable = false;
    renderBriefsErrorBanner(null);
    updateConnectionBanner(false);
    if (detailFilesErrorEl) {
      detailFilesErrorEl.textContent = '';
      detailFilesErrorEl.classList.add('hidden');
    }
    if (detailMessagesErrorEl) {
      detailMessagesErrorEl.textContent = '';
      detailMessagesErrorEl.classList.add('hidden');
    }
  }

  function resetBriefsPanelStates(): void {
    clearBriefsLifecycleTimers();
    briefsSubGeneration += 1;
    isInitialBriefsLoading = false;
    hasCompletedInitialBriefsFetch = false;
    briefs = [];
    if (briefsLoadingEl) briefsLoadingEl.classList.add('hidden');
    if (briefsEmptyEl) briefsEmptyEl.classList.add('hidden');
    if (briefsListEl) briefsListEl.replaceChildren();
    if (completedBriefsListEl) completedBriefsListEl.replaceChildren();
    if (completedHistoryEl) completedHistoryEl.classList.add('hidden');
    clearStalePortalErrors();
  }

  function cleanupSubscriptions(): void {
    clearBriefsLifecycleTimers();
    briefsSubGeneration += 1;
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    if (filesUnsub) {
      filesUnsub();
      filesUnsub = null;
    }
    if (proofPreviewUnsub) {
      proofPreviewUnsub();
      proofPreviewUnsub = null;
    }
    if (deliverablesUnsub) {
      deliverablesUnsub();
      deliverablesUnsub = null;
    }
    if (messagesUnsub) {
      messagesUnsub();
      messagesUnsub = null;
    }
    if (reviewsUnsub) {
      reviewsUnsub();
      reviewsUnsub = null;
    }
    subscribedBriefId = null;
    subscribedDeliverablesBriefId = null;
    currentDeliverablesList = [];
    currentProofPreviewFiles = [];
    currentReferenceFilesList = [];
    messageNodeMap.clear();
    serverConfirmedClientUpdatedAtMs.clear();
    markingMessageReadSet.clear();
    backendVerificationState.clear();
    pendingVerificationRequests.clear();
  }

  function renderPortalAuthNotice(): void {
    if (!authVerificationNotice) return;
    if (!currentUser && pendingOAuthCallbackError) {
      if (authVerificationHeadingSpan) {
        authVerificationHeadingSpan.textContent = 'Social sign-in notice';
      }
      if (authVerificationText) {
        authVerificationText.textContent = pendingOAuthCallbackError;
      }
      authVerificationNotice.classList.remove('hidden');
      return;
    }
    if (currentUser && !isVerifiedClientIdentity(currentUser)) {
      if (authVerificationHeadingSpan) {
        authVerificationHeadingSpan.textContent = 'Verified email required';
      }
      if (authVerificationText) {
        authVerificationText.textContent =
          'Please sign in with a verified email account matching your order to access your briefs.';
      }
      authVerificationNotice.classList.remove('hidden');
      return;
    }
    authVerificationNotice.classList.add('hidden');
  }
  portalOAuthNoticeRenderer = renderPortalAuthNotice;
  renderPortalAuthNotice();

  if (portalGoogleSignInBtn) {
    portalGoogleSignInBtn.addEventListener('click', async () => {
      portalGoogleSignInBtn.disabled = true;
      await triggerGoogleSignIn();
      portalGoogleSignInBtn.disabled = false;
      renderPortalAuthNotice();
    });
  }
  if (portalLinkedInSignInBtn) {
    portalLinkedInSignInBtn.addEventListener('click', async () => {
      portalLinkedInSignInBtn.disabled = true;
      await triggerLinkedInSignIn();
      portalLinkedInSignInBtn.disabled = false;
      renderPortalAuthNotice();
    });
  }

  if (statusFilterSelect) {
    statusFilterSelect.addEventListener('change', () => {
      statusFilter = statusFilterSelect.value;
      renderBriefsList();
    });
  }

  window.addEventListener('online', () => {
    currentBriefsFetchError = null;
    isRealtimeUnavailable = false;
    syncBriefsPanelVisibility(getVisibleBriefsCount());
    if (isVerifiedClientIdentity(currentUser)) {
      subscribeToBriefsList(true);
    }
  });

  window.addEventListener('offline', () => {
    syncBriefsPanelVisibility(getVisibleBriefsCount());
  });

  window.addEventListener('pagehide', () => {
    cleanupSubscriptions();
    clearStalePortalErrors();
  });

  window.addEventListener('pageshow', (event) => {
    clearStalePortalErrors();
    if (
      isVerifiedClientIdentity(currentUser) &&
      (event.persisted || briefsUnsub === null)
    ) {
      subscribeToBriefsList(true);
    }
  });

  retryConnectionBtn?.addEventListener('click', () => {
    clearStalePortalErrors();
    if (isVerifiedClientIdentity(currentUser)) {
      subscribedBriefId = null;
      subscribedDeliverablesBriefId = null;
      subscribeToBriefsList(true);
    }
  });

  function parseReferenceFilesFromBriefData(
    briefId: string,
    clientUid: string,
    briefData: Record<string, unknown>
  ): BriefFileRecord[] {
    const rawList = Array.isArray(briefData.referenceFiles) ? briefData.referenceFiles : [];
    const parsed: BriefFileRecord[] = [];
    rawList.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const rec = entry as Record<string, unknown>;
      const rawPath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
      const rawUrl = typeof rec.downloadUrl === 'string' ? rec.downloadUrl.trim() : '';
      if (!rawPath && !isValidExternalHttpsUrl(rawUrl)) return;
      parsed.push({
        id: typeof rec.id === 'string' && rec.id ? rec.id : `ref_${idx}`,
        briefId,
        clientUid,
        uploadedByUid: typeof rec.uploadedByUid === 'string' ? rec.uploadedByUid : clientUid,
        uploadedByRole: rec.uploadedByRole === 'admin' ? 'admin' : 'client',
        category: 'reference',
        name: typeof rec.name === 'string' && rec.name ? rec.name : 'Reference File',
        sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
        contentType: typeof rec.contentType === 'string' ? rec.contentType : 'application/octet-stream',
        storagePath: rawPath,
        bucket: typeof rec.bucket === 'string' ? rec.bucket : SUPABASE_BUCKETS.references,
        downloadUrl: isValidExternalHttpsUrl(rawUrl) ? rawUrl : '#',
        createdAt: (rec.createdAt as PortalTimestamp) || null,
      });
    });
    return parsed;
  }

  function mapSupabaseBriefToRecord(row: SupabaseBrief, activeUser: PortalUser): BriefRecord {
    const rawBriefData =
      row.brief_data && typeof row.brief_data === 'object' && !Array.isArray(row.brief_data)
        ? stripSensitiveInternalFields(row.brief_data as Record<string, unknown>)
        : {};
    const strippedRow = stripSensitiveInternalFields(row as unknown as Record<string, unknown>);
    const mergedForHelpers: Record<string, unknown> = {
      ...rawBriefData,
      ...strippedRow,
      orderNumber: row.order_number ?? rawBriefData.orderNumber,
      quotedPrice: row.quote_amount ?? rawBriefData.quotedPrice,
      currency: row.currency ?? rawBriefData.currency,
      deliveryTime: row.delivery_time ?? rawBriefData.deliveryTime,
      numberOfRevisions: row.number_of_revisions ?? rawBriefData.numberOfRevisions,
      paymentStatus: row.payment_status,
      paymentLink: row.payment_link ?? rawBriefData.paymentLink,
      revisionNote: row.revision_note ?? rawBriefData.revisionNote,
      acceptedAt: row.accepted_at ?? rawBriefData.acceptedAt,
      acceptedByUid: row.accepted_by ?? rawBriefData.acceptedByUid,
    };

    const quoteInfo = resolveQuotedPrice(mergedForHelpers);
    const normalizedStatus = normalizeBriefStatus(row.status);
    const approved = isDeliveryAccepted(mergedForHelpers);
    const briefUnlocked = canDownloadFinalFiles(mergedForHelpers);
    const clientUid = row.client_id || activeUser.uid;
    const referenceFiles = parseReferenceFilesFromBriefData(row.id, clientUid, rawBriefData);

    return {
      id: row.id,
      orderNumber: resolveBriefOrderNumber(row.id, mergedForHelpers),
      clientUid,
      clientName: row.client_name || (typeof rawBriefData.clientName === 'string' && rawBriefData.clientName) || 'Client',
      clientEmail: row.client_email || '',
      title: (typeof rawBriefData.title === 'string' && rawBriefData.title) || 'Project Brief',
      description: typeof rawBriefData.description === 'string' ? rawBriefData.description : '',
      serviceCategory: typeof rawBriefData.serviceCategory === 'string' ? rawBriefData.serviceCategory : '',
      printMethod: typeof rawBriefData.printMethod === 'string' ? rawBriefData.printMethod : '',
      specs: typeof rawBriefData.specs === 'string' ? rawBriefData.specs : '',
      numberOfItems: parsePositiveWholeNumber(rawBriefData.numberOfItems),
      artworkComplexity: normalizeArtworkComplexity(rawBriefData.artworkComplexity),
      deliveryTime: resolveBriefDeliveryTime(mergedForHelpers),
      numberOfRevisions: resolveBriefNumberOfRevisions(mergedForHelpers),
      revisionsUsed: typeof row.revisions_used === 'number' ? row.revisions_used : 0,
      quotedPrice: quoteInfo.amount,
      currency: quoteInfo.currency,
      paymentLink: typeof row.payment_link === 'string' ? row.payment_link.trim() : '',
      paymentInstructions: typeof row.payment_instructions === 'string' ? row.payment_instructions.trim() : '',
      paid: isOrderPaymentVerified(mergedForHelpers),
      paymentVerified: isOrderPaymentVerified(mergedForHelpers),
      paymentStatus: row.payment_status || '',
      proofApproved: approved,
      acceptanceStatus: approved ? 'accepted' : 'pending',
      proofApprovedAt: row.accepted_at || null,
      proofUrl: typeof rawBriefData.proofUrl === 'string' ? rawBriefData.proofUrl.trim() : '',
      proofImageUrl: typeof rawBriefData.proofImageUrl === 'string' ? rawBriefData.proofImageUrl.trim() : '',
      finalFileUrl: briefUnlocked ? '[verified-via-backend]' : '',
      finalFilesUrl: briefUnlocked ? '[verified-via-backend]' : '',
      revisionFeedback: typeof rawBriefData.revisionFeedback === 'string' ? rawBriefData.revisionFeedback : '',
      revisionNote: typeof row.revision_note === 'string' ? row.revision_note : '',
      status: normalizedStatus,
      lastUpdateSummary:
        (typeof rawBriefData.lastUpdateSummary === 'string' && rawBriefData.lastUpdateSummary) ||
        `Order status: ${normalizedStatus}`,
      createdAt: row.created_at || null,
      startedAt: (rawBriefData.startedAt as PortalTimestamp) || null,
      updatedAt: row.updated_at || null,
      clientDeletedAt: (rawBriefData.clientDeletedAt as PortalTimestamp) || null,
      referenceFiles,
      rawBriefData,
      rawSupabaseRow: row,
    };
  }

  function subscribeToBriefsList(forceReset = false): void {
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    clearBriefsLifecycleTimers();
    if (!isVerifiedClientIdentity(currentUser) || !supabase) return;
    const activeUser = currentUser;
    activeBriefsUserId = activeUser.uid;
    const subGen = ++briefsSubGeneration;
    serverConfirmedClientUpdatedAtMs.clear();

    currentBriefsFetchError = null;
    isRealtimeUnavailable = false;
    if (forceReset || !hasCompletedInitialBriefsFetch) {
      isInitialBriefsLoading = !hasCompletedInitialBriefsFetch || briefs.length === 0;
    }
    syncBriefsPanelVisibility(getVisibleBriefsCount());

    briefsRequestTimeoutTimer = window.setTimeout(() => {
      briefsRequestTimeoutTimer = null;
      if (subGen !== briefsSubGeneration || isPageUnloading || hasCompletedInitialBriefsFetch) {
        return;
      }
      isInitialBriefsLoading = false;
      currentBriefsFetchError =
        'Unable to load briefs right now (connection timed out). Please check your connection or retry sync.';
      syncBriefsPanelVisibility(getVisibleBriefsCount());
    }, INITIAL_BRIEFS_TIMEOUT_MS);

    briefsUnsub = subscribeClientBriefs(
      activeUser.uid,
      (rows) => {
        if (subGen !== briefsSubGeneration || isPageUnloading) return;
        if (briefsRequestTimeoutTimer !== null) {
          window.clearTimeout(briefsRequestTimeoutTimer);
          briefsRequestTimeoutTimer = null;
        }
        isInitialBriefsLoading = false;
        hasCompletedInitialBriefsFetch = true;
        currentBriefsFetchError = null;

        const items: BriefRecord[] = [];
        for (const row of rows) {
          const mapped = mapSupabaseBriefToRecord(row, activeUser);
          if (mapped.clientDeletedAt) continue;
          if (!isClientRecordOwner(row, activeUser)) continue;
          const updatedAtMs = toTimestampMillis(mapped.updatedAt);
          if (updatedAtMs > 0) {
            serverConfirmedClientUpdatedAtMs.set(mapped.id, updatedAtMs);
          }
          items.push(mapped);
        }

        items.sort((a, b) => {
          const tA = toTimestampMillis(a.updatedAt) || toTimestampMillis(a.createdAt);
          const tB = toTimestampMillis(b.updatedAt) || toTimestampMillis(b.createdAt);
          return tB - tA;
        });

        briefs = items;
        renderBriefsList();

        const defaultBrief = briefs.find((brief) => brief.status !== 'Order Completed') || briefs[0];
        if (selectedBriefId) {
          const found = briefs.find((b) => b.id === selectedBriefId);
          if (found) {
            selectBrief(found.id, pendingFocusChat);
            pendingFocusChat = false;
          } else if (defaultBrief) {
            selectBrief(defaultBrief.id);
          } else {
            clearSelectedBriefDetail();
          }
        } else if (defaultBrief) {
          selectBrief(defaultBrief.id);
        } else {
          clearSelectedBriefDetail();
        }
      },
      (error) => {
        if (
          subGen !== briefsSubGeneration ||
          isPageUnloading ||
          isAbortedOrTeardownError(error)
        ) {
          return;
        }
        if (briefsRequestTimeoutTimer !== null) {
          window.clearTimeout(briefsRequestTimeoutTimer);
          briefsRequestTimeoutTimer = null;
        }
        isInitialBriefsLoading = false;
        const friendlyError = describeSupabaseActionError(error, 'load briefs');
        currentBriefsFetchError =
          friendlyError || 'Unable to load briefs right now. Please check your connection or retry sync.';
        syncBriefsPanelVisibility(getVisibleBriefsCount());
        logSnapshotErrorSafely(error, OperationType.LIST, 'briefs(client_id)');
      },
      {
        maxInitialRetries: 1,
        fetchRetryDelayMs: 600,
        onStatusChange: (status: RealtimeSubscriptionStatus) => {
          if (subGen !== briefsSubGeneration || isPageUnloading) return;
          if (isRealtimeConnectingStatus(status)) {
            // Normal initial handshake or automatic reconnection — never treat as error
            return;
          }
          if (status === 'SUBSCRIBED') {
            if (realtimeGraceTimer !== null) {
              window.clearTimeout(realtimeGraceTimer);
              realtimeGraceTimer = null;
            }
            isRealtimeUnavailable = false;
            syncBriefsPanelVisibility(getVisibleBriefsCount());
            return;
          }
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            if (realtimeGraceTimer === null && !isRealtimeUnavailable) {
              realtimeGraceTimer = window.setTimeout(() => {
                realtimeGraceTimer = null;
                if (subGen !== briefsSubGeneration || isPageUnloading) return;
                if (hasCompletedInitialBriefsFetch || (typeof navigator !== 'undefined' && !navigator.onLine)) {
                  isRealtimeUnavailable = true;
                  syncBriefsPanelVisibility(getVisibleBriefsCount());
                }
              }, REALTIME_UNAVAILABLE_GRACE_MS);
            }
          }
        },
      }
    );
  }

  function renderBriefsList(): void {
    if (!briefsListEl) return;
    briefsListEl.innerHTML = '';
    if (completedBriefsListEl) completedBriefsListEl.innerHTML = '';

    const visibleBriefs =
      statusFilter === 'all' ? briefs : briefs.filter((b) => b.status === statusFilter);
    const completedBriefs = visibleBriefs.filter((brief) => brief.status === 'Order Completed');
    const activeBriefs = visibleBriefs.filter((brief) => brief.status !== 'Order Completed');

    if (completedHistoryEl) {
      completedHistoryEl.classList.toggle('hidden', completedBriefs.length === 0);
    }
    if (completedCountEl) completedCountEl.textContent = completedBriefs.length ? `(${completedBriefs.length})` : '';
    if (completedBriefsListEl) {
      if (activeBriefs.length === 0 && completedBriefs.length > 0) {
        completedHistoryExpanded = true;
        if (completedToggleBtn) completedToggleBtn.setAttribute('aria-expanded', 'true');
        if (completedChevron) completedChevron.classList.add('rotate-180');
      }
      completedBriefsListEl.classList.toggle('hidden', !completedHistoryExpanded);
      completedBriefs.forEach((brief) => renderBriefCard(brief, completedBriefsListEl));
    }

    syncBriefsPanelVisibility(visibleBriefs.length);
    if (!visibleBriefs.length) {
      return;
    }

    activeBriefs.forEach((brief) => renderBriefCard(brief, briefsListEl));
  }

  function renderBriefCard(brief: BriefRecord, target: HTMLElement): void {
      const isSelected = brief.id === selectedBriefId;
      const appearance = getStatusAppearance(brief.status);

      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = `w-full text-left p-3 sm:p-3.5 rounded-xl border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978] ${
        isSelected
          ? 'bg-[#e4fef1] border-[#17b978] shadow-xs ring-1 ring-[#17b978]'
          : 'bg-[#ffffff] hover:bg-[#e4fef1] border-[#d4e6dc]'
      }`;

      const topRow = document.createElement('div');
      topRow.className = 'flex items-start justify-between gap-2.5';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'min-w-0 flex-1';

      const orderNumberSpan = document.createElement('span');
      orderNumberSpan.className = 'block font-mono text-[10px] font-bold text-[#095d39] tracking-tight mb-0.5';
      orderNumberSpan.textContent = brief.orderNumber;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'block font-display text-xs sm:text-[13px] font-bold text-[#111111] leading-snug truncate';
      titleSpan.textContent = brief.title;

      titleWrap.appendChild(orderNumberSpan);
      titleWrap.appendChild(titleSpan);

      const statusBadge = document.createElement('span');
      statusBadge.className = `px-2 py-0.5 rounded-full border text-[10px] font-semibold inline-flex items-center gap-1.5 shrink-0 ${appearance.badgeClass}`;
      const statusDot = document.createElement('span');
      statusDot.className = `w-1.5 h-1.5 rounded-full ${appearance.dotClass}`;
      const statusText = document.createElement('span');
      statusText.textContent = getBriefCardStatusLabel(brief.status);
      statusBadge.appendChild(statusDot);
      statusBadge.appendChild(statusText);

      topRow.appendChild(titleWrap);
      topRow.appendChild(statusBadge);

      const updateRow = document.createElement('p');
      updateRow.className = 'mt-1.5 text-[11px] text-[#4B5563] line-clamp-1';
      const timeLabel = formatRelativeOrDate(brief.updatedAt || brief.createdAt);
      const specParts: string[] = [];
      if (brief.numberOfItems) {
        specParts.push(`${brief.numberOfItems} ${brief.numberOfItems === 1 ? 'item' : 'items'}`);
      }
      if (brief.artworkComplexity) {
        specParts.push(brief.artworkComplexity);
      }
      const specPrefix = specParts.length ? `${specParts.join(' · ')} · ` : '';
      updateRow.textContent = `${brief.clientDeletedAt ? 'Client deleted this brief · ' : ''}${specPrefix}${brief.lastUpdateSummary} · ${timeLabel}`;

      itemBtn.appendChild(topRow);
      itemBtn.appendChild(updateRow);

      if (isActiveTurnaroundOrderStatus(brief.status) && !brief.clientDeletedAt) {
        const slaRow = document.createElement('div');
        slaRow.className = 'mt-2 pt-1.5 border-t border-[#e3efe8] flex items-center justify-between gap-2';

        const orderCodeEl = document.createElement('span');
        orderCodeEl.className = 'font-mono text-[10px] font-medium text-[#567365]';
        orderCodeEl.textContent = `${brief.serviceCategory}`;

        const anchorTs = brief.startedAt || brief.createdAt;
        const startMs = toTimestampMillis(anchorTs) || Date.now();
        const timerBadge = document.createElement('span');
        applyTurnaroundBadgeElement(timerBadge, startMs);

        slaRow.append(orderCodeEl, timerBadge);
        itemBtn.appendChild(slaRow);
      }

      itemBtn.addEventListener('click', () => {
        selectBrief(brief.id);
      });

      target.appendChild(itemBtn);
  }

  window.setInterval(() => {
    refreshLiveTurnaroundTimers();
  }, 10_000);

  if (completedToggleBtn) {
    completedToggleBtn.addEventListener('click', () => {
      completedHistoryExpanded = !completedHistoryExpanded;
      completedToggleBtn.setAttribute('aria-expanded', String(completedHistoryExpanded));
      if (completedBriefsListEl) completedBriefsListEl.classList.toggle('hidden', !completedHistoryExpanded);
      if (completedChevron) completedChevron.classList.toggle('rotate-180', completedHistoryExpanded);
    });
  }

  function clearSelectedBriefDetail(): void {
    resetProofPinsFn();
    selectedBriefId = null;
    subscribedBriefId = null;
    subscribedDeliverablesBriefId = null;
    currentDeliverablesList = [];
    currentProofPreviewFiles = [];
    currentReferenceFilesList = [];
    currentRevisionRequestCount = 0;
    messageNodeMap.clear();
    markingMessageReadSet.clear();
    if (filesUnsub) {
      filesUnsub();
      filesUnsub = null;
    }
    if (proofPreviewUnsub) {
      proofPreviewUnsub();
      proofPreviewUnsub = null;
    }
    if (deliverablesUnsub) {
      deliverablesUnsub();
      deliverablesUnsub = null;
    }
    if (messagesUnsub) {
      messagesUnsub();
      messagesUnsub = null;
    }
    if (reviewsUnsub) {
      reviewsUnsub();
      reviewsUnsub = null;
    }
    currentBriefReview = null;
    if (detailEmptyPlaceholder) {
      detailEmptyPlaceholder.classList.toggle('hidden', getVisibleBriefsCount() === 0);
    }
    if (detailContainer) detailContainer.classList.add('hidden');
    if (reviewSection) reviewSection.classList.add('hidden');
  }

  function selectBrief(briefId: string, focusChat = false): void {
    const brief = briefs.find((b) => b.id === briefId);
    if (!brief) return;

    const previousBriefId = selectedBriefId;
    if (previousBriefId !== briefId) {
      if (clientEditBriefForm) clientEditBriefForm.classList.add('hidden');
    }
    selectedBriefId = briefId;
    renderBriefsList();
    renderSelectedBriefDetail(brief);

    if (focusChat) {
      focusConversationComposer();
    }
  }

  window.addEventListener('portal:select-brief', (evt: Event) => {
    const customEvt = evt as CustomEvent<{ briefId?: string; focusChat?: boolean }>;
    if (customEvt.detail?.briefId) {
      selectBrief(customEvt.detail.briefId, Boolean(customEvt.detail.focusChat));
    }
  });

  function renderSelectedBriefDetail(brief: BriefRecord): void {
    if (!isClientRecordOwner(brief, currentUser)) {
      clearSelectedBriefDetail();
      return;
    }

    if (detailEmptyPlaceholder) detailEmptyPlaceholder.classList.add('hidden');
    if (detailContainer) detailContainer.classList.remove('hidden');

    if (detailClientNameEl) detailClientNameEl.textContent = brief.clientName || 'Client';
    if (detailOrderNumberEl) detailOrderNumberEl.textContent = brief.orderNumber;
    if (detailTitleEl) detailTitleEl.textContent = brief.title;
    if (clientDeleteBriefFeedback) clientDeleteBriefFeedback.classList.add('hidden');

    const isPaid = isOrderPaymentVerified(brief);
    const isFinalFilesUnlocked = canDownloadFinalFiles(brief);
    const quoteInfo = resolveQuotedPrice(brief as unknown as Record<string, unknown>);

    const paymentState = resolvePaymentBadgeState(brief);
    const showPayment = paymentState.showCard;

    if (detailStatusBadgeEl) {
      // Show Payment Pending / Quote Ready ONLY inside the dedicated Payment Card
      if (
        showPayment &&
        (brief.status === 'Payment Pending' || brief.status === 'Quote Ready')
      ) {
        detailStatusBadgeEl.className = 'hidden';
        detailStatusBadgeEl.replaceChildren();
      } else {
        const appearance = getStatusAppearance(brief.status);
        detailStatusBadgeEl.className = `px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 ${appearance.badgeClass}`;
        detailStatusBadgeEl.replaceChildren();
        const dot = document.createElement('span');
        dot.className = `w-1.5 h-1.5 rounded-full ${appearance.dotClass}`;
        const label = document.createElement('span');
        label.textContent = getBriefCardStatusLabel(brief.status);
        detailStatusBadgeEl.append(dot, label);
      }
    }

    if (detailTurnaroundBadgeEl) {
      if (isActiveTurnaroundOrderStatus(brief.status) && !brief.clientDeletedAt) {
        const anchorTs = brief.startedAt || brief.createdAt;
        const startMs = toTimestampMillis(anchorTs) || Date.now();
        applyTurnaroundBadgeElement(detailTurnaroundBadgeEl, startMs);
      } else {
        detailTurnaroundBadgeEl.className = 'hidden';
        detailTurnaroundBadgeEl.removeAttribute('data-turnaround-timer');
        detailTurnaroundBadgeEl.textContent = '';
      }
    }

    if (detailStatusSummaryEl) {
      const statusTime = formatRelativeOrDate(brief.updatedAt || brief.createdAt);
      const summaryBody = brief.lastUpdateSummary || `Order status: ${brief.status}`;
      detailStatusSummaryEl.textContent = `${summaryBody} · Updated ${statusTime}`;
    }

    const isOwner = isClientRecordOwner(brief, currentUser);
    const createdAtMs = toTimestampMillis(brief.createdAt);
    const withinEditWindow =
      createdAtMs > 0 && Date.now() >= createdAtMs && Date.now() - createdAtMs < 2 * 60 * 60 * 1000;
    const canClientEdit = Boolean(
      isOwner &&
        !brief.clientDeletedAt &&
        withinEditWindow &&
        brief.status !== 'Order Completed'
    );
    if (clientEditBriefWrap) clientEditBriefWrap.classList.toggle('hidden', !canClientEdit);
    if (!canClientEdit && clientEditBriefForm) clientEditBriefForm.classList.add('hidden');
    const canClientDelete = Boolean(
      isOwner &&
        !brief.clientDeletedAt &&
        withinEditWindow &&
        (brief.status === 'Brief Submitted' || brief.status === 'Brief Reviewed')
    );
    if (clientDeleteBriefBtn) {
      clientDeleteBriefBtn.classList.toggle('hidden', !canClientDelete);
      clientDeleteBriefBtn.disabled = !canClientDelete;
    }
    if (clientDeleteBriefHint) clientDeleteBriefHint.classList.toggle('hidden', !canClientDelete);

    const paymentPanel = document.getElementById('clientPaymentPanel');
    const paymentHeading = document.getElementById('clientPaymentPanelHeading');
    const paymentOrderMeta = document.getElementById('clientPaymentOrderMeta');
    const paymentMsg = document.getElementById('clientPaymentLinkMessage');
    const paymentStatusTag = document.getElementById('clientPaymentPanelStatusTag');
    const paymentStatusLabel = document.getElementById('clientPaymentPanelStatusLabel');
    const paymentQuoteEl = document.getElementById('clientPaymentQuoteAmount');
    const paymentDeliveryEl = document.getElementById('clientPaymentDeliveryTime');
    const paymentRevisionsEl = document.getElementById('clientPaymentRevisions');
    const payNowButton = document.getElementById('clientPayNowBtn') as HTMLAnchorElement | null;
    if (paymentPanel && payNowButton) {
      if (showPayment) {
        paymentPanel.hidden = false;
        paymentPanel.removeAttribute('aria-hidden');
        paymentPanel.classList.remove('hidden');

        const hasValidPayUrl = isValidPaymentUrl(brief.paymentLink);
        if (paymentHeading) {
          paymentHeading.textContent = paymentState.heading;
        }
        if (paymentOrderMeta) {
          const metaParts = [brief.orderNumber, brief.title];
          if (brief.serviceCategory) metaParts.push(brief.serviceCategory);
          paymentOrderMeta.textContent = metaParts.filter(Boolean).join(' · ');
        }
        if (paymentStatusLabel) {
          paymentStatusLabel.textContent = paymentState.badgeLabel;
        } else if (paymentStatusTag) {
          paymentStatusTag.textContent = paymentState.badgeLabel;
        }
        if (paymentQuoteEl) {
          paymentQuoteEl.textContent = quoteInfo.formatted || 'Quoted on payment link';
        }
        if (paymentDeliveryEl) {
          paymentDeliveryEl.textContent = brief.deliveryTime || 'Pending confirmation';
        }
        if (paymentRevisionsEl) {
          paymentRevisionsEl.textContent = brief.numberOfRevisions || 'Pending confirmation';
        }
        if (hasValidPayUrl) {
          payNowButton.href = brief.paymentLink;
          payNowButton.classList.remove('hidden');
          if (paymentMsg) {
            paymentMsg.textContent =
              'Review your invoice summary and delivery terms below, then click Pay Now to complete payment securely.';
          }
        } else {
          payNowButton.removeAttribute('href');
          payNowButton.classList.add('hidden');
          if (paymentMsg) {
            paymentMsg.textContent =
              'Your quote details are ready. Your external Pay Now link will appear here once attached by our team.';
          }
        }
      } else {
        // Completely hide & clear Payment Card once payment is verified (no residual details or empty container)
        paymentPanel.classList.add('hidden');
        paymentPanel.hidden = true;
        paymentPanel.setAttribute('aria-hidden', 'true');
        if (paymentHeading) paymentHeading.textContent = '';
        if (paymentOrderMeta) paymentOrderMeta.textContent = '';
        if (paymentStatusLabel) paymentStatusLabel.textContent = '';
        if (paymentQuoteEl) paymentQuoteEl.textContent = '';
        if (paymentDeliveryEl) paymentDeliveryEl.textContent = '';
        if (paymentRevisionsEl) paymentRevisionsEl.textContent = '';
        if (paymentMsg) paymentMsg.textContent = '';
        payNowButton.removeAttribute('href');
        payNowButton.classList.add('hidden');
      }
    }

    if (detailDescriptionEl) {
      detailDescriptionEl.textContent = brief.description;
    }

    if (detailServiceEl) {
      const selectedService = (brief.serviceCategory || '').trim();
      if (selectedService) {
        detailServiceEl.textContent = selectedService;
        detailServiceEl.className = 'mt-0.5 text-sm sm:text-[15px] font-medium text-[#0f3325]';
      } else {
        detailServiceEl.textContent = 'Not specified';
        detailServiceEl.className = 'mt-0.5 text-sm font-normal text-[#6b8779]';
      }
    }

    if (detailDeliveryTimeEl) {
      if (brief.deliveryTime) {
        detailDeliveryTimeEl.textContent = brief.deliveryTime;
        detailDeliveryTimeEl.className = 'mt-0.5 text-sm sm:text-[15px] font-medium text-[#0f3325]';
      } else {
        detailDeliveryTimeEl.textContent = 'Pending confirmation';
        detailDeliveryTimeEl.className = 'mt-0.5 text-sm font-normal text-[#6b8779]';
      }
    }

    const revAllowance = computeRevisionAllowance(
      brief.numberOfRevisions,
      currentRevisionRequestCount,
      isRevisionStageStatus(brief.status) || Boolean(brief.revisionNote || brief.revisionFeedback)
    );
    if (detailRevisionsEl) {
      if (brief.numberOfRevisions) {
        detailRevisionsEl.textContent = revAllowance.displayText;
        detailRevisionsEl.className = 'mt-0.5 text-sm sm:text-[15px] font-medium text-[#0f3325]';
      } else {
        detailRevisionsEl.textContent = 'Pending confirmation';
        detailRevisionsEl.className = 'mt-0.5 text-sm font-normal text-[#6b8779]';
      }
    }

    // Legacy decision box remains hidden; Ready for Review & Order Delivered both use unified Proof & Delivery Review panel
    if (deliveryDecisionBox) deliveryDecisionBox.classList.add('hidden');

    syncDeliverablesSubscription(brief);
    renderProofApprovalSection(brief);
    renderDeliverablesAccessState(brief);
    if (isFinalFilesUnlocked) {
      void verifyBackendFinalFilesAccess(brief);
    }

    // Client Review Section (ONLY when status is Order Completed)
    if (reviewSection) {
      const isCompleted = brief.status === 'Order Completed';
      reviewSection.classList.toggle('hidden', !isCompleted);
      if (isCompleted) {
        subscribeToBriefReviews(brief);
      } else {
        if (reviewsUnsub) {
          reviewsUnsub();
          reviewsUnsub = null;
        }
        currentBriefReview = null;
      }
    }

    // Refresh client reference files immediately on every brief snapshot update
    currentReferenceFilesList = [...brief.referenceFiles].sort(
      (a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt)
    );
    if (subscribedBriefId === brief.id) {
      renderReferenceFilesCollection(
        referenceFilesListEl,
        currentReferenceFilesList,
        'No reference files uploaded yet.'
      );
    }

    // Ensure files and messages listeners are always attached for the active brief
    if (subscribedBriefId !== brief.id || (!filesUnsub && !messagesUnsub)) {
      subscribeToBriefFilesAndMessages(brief);
    }
  }

  if (clientEditBriefBtn && clientEditBriefForm) {
    clientEditBriefBtn.addEventListener('click', () => {
      const brief = briefs.find((item) => item.id === selectedBriefId);
      if (!brief || clientEditBriefWrap?.classList.contains('hidden')) return;
      if (clientEditBriefTitle) clientEditBriefTitle.value = brief.title;
      if (clientEditBriefDescription) clientEditBriefDescription.value = brief.description;
      if (clientEditBriefService) clientEditBriefService.value = brief.serviceCategory;
      if (clientEditBriefItems) {
        clientEditBriefItems.value = String(brief.numberOfItems ?? 1);
      }
      if (clientEditBriefComplexity) {
        clientEditBriefComplexity.value = brief.artworkComplexity || '';
        clientEditOrderFields.syncComplexityButtons();
      }
      if (clientEditBriefMethod) clientEditBriefMethod.value = brief.printMethod;
      if (clientEditBriefSpecs) clientEditBriefSpecs.value = brief.specs;
      if (clientEditBriefFeedback) clientEditBriefFeedback.classList.add('hidden');
      clientEditBriefForm.classList.remove('hidden');
    });

    clientEditBriefForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const brief = briefs.find((item) => item.id === selectedBriefId);
      if (!brief || !currentUser || !isClientRecordOwner(brief, currentUser)) return;
      if (!clientEditBriefForm.reportValidity()) return;

      const itemsCheck = validateNumberOfItemsInput(clientEditBriefItems);
      const complexityCheck = validateArtworkComplexityInput(clientEditBriefComplexity);
      if (!itemsCheck.valid || itemsCheck.value === null) {
        if (clientEditBriefFeedback) {
          clientEditBriefFeedback.className = 'text-xs text-[#dc2626] block';
          clientEditBriefFeedback.textContent = itemsCheck.error;
        }
        clientEditBriefItems?.focus();
        return;
      }
      if (!complexityCheck.valid || complexityCheck.value === null) {
        if (clientEditBriefFeedback) {
          clientEditBriefFeedback.className = 'text-xs text-[#dc2626] block';
          clientEditBriefFeedback.textContent = complexityCheck.error;
        }
        (clientEditBriefComplexityButtons?.querySelector('button') as HTMLButtonElement | null)?.focus();
        return;
      }

      const title = clientEditBriefTitle?.value.trim().slice(0, 160) || '';
      const description = clientEditBriefDescription?.value.trim().slice(0, 3000) || '';
      if (title.length < 3 || description.length < 10) return;
      if (clientSaveBriefEditBtn) clientSaveBriefEditBtn.disabled = true;
      if (clientEditBriefFeedback) {
        clientEditBriefFeedback.className = 'text-xs text-[#3d5a4c] block';
        clientEditBriefFeedback.textContent = 'Saving changes…';
      }

      try {
        await updateClientBriefDetails({
          briefId: brief.id,
          title,
          description,
          serviceCategory: (clientEditBriefService?.value.trim() || '').slice(0, 120),
          numberOfItems: itemsCheck.value,
          artworkComplexity: complexityCheck.value,
          printMethod: (clientEditBriefMethod?.value.trim() || '').slice(0, 120),
          specs: (clientEditBriefSpecs?.value.trim() || '').slice(0, 500),
        });
        const safeStatus = normalizeBriefStatus(brief.status);
        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: title,
          clientUid: currentUser.uid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: 'status_update',
          status: safeStatus,
          title: 'Brief details updated',
          body: `Client updated brief details for “${title}” (${itemsCheck.value} ${
            itemsCheck.value === 1 ? 'item' : 'items'
          }, ${complexityCheck.value} complexity).`,
        });
        showPortalToastNotification({
          title: 'Brief updated',
          body: `Changes to “${title}” have been saved and sent to the studio.`,
          type: 'status_update',
          status: safeStatus,
          briefId: brief.id,
          dedupeKey: `brief-edit:${brief.id}`,
          triggerBrowserNotification: false,
        });
        clientEditBriefForm.classList.add('hidden');
      } catch (error) {
        if (clientEditBriefFeedback) {
          clientEditBriefFeedback.className = 'text-xs text-[#b91c1c] block';
          clientEditBriefFeedback.textContent = 'Could not save changes. The 2-hour window may have ended or the order may have moved forward.';
        }
        logPortalError(OperationType.UPDATE, `briefs/${brief.id}`, error);
      } finally {
        if (clientSaveBriefEditBtn) clientSaveBriefEditBtn.disabled = false;
      }
    });
  }

  if (clientCancelBriefEditBtn && clientEditBriefForm) {
    clientCancelBriefEditBtn.addEventListener('click', () => clientEditBriefForm.classList.add('hidden'));
  }

  if (clientDeleteBriefBtn) {
    clientDeleteBriefBtn.addEventListener('click', async () => {
      const brief = briefs.find((item) => item.id === selectedBriefId);
      if (!brief || !currentUser || !isClientRecordOwner(brief, currentUser) || clientDeleteBriefBtn.disabled) return;
      const confirmed = window.confirm(
        'Delete this brief from your order list? You can do this only within 2 hours while the studio has not started production. The studio will retain an archived record.'
      );
      if (!confirmed) return;

      clientDeleteBriefBtn.disabled = true;
      if (clientDeleteBriefFeedback) {
        clientDeleteBriefFeedback.className = 'text-xs text-[#3d5a4c] block';
        clientDeleteBriefFeedback.textContent = 'Deleting brief…';
      }
      try {
        await archiveClientBrief(brief.id);
        const safeStatus = normalizeBriefStatus(brief.status);
        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: brief.title,
          clientUid: currentUser.uid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: 'status_update',
          status: safeStatus,
          title: 'Brief removed by client',
          body: `Client removed brief “${brief.title}” within the edit window.`,
        });
        showPortalToastNotification({
          title: 'Brief deleted',
          body: `“${brief.title}” was removed from your active orders.`,
          type: 'status_update',
          status: safeStatus,
          triggerBrowserNotification: false,
        });
      } catch (error) {
        clientDeleteBriefBtn.disabled = false;
        if (clientDeleteBriefFeedback) {
          clientDeleteBriefFeedback.className = 'text-xs text-[#b91c1c] block';
          clientDeleteBriefFeedback.textContent = 'Could not delete the brief. The time limit or order status may have changed.';
        }
        logPortalError(OperationType.UPDATE, `briefs/${brief.id}`, error);
      }
    });
  }

  async function triggerAuthorizedBackendDownload(
    storagePathOrUrl: string,
    filename: string,
    defaultBucket: string = SUPABASE_BUCKETS.deliverables
  ): Promise<void> {
    if (!storagePathOrUrl || !isVerifiedClientIdentity(currentUser)) return;
    if (detailFilesErrorEl) detailFilesErrorEl.classList.add('hidden');
    try {
      const signedUrl = await resolveSignedUrlForStoragePath(
        storagePathOrUrl,
        defaultBucket,
        120
      );
      if (!signedUrl || !isValidExternalHttpsUrl(signedUrl)) {
        throw new Error('Unable to generate a signed download link for this file.');
      }

      try {
        const res = await fetch(signedUrl);
        if (res.ok) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
          return;
        }
      } catch {
        // Fallback to signed URL navigation below
      }

      const link = document.createElement('a');
      link.href = signedUrl;
      link.download = filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      if (detailFilesErrorEl) {
        detailFilesErrorEl.textContent = describeSupabaseActionError(err, 'download final file');
        detailFilesErrorEl.classList.remove('hidden');
      }
    }
  }

  function renderDeliverablesAccessState(brief: BriefRecord): void {
    const orderId = (brief.id || '').trim();
    const isClientUnlocked =
      canDownloadFinalFiles(brief) &&
      isVerifiedClientIdentity(currentUser) &&
      isClientRecordOwner(brief, currentUser);
    const backendEntry = backendVerificationState.get(orderId);
    const isBackendVerified = Boolean(isClientUnlocked && backendEntry?.status === 'unlocked');

    const verifiedFiles: BriefFileRecord[] = isBackendVerified
      ? backendEntry?.files.length
        ? backendEntry.files.map((vf) => ({
            id: vf.id,
            briefId: vf.briefId,
            clientUid: brief.clientUid,
            uploadedByUid: '',
            uploadedByRole: 'admin',
            category: 'deliverable',
            name: vf.name,
            sizeBytes: vf.sizeBytes,
            contentType: vf.contentType,
            storagePath: vf.downloadEndpoint,
            downloadUrl: '',
            downloadEndpoint: vf.downloadEndpoint,
            createdAt: null,
          }))
        : currentDeliverablesList.map((f) => ({
            ...f,
            downloadUrl: '',
            downloadEndpoint: f.storagePath || f.downloadEndpoint || '',
          }))
      : [];

    renderDeliverablesCollection(deliverableFilesListEl, verifiedFiles, brief);

    const stageBadge = document.getElementById('deliverablesStageBadge');
    const reviewActionsWrap = document.getElementById('deliverablesReviewActionsWrap');
    const downloadAllWrap = document.getElementById('deliverablesDownloadAllWrap');
    const paymentGateNote = document.getElementById('deliverablesPaymentGateNote');
    const directFinalCard = document.getElementById('directFinalFilesUrlCard');
    const directFinalLink = document.getElementById('directFinalFilesLink') as HTMLAnchorElement | null;

    if (!isClientUnlocked) {
      if (studioDeliverablesPanel) studioDeliverablesPanel.classList.add('hidden');
      if (reviewActionsWrap) reviewActionsWrap.classList.add('hidden');
      if (downloadAllWrap) downloadAllWrap.classList.add('hidden');
      if (directFinalCard) directFinalCard.classList.add('hidden');
      if (directFinalLink) {
        directFinalLink.removeAttribute('href');
        directFinalLink.onclick = null;
      }
      if (paymentGateNote) paymentGateNote.classList.add('hidden');
      return;
    }

    if (studioDeliverablesPanel) studioDeliverablesPanel.classList.remove('hidden');
    if (reviewActionsWrap) reviewActionsWrap.classList.add('hidden');

    if (isBackendVerified) {
      if (stageBadge) {
        stageBadge.textContent = 'Verified & Unlocked';
        stageBadge.className =
          'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#e4fef1] text-[#0b7a4b] border border-[#b9e6cc]';
      }
      if (downloadAllWrap) {
        downloadAllWrap.classList.toggle('hidden', verifiedFiles.length === 0);
      }
      if (directFinalCard && directFinalLink) {
        const directEndpoint = backendEntry?.directDownloadEndpoint || '';
        if (directEndpoint) {
          directFinalLink.href = '#';
          directFinalLink.onclick = (evt) => {
            evt.preventDefault();
            void triggerAuthorizedBackendDownload(directEndpoint, `${brief.orderNumber}-final-files`);
          };
          directFinalCard.classList.remove('hidden');
        } else {
          directFinalLink.removeAttribute('href');
          directFinalLink.onclick = null;
          directFinalCard.classList.add('hidden');
        }
      }
      if (paymentGateNote) paymentGateNote.classList.add('hidden');
    } else {
      if (stageBadge) {
        stageBadge.textContent =
          backendEntry?.status === 'locked' ? 'Verification Required' : 'Verifying Access...';
        stageBadge.className =
          'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fffaf0] text-[#854d0e] border border-[#ead7a8]';
      }
      if (downloadAllWrap) downloadAllWrap.classList.add('hidden');
      if (directFinalCard) directFinalCard.classList.add('hidden');
      if (directFinalLink) {
        directFinalLink.removeAttribute('href');
        directFinalLink.onclick = null;
      }
      if (paymentGateNote) {
        paymentGateNote.textContent =
          backendEntry?.status === 'locked'
            ? backendEntry.error ||
              'Backend verification rejected final file access. Payment and delivery acceptance must both be confirmed.'
            : 'Verifying payment and delivery acceptance with server...';
        paymentGateNote.classList.remove('hidden');
      }
    }
  }

  async function verifyBackendFinalFilesAccess(brief: BriefRecord): Promise<void> {
    const orderId = (brief.id || '').trim();
    if (!orderId) return;

    if (!isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser) || !canDownloadFinalFiles(brief)) {
      backendVerificationState.set(orderId, {
        status: 'locked',
        error: 'Final files remain locked until payment is verified and delivery is accepted.',
        files: [],
        directDownloadEndpoint: '',
      });
      if (selectedBriefId === orderId) renderDeliverablesAccessState(brief);
      return;
    }

    const existingPromise = pendingVerificationRequests.get(orderId);
    if (existingPromise) {
      await existingPromise;
      return;
    }

    backendVerificationState.set(orderId, {
      status: 'verifying',
      files: [],
      directDownloadEndpoint: '',
    });
    if (selectedBriefId === orderId) renderDeliverablesAccessState(brief);

    const requestPromise = (async () => {
      try {
        if (!currentUser) return;
        const activeBrief = briefs.find((b) => b.id === orderId) || brief;
        const decision = evaluateFinalFilesAccess({
          briefId: orderId,
          briefDoc: activeBrief.rawSupabaseRow as unknown as Record<string, unknown>,
          deliverableDocs: currentDeliverablesList.map((file) => ({
            id: file.id,
            data: {
              name: file.name,
              size_bytes: file.sizeBytes,
              content_type: file.contentType,
              storage_path: file.storagePath || file.downloadEndpoint || '',
              is_preview: false,
            },
          })),
          caller: {
            uid: currentUser.uid,
            email: currentUser.email || '',
            emailVerified: currentUser.emailVerified,
          },
        });

        if (!decision.allowed) {
          backendVerificationState.set(orderId, {
            status: 'locked',
            reason: decision.reason,
            error: decision.error || 'Final files remain locked pending verification.',
            files: [],
            directDownloadEndpoint: '',
          });
        } else {
          backendVerificationState.set(orderId, {
            status: 'unlocked',
            reason: 'ok',
            files: decision.files,
            directDownloadEndpoint: decision.directDownloadEndpoint || '',
          });
        }
      } catch {
        backendVerificationState.set(orderId, {
          status: 'locked',
          reason: 'verification_unavailable',
          error: 'Could not verify final deliverable permissions. Final downloads remain locked.',
          files: [],
          directDownloadEndpoint: '',
        });
      } finally {
        pendingVerificationRequests.delete(orderId);
        const activeBrief = briefs.find((b) => b.id === orderId) || brief;
        if (selectedBriefId === orderId) {
          renderDeliverablesAccessState(activeBrief);
        }
      }
    })();

    pendingVerificationRequests.set(orderId, requestPromise);
    await requestPromise;
  }

  function mapDeliverableRow(row: Tables<'deliverables'>, brief: BriefRecord): BriefFileRecord {
    const category: BriefFileRecord['category'] = row.is_preview ? 'proof_preview' : 'deliverable';
    return {
      id: row.id,
      briefId: row.brief_id || brief.id,
      clientUid: brief.clientUid,
      uploadedByUid: row.uploaded_by || '',
      uploadedByRole: 'admin',
      category,
      name: row.name || 'File',
      sizeBytes: typeof row.size_bytes === 'number' ? row.size_bytes : 0,
      contentType: row.content_type || '',
      storagePath: row.storage_path || '',
      bucket: SUPABASE_BUCKETS.deliverables,
      downloadUrl: '',
      downloadEndpoint: category === 'deliverable' ? row.storage_path || '' : undefined,
      createdAt: row.created_at || null,
    };
  }

  function syncDeliverablesSubscription(brief: BriefRecord): void {
    const orderId = (brief.id || '').trim();
    const unlocked = canDownloadFinalFiles(brief);
    if (!orderId || !unlocked || !isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser)) {
      if (!unlocked) {
        currentDeliverablesList = [];
        backendVerificationState.delete(orderId);
      }
      subscribedDeliverablesBriefId = null;
      return;
    }

    if (subscribedDeliverablesBriefId === orderId) {
      void verifyBackendFinalFilesAccess(brief);
      return;
    }

    subscribedDeliverablesBriefId = orderId;
    if (deliverablesUnsub) {
      deliverablesUnsub();
      deliverablesUnsub = null;
    }
    deliverablesUnsub = subscribeDeliverables(
      orderId,
      (rows) => {
        const mappedDeliverables = rows
          .filter((row) => row.is_preview !== true)
          .map((row) => mapDeliverableRow(row, brief))
          .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
        currentDeliverablesList = mappedDeliverables;

        const activeBrief = briefs.find((b) => b.id === brief.id) || brief;
        void verifyBackendFinalFilesAccess(activeBrief);
        if (selectedBriefId === orderId) {
          renderDeliverablesAccessState(activeBrief);
        }
      },
      (error) => {
        if (detailFilesErrorEl) {
          detailFilesErrorEl.classList.remove('hidden');
          detailFilesErrorEl.textContent =
            'Unable to load final deliverables right now. Please refresh or retry sync.';
        }
        logSnapshotErrorSafely(error, OperationType.LIST, `deliverables(${brief.id})`);
      }
    );
  }

  function mapSupabaseMessageToRecord(
    row: Tables<'messages'>,
    fallbackBriefId: string,
    fallbackClientUid: string,
    fallbackClientEmail: string
  ): BriefMessageRecord {
    const rawAttachments = Array.isArray(row.attachments) ? row.attachments : [];
    const attachments: PortalChatAttachment[] = [];
    rawAttachments.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const rec = item as Record<string, unknown>;
      const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
      const rawPath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
      const urlOrPath = isValidExternalHttpsUrl(rawUrl) ? rawUrl : rawPath;
      if (!urlOrPath) return;
      attachments.push({
        name: typeof rec.name === 'string' && rec.name ? rec.name : 'Attachment',
        url: isValidExternalHttpsUrl(rawUrl) ? rawUrl : '',
        storagePath: rawPath || undefined,
        bucket: typeof rec.bucket === 'string' ? rec.bucket : SUPABASE_BUCKETS.references,
        contentType: typeof rec.contentType === 'string' ? rec.contentType : 'application/octet-stream',
        sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
      });
    });

    const primaryAtt = attachments[0];
    const senderRole: 'client' | 'admin' = row.sender_role === 'admin' ? 'admin' : 'client';
    const rawKind = row.kind;
    const kind: BriefMessageRecord['kind'] =
      rawKind === 'revision_request' ||
      rawKind === 'delivery_note' ||
      rawKind === 'status_update'
        ? rawKind
        : 'message';

    return {
      id: row.id,
      briefId: row.brief_id || fallbackBriefId,
      clientUid: fallbackClientUid,
      clientEmail: fallbackClientEmail,
      senderUid: row.sender_id || '',
      senderId: row.sender_id || '',
      senderName: row.sender_name || (senderRole === 'admin' ? 'Press Ready Art' : 'Client'),
      senderRole,
      kind,
      text: row.content || '',
      content: row.content || '',
      attachmentName: primaryAtt?.name || '',
      attachmentUrl: primaryAtt?.url || '',
      attachments,
      readReceipts: {
        clientUid: fallbackClientUid,
        clientReadAt: row.client_read_at,
        adminReadAt: row.admin_read_at,
      },
      createdAt: row.created_at || null,
      updatedAt: row.created_at || null,
    };
  }

  function reconcileMessagesList(rows: Tables<'messages'>[], brief: BriefRecord, activeUser: PortalUser): void {
    const orderId = (brief.id || '').trim();
    if (detailMessagesErrorEl) detailMessagesErrorEl.classList.add('hidden');
    if (messagesListEl) {
      messagesListEl.querySelector('[data-loading-messages]')?.remove();
    }

    const mappedMessages = rows
      .map((row) => mapSupabaseMessageToRecord(row, orderId, brief.clientUid, brief.clientEmail))
      .sort((a, b) => toTimestampMillis(a.createdAt) - toTimestampMillis(b.createdAt));

    const revisionMessageCount = mappedMessages.filter((m) => m.kind === 'revision_request').length;
    const activeBrief = briefs.find((b) => b.id === orderId) || brief;
    currentRevisionRequestCount = Math.max(activeBrief.revisionsUsed || 0, revisionMessageCount);

    if (detailRevisionsEl) {
      const allowance = computeRevisionAllowance(
        activeBrief.numberOfRevisions,
        currentRevisionRequestCount,
        isRevisionStageStatus(activeBrief.status) ||
          Boolean(activeBrief.revisionNote || activeBrief.revisionFeedback)
      );
      if (activeBrief.numberOfRevisions) {
        detailRevisionsEl.textContent = allowance.displayText;
        detailRevisionsEl.className = 'mt-0.5 text-sm sm:text-[15px] font-medium text-[#0f3325]';
      }
    }
    renderProofApprovalSection(activeBrief);

    if (!messagesListEl) return;

    const incomingIds = new Set(mappedMessages.map((m) => m.id));
    for (const [existingId, existingEntry] of messageNodeMap.entries()) {
      if (!incomingIds.has(existingId)) {
        existingEntry.el.remove();
        messageNodeMap.delete(existingId);
      }
    }

    let hasNewAddition = false;
    mappedMessages.forEach((msg) => {
      if (
        msg.senderRole === 'admin' &&
        !msg.readReceipts?.clientReadAt &&
        !markingMessageReadSet.has(msg.id)
      ) {
        markingMessageReadSet.add(msg.id);
        void markMessageClientRead(msg.id).catch(() => {
          markingMessageReadSet.delete(msg.id);
        });
      }

      const ts = toTimestampMillis(msg.createdAt) || Date.now();
      const signature = `${ts}|${msg.content}|${String(msg.readReceipts.clientReadAt || '')}|${String(
        msg.readReceipts.adminReadAt || ''
      )}|${msg.attachments.map((a) => `${a.name}:${a.storagePath || a.url}`).join(',')}`;

      const prev = messageNodeMap.get(msg.id);
      if (!prev) {
        hasNewAddition = true;
        const nextEl = buildMessageBubbleElement(msg, ts);
        insertMessageElementInOrder(messagesListEl, nextEl, ts);
        messageNodeMap.set(msg.id, { el: nextEl, ts, signature });
      } else if (prev.signature !== signature) {
        const nextEl = buildMessageBubbleElement(msg, ts);
        if (prev.ts !== ts) {
          prev.el.remove();
          insertMessageElementInOrder(messagesListEl, nextEl, ts);
        } else if (prev.el.parentElement === messagesListEl) {
          messagesListEl.replaceChild(nextEl, prev.el);
        } else {
          insertMessageElementInOrder(messagesListEl, nextEl, ts);
        }
        messageNodeMap.set(msg.id, { el: nextEl, ts, signature });
      }
    });

    const emptyPlaceholder = messagesListEl.querySelector('[data-empty-conversation]');
    if (messageNodeMap.size === 0) {
      if (!emptyPlaceholder) {
        const emptyDiv = document.createElement('div');
        emptyDiv.dataset.emptyConversation = 'true';
        emptyDiv.className = 'p-6 text-center font-sans text-sm sm:text-[15px] font-normal leading-relaxed text-[#567365]';
        emptyDiv.textContent =
          'No messages in this conversation yet. Send a message below to discuss artwork or print specifications.';
        messagesListEl.appendChild(emptyDiv);
      }
    } else {
      if (emptyPlaceholder) emptyPlaceholder.remove();
      if (hasNewAddition) {
        messagesListEl.scrollTop = messagesListEl.scrollHeight;
      }
    }
  }

  function subscribeToBriefFilesAndMessages(brief: BriefRecord): void {
    if (filesUnsub) {
      filesUnsub();
      filesUnsub = null;
    }
    if (proofPreviewUnsub) {
      proofPreviewUnsub();
      proofPreviewUnsub = null;
    }
    if (deliverablesUnsub) {
      deliverablesUnsub();
      deliverablesUnsub = null;
    }
    if (messagesUnsub) {
      messagesUnsub();
      messagesUnsub = null;
    }
    const orderId = (brief.id || '').trim();
    subscribedBriefId = null;
    subscribedDeliverablesBriefId = null;
    currentDeliverablesList = [];
    currentProofPreviewFiles = [];
    currentReferenceFilesList = [];
    currentRevisionRequestCount = brief.revisionsUsed || 0;
    messageNodeMap.clear();
    if (detailFilesErrorEl) detailFilesErrorEl.classList.add('hidden');
    if (detailMessagesErrorEl) detailMessagesErrorEl.classList.add('hidden');
    if (messagesListEl) {
      messagesListEl.innerHTML =
        '<div data-loading-messages="true" class="p-6 text-center text-xs text-[#567365]"><i class="fa-solid fa-circle-notch fa-spin mr-1.5 text-[#17b978]" aria-hidden="true"></i>Loading messages...</div>';
    }
    const activeUser = currentUser;
    if (!orderId || !isVerifiedClientIdentity(activeUser) || !isClientRecordOwner(brief, activeUser)) {
      renderReferenceFilesCollection(referenceFilesListEl, [], 'No reference files uploaded yet.');
      if (messagesListEl) {
        messagesListEl.innerHTML = '';
      }
      return;
    }

    subscribedBriefId = orderId;

    // 1A. Reference Files from brief_data.referenceFiles (private signed URLs resolved on click/render)
    currentReferenceFilesList = [...brief.referenceFiles].sort(
      (a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt)
    );
    renderReferenceFilesCollection(
      referenceFilesListEl,
      currentReferenceFilesList,
      'No reference files uploaded yet.'
    );

    // 1B. Watermarked Proof Preview Listener (deliverables table where is_preview = true; NEVER final deliverables pre-unlock)
    proofPreviewUnsub = subscribeDeliverables(
      orderId,
      async (rows) => {
        const previews = rows
          .filter((row) => row.is_preview === true)
          .map((row) => mapDeliverableRow(row, brief))
          .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));

        for (const preview of previews) {
          if (preview.storagePath && !isValidExternalHttpsUrl(preview.downloadUrl)) {
            try {
              const signed = await resolveSignedUrlForStoragePath(
                preview.storagePath,
                SUPABASE_BUCKETS.deliverables,
                300
              );
              if (signed) preview.downloadUrl = signed;
            } catch (_err) {
              // Leave downloadUrl empty if preview cannot be signed
            }
          }
        }
        currentProofPreviewFiles = previews;
        const activeBrief = briefs.find((b) => b.id === orderId) || brief;
        renderProofApprovalSection(activeBrief);
      },
      (error) => {
        logSnapshotErrorSafely(error, OperationType.LIST, `deliverables(${orderId}:preview)`);
      }
    );

    // 1C. Gated Deliverables Listener (attached ONLY once delivery accepted + payment verified)
    syncDeliverablesSubscription(brief);

    // 2. Real-Time Messages Listener (Supabase messages table)
    let initialMessagesSnapshotDone = false;
    const knownMessageIds = new Set<string>();

    messagesUnsub = subscribeMessages(orderId, (rows) => {
      if (!initialMessagesSnapshotDone) {
        rows.forEach((r) => knownMessageIds.add(r.id));
        initialMessagesSnapshotDone = true;
      } else {
        rows.forEach((r) => {
          if (!knownMessageIds.has(r.id)) {
            knownMessageIds.add(r.id);
            const msgRec = mapSupabaseMessageToRecord(r, orderId, brief.clientUid, brief.clientEmail);
            if (currentUser && isIncomingChatMessage(msgRec, currentUser.uid, 'client')) {
              incomingMessageSound.evaluateAndPlay({
                eventId: msgRec.id,
                briefId: msgRec.briefId,
                preview: msgRec.text || msgRec.attachmentName,
                senderUid: msgRec.senderUid,
                senderRole: msgRec.senderRole,
                currentUserUid: currentUser.uid,
                viewerRole: 'client',
                createdAtMs: toTimestampMillis(msgRec.createdAt) || null,
              });
            }
          }
        });
      }

      reconcileMessagesList(rows, brief, activeUser);
    });
  }

  function renderReferenceFilesCollection(
    container: HTMLElement | null,
    files: BriefFileRecord[],
    emptyText: string
  ): void {
    if (!container) return;
    container.innerHTML = '';

    if (!files.length) {
      const emptyP = document.createElement('p');
      emptyP.className = 'text-xs text-[#567365] py-2';
      emptyP.textContent = emptyText;
      container.appendChild(emptyP);
      return;
    }

    files.forEach((f) => {
      const briefObj = briefs.find((b) => b.id === f.briefId) || f.briefId || 'Reference';
      const row = document.createElement('div');
      row.className =
        'p-2.5 sm:p-3 rounded-xl bg-[#e4fef1] border border-[#d4e6dc] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 text-xs transition-colors';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer';
      left.innerHTML = '<i class="fa-solid fa-paperclip text-[#0b7a4b] shrink-0" aria-hidden="true"></i>';

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0 flex-1';
      const nameP = document.createElement('p');
      nameP.className = 'font-medium text-[#0f3325] truncate';
      nameP.textContent = f.name;
      const metaP = document.createElement('p');
      metaP.className = 'text-[10px] text-[#567365]';
      metaP.textContent = `${formatFileSize(f.sizeBytes)} · ${formatRelativeOrDate(f.createdAt)}`;
      textWrap.appendChild(nameP);
      textWrap.appendChild(metaP);
      left.appendChild(textWrap);
      left.addEventListener('click', () => {
        openFilePreviewModal(f, briefObj);
      });

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1.5 shrink-0';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className =
        'px-2.5 py-1.5 rounded-full bg-white hover:bg-[#e4fef1] border border-[#b9d7c7] text-[#0f3325] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer';
      viewBtn.innerHTML = '<i class="fa-solid fa-eye text-[10px] text-[#0b7a4b]" aria-hidden="true"></i><span>View</span>';
      viewBtn.addEventListener('click', () => {
        openFilePreviewModal(f, briefObj);
      });

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className =
        'px-2.5 py-1.5 rounded-full bg-[#e4fef1] border border-[#8ccaa9] text-[#095d39] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer';
      dlBtn.innerHTML = '<i class="fa-solid fa-download text-[10px]" aria-hidden="true"></i><span>Download</span>';
      dlBtn.addEventListener('click', () => {
        void triggerAuthorizedBackendDownload(
          f.storagePath || f.downloadUrl || '',
          f.name,
          f.bucket || SUPABASE_BUCKETS.references
        );
      });

      actions.append(viewBtn, dlBtn);
      row.append(left, actions);
      container.appendChild(row);
    });
  }

  function renderDeliverablesCollection(
    container: HTMLElement | null,
    files: BriefFileRecord[],
    briefOrStatus: BriefRecord | string
  ): void {
    if (!container) return;
    container.innerHTML = '';

    const briefObj = typeof briefOrStatus === 'string' ? null : briefOrStatus;
    const status = briefObj ? briefObj.status : (briefOrStatus as string);
    const isApproved = briefObj
      ? isDeliveryAccepted(briefObj)
      : status === 'Order Completed' || status === 'Files Delivered';
    const isPaid = briefObj ? isOrderPaymentVerified(briefObj) : false;
    const isBackendVerified = Boolean(
      briefObj &&
        canDownloadFinalFiles(briefObj) &&
        backendVerificationState.get(briefObj.id)?.status === 'unlocked'
    );
    const isUnlocked = isBackendVerified;

    if (!isUnlocked || !files.length) {
      const emptyP = document.createElement('p');
      emptyP.className = 'text-xs text-[#567365] py-2';
      emptyP.textContent = isUnlocked
        ? 'Final print-ready files will appear here once uploaded by the studio.'
        : 'Final file downloads remain hidden until admin verifies payment, delivery is accepted, and backend checks succeed.';
      container.appendChild(emptyP);
      return;
    }

    files.forEach((f) => {
      const card = document.createElement('div');
      card.className =
        'p-3 rounded-2xl bg-[#ffffff] border border-[#d4e6dc] flex items-center justify-between gap-3 text-xs shadow-2xs transition-colors';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-3 min-w-0 cursor-pointer flex-1';

      const iconWrap = document.createElement('div');
      iconWrap.className =
        'w-10 h-10 rounded-xl bg-[#e4fef1] border border-[#a7dfc0] flex items-center justify-center text-[#0b7a4b] shrink-0';
      iconWrap.innerHTML = '<i class="fa-solid fa-box-archive text-sm"></i>';

      const infoWrap = document.createElement('div');
      infoWrap.className = 'min-w-0 flex-1';
      const titleP = document.createElement('p');
      titleP.className = 'font-bold text-[#14532D] truncate';
      titleP.textContent = f.name;
      const metaP = document.createElement('p');
      metaP.className = 'text-[10px] text-[#567365] mt-0.5';
      metaP.textContent = isUnlocked
        ? `${formatFileSize(f.sizeBytes)} · Print-Ready Final File`
        : isApproved && !isPaid
        ? `${formatFileSize(f.sizeBytes)} · Locked until admin verifies payment`
        : `${formatFileSize(f.sizeBytes)} · Watermarked Proof Preview`;
      infoWrap.append(titleP, metaP);
      left.append(iconWrap, infoWrap);

      left.addEventListener('click', () => {
        openFilePreviewModal(f, briefObj || status);
      });

      const rightActions = document.createElement('div');
      rightActions.className = 'flex items-center gap-2 shrink-0';

      if (isUnlocked && (f.downloadEndpoint || f.storagePath)) {
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className =
          'px-3 py-1.5 rounded-full bg-[#e4fef1] border border-[#b9d7c7] text-[#0f3325] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer';
        viewBtn.innerHTML = '<i class="fa-solid fa-eye text-[11px] text-[#0b7a4b]"></i><span>View</span>';
        viewBtn.addEventListener('click', () => {
          openFilePreviewModal(f, briefObj || status);
        });

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className =
          'px-3.5 py-1.5 rounded-full btn-emerald-gradient text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer';
        dlBtn.innerHTML = '<i class="fa-solid fa-download text-[10px]"></i><span>Download</span>';
        dlBtn.addEventListener('click', () => {
          void triggerAuthorizedBackendDownload(f.downloadEndpoint || f.storagePath || '', f.name);
        });

        rightActions.appendChild(viewBtn);
        rightActions.appendChild(dlBtn);
      } else {
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className =
          'px-3.5 py-1.5 rounded-full bg-[#ffffff] hover:bg-[#e4fef1] border border-[#8ccaa9] text-[#0f3325] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978]';
        viewBtn.innerHTML = '<i class="fa-solid fa-eye text-[11px] text-[#0b7a4b]"></i><span>View Proof</span>';
        viewBtn.addEventListener('click', () => {
          openFilePreviewModal(f, briefObj || status);
        });
        rightActions.appendChild(viewBtn);
      }

      card.appendChild(left);
      card.appendChild(rightActions);
      container.appendChild(card);
    });
  }

  function insertMessageElementInOrder(
    container: HTMLElement,
    newEl: HTMLElement,
    ts: number
  ): void {
    const children = Array.from(container.children) as HTMLElement[];
    for (const child of children) {
      if (child.dataset.emptyConversation === 'true') continue;
      const childTs = Number(child.dataset.ts || '0');
      if (childTs > ts) {
        container.insertBefore(newEl, child);
        return;
      }
    }
    container.appendChild(newEl);
  }

  function buildMessageBubbleElement(m: BriefMessageRecord, ts: number): HTMLElement {
    const isMe = currentUser && m.senderUid === currentUser.uid;
    const wrap = document.createElement('div');
    wrap.className = `flex flex-col ${isMe ? 'items-end' : 'items-start'}`;
    wrap.dataset.msgId = m.id;
    wrap.dataset.ts = String(ts);

    const bubble = document.createElement('div');
    let bubbleStyle = isMe
      ? 'bg-[#e4fef1] border-[#a7dfc0] text-[#0f3325]'
      : 'bg-[#ffffff] border-[#d4e6dc] text-[#0f3325]';

    if (m.kind === 'revision_request') {
      bubbleStyle = 'bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]';
    } else if (m.kind === 'delivery_note') {
      bubbleStyle = 'bg-[#fefce8] border-[#fef08a] text-[#854d0e]';
    } else if (m.senderRole === 'admin') {
      bubbleStyle = 'bg-[#e4fef1] border-[#b9d7c7] text-[#0f3325]';
    }

    bubble.className = `max-w-[90%] sm:max-w-[80%] min-w-0 p-3 sm:p-4 rounded-2xl border font-sans text-sm sm:text-[15px] font-normal leading-relaxed shadow-2xs ${bubbleStyle}`;

    const header = document.createElement('div');
    header.className = 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 mb-1.5 text-xs';

    const authorSpan = document.createElement('span');
    authorSpan.className = 'font-semibold text-[#0b7a4b] min-w-0 break-words';
    const roleLabel = m.senderRole === 'admin' ? 'Press Ready Art' : m.senderName;
    authorSpan.textContent =
      m.kind === 'revision_request'
        ? `${roleLabel} · Revision Requested`
        : m.kind === 'delivery_note'
        ? `${roleLabel} · Delivery Note`
        : m.kind === 'status_update'
        ? `${roleLabel} · Status Update`
        : roleLabel;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'text-[11px] font-normal text-[#567365] tabular-nums shrink-0';
    timeSpan.textContent = formatFullTimestamp(m.createdAt);

    header.appendChild(authorSpan);
    header.appendChild(timeSpan);

    const bodyTextColor =
      m.kind === 'revision_request'
        ? 'text-[#9f1239]'
        : m.kind === 'delivery_note'
        ? 'text-[#854d0e]'
        : 'text-[#0f3325]';

    const bodyContent = m.content || m.text;
    if (bodyContent) {
      const bodyP = document.createElement('p');
      bodyP.className = `font-sans text-sm sm:text-[15px] font-normal leading-relaxed whitespace-pre-wrap break-words ${bodyTextColor}`;
      bodyP.textContent = bodyContent;
      bubble.appendChild(header);
      bubble.appendChild(bodyP);
    } else {
      bubble.appendChild(header);
    }

    const attachmentList: PortalChatAttachment[] = m.attachments?.length
      ? m.attachments
      : isValidExternalHttpsUrl(m.attachmentUrl)
      ? [
          {
            name: m.attachmentName || 'Attachment',
            url: m.attachmentUrl,
            contentType: 'application/octet-stream',
            sizeBytes: 0,
          },
        ]
      : [];

    for (const att of attachmentList) {
      const hasDirectUrl = isValidExternalHttpsUrl(att.url);
      const storagePath = att.storagePath || '';
      if (!hasDirectUrl && !storagePath) continue;

      const attLink = document.createElement('a');
      attLink.href = !storagePath && hasDirectUrl ? att.url : '#';
      attLink.target = '_blank';
      attLink.rel = 'noopener noreferrer';
      attLink.className =
        'mt-2 px-3 py-2 min-h-[38px] max-w-full min-w-0 rounded-lg bg-white border border-[#b9d7c7] inline-flex items-center gap-2 text-xs text-[#0b7a4b] font-medium transition-colors';
      attLink.innerHTML = '<i class="fa-solid fa-paperclip shrink-0"></i><span class="truncate"></span>';
      const span = attLink.querySelector('span');
      if (span) span.textContent = att.name || 'View attachment';

      let resolvedAttUrl = !storagePath && hasDirectUrl ? att.url : '';
      attLink.addEventListener('click', (evt) => {
        if (resolvedAttUrl && isValidExternalHttpsUrl(resolvedAttUrl)) {
          return;
        }
        evt.preventDefault();
        void resolveSignedUrlForStoragePath(
          storagePath || att.url,
          att.bucket || SUPABASE_BUCKETS.references,
          300
        )
          .then((signedUrl) => {
            if (!signedUrl) return;
            resolvedAttUrl = signedUrl;
            attLink.href = signedUrl;
            void triggerAuthorizedBackendDownload(
              storagePath || signedUrl,
              att.name || 'attachment',
              att.bucket || SUPABASE_BUCKETS.references
            );
          })
          .catch(() => {});
      });

      const appendResolvedAttachment = (resolvedUrl: string) => {
        if (!isValidExternalHttpsUrl(resolvedUrl)) return;
        resolvedAttUrl = resolvedUrl;
        attLink.href = resolvedUrl;
        if (isImageAttachment(att.name, resolvedUrl) && !attLink.previousElementSibling?.classList.contains('chat-att-img-wrap')) {
          const imgLink = document.createElement('a');
          imgLink.href = resolvedUrl;
          imgLink.target = '_blank';
          imgLink.rel = 'noopener noreferrer';
          imgLink.className =
            'chat-att-img-wrap inline-block mt-2.5 rounded-xl overflow-hidden bg-[#e4fef1] border border-[#CFE3D4] pra-image-placeholder';

          const img = document.createElement('img');
          img.src = resolvedUrl;
          img.alt = att.name || 'Chat image attachment';
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.className = 'max-h-52 w-auto max-w-full object-contain block';
          img.addEventListener('error', () => {
            imgLink.remove();
          });
          imgLink.appendChild(img);
          bubble.insertBefore(imgLink, attLink);
        }
      };

      bubble.appendChild(attLink);

      // Prefer fresh signed URL from private storagePath over any legacy cached URL
      if (storagePath) {
        void resolveSignedUrlForStoragePath(
          storagePath,
          att.bucket || SUPABASE_BUCKETS.references,
          300
        )
          .then((signedUrl) => appendResolvedAttachment(signedUrl))
          .catch(() => {
            if (hasDirectUrl) appendResolvedAttachment(att.url);
          });
      } else if (hasDirectUrl) {
        appendResolvedAttachment(att.url);
      }
    }

    if (isMe && m.senderRole === 'client') {
      const receiptMeta = document.createElement('div');
      receiptMeta.className = 'mt-1.5 flex items-center justify-end gap-1 text-[10px] text-[#567365]';
      receiptMeta.textContent = m.readReceipts?.adminReadAt ? 'Read by studio' : 'Sent';
      bubble.appendChild(receiptMeta);
    }

    wrap.appendChild(bubble);
    return wrap;
  }

  // ==========================================================================
  // Deliverables 3-Step Workflow & Modal Controllers
  // ==========================================================================

  function renderProofApprovalSection(brief: BriefRecord): void {
    const section = document.getElementById('clientProofApprovalSection');
    const subtextEl = document.getElementById('proofApprovalSubtext');
    const stateLabelEl = document.getElementById('proofApprovalStateLabel');
    const revisionsBadgeEl = document.getElementById('proofRevisionsRemainingBadge');
    const previewStage = document.getElementById('proofPreviewStage');
    const proofImg = document.getElementById('proofWatermarkedImg') as HTMLImageElement | null;
    const proofFallback = document.getElementById('proofPreviewFallback');
    const fallbackTitle = document.getElementById('proofFallbackTitle');
    const fallbackMeta = document.getElementById('proofFallbackMeta');
    const watermarkOverlay = document.getElementById('proofWatermarkOverlay');
    const expandBtn = document.getElementById('proofExpandModalBtn') as HTMLButtonElement | null;
    const actionsWrap = document.getElementById('proofReviewActions');
    const requestRevBtn = document.getElementById('proofRequestRevisionBtn') as HTMLButtonElement | null;
    const revisionFormEl = document.getElementById('proofRevisionForm') as HTMLFormElement | null;
    const paymentBanner = document.getElementById('proofPaymentStatusBanner');
    const paymentTitle = document.getElementById('proofPaymentStatusTitle');
    const paymentDesc = document.getElementById('proofPaymentStatusDesc');
    const payNowLink = document.getElementById('proofPayNowLink') as HTMLAnchorElement | null;
    const feedbackEl = document.getElementById('proofActionFeedback');
    if (!section) return;

    const isReadyForReview = isReviewStageStatus(brief.status);
    const isApproved = isDeliveryAccepted(brief);
    const isUnlocked = canDownloadFinalFiles(brief);
    const revAllowance = computeRevisionAllowance(
      brief.numberOfRevisions,
      currentRevisionRequestCount,
      isRevisionStageStatus(brief.status) || Boolean(brief.revisionNote || brief.revisionFeedback)
    );

    if (revisionsBadgeEl) {
      if (revAllowance.remainingLabel) {
        revisionsBadgeEl.textContent = revAllowance.remainingLabel;
        revisionsBadgeEl.classList.remove('hidden');
      } else {
        revisionsBadgeEl.textContent = '';
        revisionsBadgeEl.classList.add('hidden');
      }
    }

    if (!isReadyForReview && !isApproved) {
      section.classList.add('hidden');
      revisionFormEl?.classList.add('hidden');
      paymentBanner?.classList.add('hidden');
      if (feedbackEl) feedbackEl.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');

    // Locate watermarked proof preview source ONLY (proofUrl / proofImageUrl OR proof_preview subcollection files).
    // NEVER fall back to unwatermarked original deliverable files pre-acceptance.
    const dedicatedProofUrl = resolveProofPreviewUrl(brief);
    const proofPreviewDocUrl = currentProofPreviewFiles.find((f) =>
      isValidExternalHttpsUrl(f.downloadUrl)
    )?.downloadUrl;
    const safeProofUrl = dedicatedProofUrl || proofPreviewDocUrl || '';

    if (previewStage) {
      if (isReadyForReview || safeProofUrl) {
        previewStage.classList.remove('hidden');
        if (proofImg && safeProofUrl) {
          proofImg.src = safeProofUrl;
          proofImg.alt = `Watermarked proof preview for ${brief.title}`;
          proofImg.oncontextmenu = () => false;
          proofImg.classList.remove('hidden');
          proofFallback?.classList.add('hidden');
        } else {
          proofImg?.classList.add('hidden');
          if (proofImg) proofImg.removeAttribute('src');
          proofFallback?.classList.remove('hidden');
          if (fallbackTitle) {
            fallbackTitle.textContent = 'Watermarked Proof Ready for Review';
          }
          if (fallbackMeta) {
            fallbackMeta.textContent =
              'Inspect the watermarked proof preview before accepting delivery or requesting a revision. Final files remain locked until delivery is accepted and payment is verified.';
          }
        }
        watermarkOverlay?.classList.toggle('hidden', isUnlocked);

        if (expandBtn) {
          const canExpand = Boolean(safeProofUrl);
          expandBtn.classList.toggle('hidden', !canExpand);
          expandBtn.onclick = () => {
            if (!safeProofUrl) return;
            openFilePreviewModal(
              {
                id: 'proof_preview',
                briefId: brief.id,
                clientUid: brief.clientUid,
                uploadedByUid: '',
                uploadedByRole: 'admin',
                category: 'proof_preview',
                name: `${brief.orderNumber} Watermarked Proof Preview`,
                sizeBytes: 0,
                contentType: 'image/png',
                downloadUrl: safeProofUrl,
                createdAt: brief.updatedAt,
              },
              brief
            );
          };
        }
      } else {
        previewStage.classList.add('hidden');
      }
    }

    if (isReadyForReview) {
      if (stateLabelEl) {
        stateLabelEl.textContent = getBriefCardStatusLabel(brief.status);
        stateLabelEl.className = 'text-xs font-semibold text-[#854d0e] whitespace-nowrap shrink-0';
      }
      if (subtextEl) {
        subtextEl.textContent =
          'Inspect only the watermarked proof preview below, then Accept Delivery or Request Revision.';
      }
      actionsWrap?.classList.remove('hidden');
      if (requestRevBtn) {
        const disabled = !revAllowance.canRequestRevision || isRevisionStageStatus(brief.status);
        requestRevBtn.disabled = disabled;
        requestRevBtn.classList.toggle('opacity-50', disabled);
        requestRevBtn.classList.toggle('cursor-not-allowed', disabled);
        requestRevBtn.title = disabled
          ? 'All included revisions for this order have been used.'
          : 'Request changes to this proof';
      }
      if (!revAllowance.canRequestRevision) {
        revisionFormEl?.classList.add('hidden');
      }
      paymentBanner?.classList.add('hidden');
    } else {
      actionsWrap?.classList.add('hidden');
      revisionFormEl?.classList.add('hidden');

      if (isUnlocked) {
        if (stateLabelEl) {
          stateLabelEl.textContent = 'Completed & Paid';
          stateLabelEl.className = 'text-xs font-semibold text-[#0b7a4b] whitespace-nowrap shrink-0';
        }
        if (subtextEl) {
          subtextEl.textContent =
            'Delivery accepted and payment verified. Your final print-ready files are unlocked below.';
        }
        if (paymentBanner && paymentTitle && paymentDesc) {
          paymentBanner.className =
            'p-4 rounded-2xl border border-[#86d5ab] bg-[#e4fef1] text-xs space-y-1.5';
          paymentTitle.textContent = 'Final Print-Ready Files Unlocked';
          paymentDesc.textContent =
            'Payment has been verified by the admin and delivery has been accepted. Download your final files below.';
          payNowLink?.classList.add('hidden');
        }
      } else {
        if (stateLabelEl) {
          stateLabelEl.textContent = 'Acceptance Recorded';
          stateLabelEl.className = 'text-xs font-semibold text-[#c2410c] whitespace-nowrap shrink-0';
        }
        if (subtextEl) {
          subtextEl.textContent =
            'Delivery accepted. Final print-ready downloads remain locked until admin verifies payment.';
        }
        if (paymentBanner && paymentTitle && paymentDesc) {
          paymentBanner.className =
            'p-4 rounded-2xl border border-[#ead7a8] bg-[#fffaf0] text-xs space-y-2.5';
          paymentTitle.textContent = 'Delivery Accepted — Awaiting Admin Payment Verification';
          paymentDesc.textContent =
            'Your delivery acceptance is recorded. Final file downloads stay hidden until the studio admin manually verifies payment.';
          if (payNowLink) {
            if (isValidPaymentUrl(brief.paymentLink)) {
              payNowLink.href = brief.paymentLink;
              const payLabel = payNowLink.querySelector('span');
              if (payLabel) payLabel.textContent = 'Pay Now';
              payNowLink.classList.remove('hidden');
            } else {
              payNowLink.removeAttribute('href');
              payNowLink.classList.add('hidden');
            }
          }
        }
      }
    }
  }

  function openFilePreviewModal(file: BriefFileRecord, briefOrStatus: BriefRecord | string): void {
    const modal = document.getElementById('filePreviewModal');
    const nameEl = document.getElementById('modalPreviewFileName');
    const metaEl = document.getElementById('modalPreviewMeta');
    const bodyEl = document.getElementById('modalPreviewBody');
    const dlLink = document.getElementById('modalPreviewDownloadLink') as HTMLAnchorElement | null;
    if (!modal || !nameEl || !bodyEl) return;

    const briefObj = typeof briefOrStatus === 'string' ? null : briefOrStatus;
    const isUnlocked = Boolean(
      briefObj &&
        canDownloadFinalFiles(briefObj) &&
        backendVerificationState.get(briefObj.id)?.status === 'unlocked'
    );
    const isReferenceFile = file.category === 'reference';
    const canDownloadThisFile = Boolean(
      (isUnlocked && (file.downloadEndpoint || file.storagePath)) ||
        (isReferenceFile && (file.storagePath || isValidExternalHttpsUrl(file.downloadUrl)))
    );

    nameEl.textContent = file.name;
    if (metaEl) {
      metaEl.textContent = `${formatFileSize(file.sizeBytes)} · ${formatRelativeOrDate(file.createdAt)}`;
    }

    if (dlLink) {
      if (canDownloadThisFile) {
        dlLink.href = '#';
        dlLink.onclick = (evt) => {
          evt.preventDefault();
          void triggerAuthorizedBackendDownload(
            file.downloadEndpoint || file.storagePath || file.downloadUrl || '',
            file.name,
            file.bucket || (isReferenceFile ? SUPABASE_BUCKETS.references : SUPABASE_BUCKETS.deliverables)
          );
        };
        dlLink.classList.remove('hidden');
      } else {
        dlLink.removeAttribute('href');
        dlLink.onclick = null;
        dlLink.classList.add('hidden');
      }
    }

    const isImg =
      (file.contentType && file.contentType.startsWith('image/')) ||
      /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(file.name);
    const isPdf =
      file.contentType === 'application/pdf' || /\.pdf$/i.test(file.name);

    const renderFallbackPreviewCard = () => {
      bodyEl.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'p-8 text-center space-y-3';
      const iconBox = document.createElement('div');
      iconBox.className =
        'w-16 h-16 rounded-2xl bg-[#e4fef1] border border-[#a7dfc0] text-[#0b7a4b] mx-auto flex items-center justify-center';
      iconBox.innerHTML = isReferenceFile
        ? '<i class="fa-solid fa-paperclip text-2xl"></i>'
        : '<i class="fa-solid fa-box-archive text-2xl"></i>';
      const heading = document.createElement('h4');
      heading.className = 'font-display text-base font-bold text-[#14532D] break-all';
      heading.textContent = file.name;
      const descP = document.createElement('p');
      descP.className = 'text-xs text-[#567365] max-w-sm mx-auto';
      descP.textContent = isReferenceFile
        ? `Reference artwork file (${formatFileSize(file.sizeBytes)}). Click Download above to open the source file.`
        : isUnlocked
        ? `Production artwork file (${formatFileSize(file.sizeBytes)}). Click the Download button above to inspect this file.`
        : 'Proof preview only. Final print-ready downloads stay locked until admin verifies payment and you accept delivery.';
      card.append(iconBox, heading, descP);
      bodyEl.appendChild(card);
    };

    const zoomBar = document.getElementById('modalPreviewZoomBar');
    const modalZoomInBtn = document.getElementById('modalZoomInBtn') as HTMLButtonElement | null;
    const modalZoomOutBtn = document.getElementById('modalZoomOutBtn') as HTMLButtonElement | null;
    const modalZoomResetBtn = document.getElementById('modalZoomResetBtn') as HTMLButtonElement | null;
    if (zoomBar) zoomBar.classList.add('hidden');
    if (typeof (modal as any).__cleanupPreviewZoom === 'function') {
      (modal as any).__cleanupPreviewZoom();
      (modal as any).__cleanupPreviewZoom = null;
    }

    const renderResolvedUrlInModal = (resolvedUrl: string) => {
      if (!isValidExternalHttpsUrl(resolvedUrl)) {
        renderFallbackPreviewCard();
        return;
      }
      bodyEl.innerHTML = '';
      if (isImg) {
        const stage = document.createElement('div');
        stage.className =
          'pra-proof-stage relative w-full h-full min-h-[240px] flex items-center justify-center overflow-hidden rounded-xl bg-[#e4fef1] border border-[#CFE3D4] pra-image-placeholder select-none';
        const transformLayer = document.createElement('div');
        transformLayer.className = 'pra-proof-transform-layer relative inline-flex items-center justify-center max-w-full max-h-[65dvh]';
        const img = document.createElement('img');
        img.src = resolvedUrl;
        img.alt = file.name;
        img.referrerPolicy = 'no-referrer';
        if (!isReferenceFile && !isUnlocked) {
          img.draggable = false;
          img.oncontextmenu = () => false;
          img.className =
            'max-h-[65dvh] max-w-full object-contain block pointer-events-none select-none';
        } else {
          img.draggable = false;
          img.className = 'max-h-[65dvh] max-w-full object-contain block select-none';
        }
        img.addEventListener('error', renderFallbackPreviewCard);
        transformLayer.appendChild(img);
        stage.appendChild(transformLayer);
        bodyEl.appendChild(stage);
        if (zoomBar) zoomBar.classList.remove('hidden');
        const zoomCtrl = createInteractiveZoomController({
          stageEl: stage,
          layerEl: transformLayer,
          zoomInBtn: modalZoomInBtn,
          zoomOutBtn: modalZoomOutBtn,
          resetBtn: modalZoomResetBtn,
        });
        (modal as any).__cleanupPreviewZoom = zoomCtrl.destroy;
      } else if (isPdf && (isReferenceFile || isUnlocked)) {
        const frame = document.createElement('iframe');
        frame.src = resolvedUrl;
        frame.title = file.name;
        frame.className = 'w-full h-[65vh] rounded-xl border border-[#d4e6dc] bg-white';
        bodyEl.appendChild(frame);
      } else {
        renderFallbackPreviewCard();
      }
    };

    modal.classList.remove('hidden');
    modal.classList.add('flex');

    const allowUrlPreview =
      file.category === 'proof_preview' || isReferenceFile || (file.category === 'deliverable' && isUnlocked);

    if (!allowUrlPreview || (!isImg && !isPdf)) {
      renderFallbackPreviewCard();
      return;
    }

    if (file.storagePath && (isReferenceFile || isUnlocked)) {
      bodyEl.innerHTML =
        '<div class="p-8 text-center text-xs text-[#3d5a4c]"><i class="fa-solid fa-circle-notch fa-spin text-base text-[#17b978] mr-2"></i>Loading file preview...</div>';
      void resolveSignedUrlForStoragePath(
        file.storagePath,
        file.bucket || (isReferenceFile ? SUPABASE_BUCKETS.references : SUPABASE_BUCKETS.deliverables),
        300
      )
        .then((signedUrl) => renderResolvedUrlInModal(signedUrl))
        .catch(() => {
          if (isValidExternalHttpsUrl(file.downloadUrl)) {
            renderResolvedUrlInModal(file.downloadUrl);
          } else {
            renderFallbackPreviewCard();
          }
        });
      return;
    }

    if (isValidExternalHttpsUrl(file.downloadUrl)) {
      renderResolvedUrlInModal(file.downloadUrl);
    } else {
      renderFallbackPreviewCard();
    }
  }

  function openRequestRevisionModal(brief: BriefRecord): void {
    if (!isReviewStageStatus(brief.status)) return;
    const revAllowance = computeRevisionAllowance(
      brief.numberOfRevisions,
      currentRevisionRequestCount,
      Boolean(brief.revisionNote || brief.revisionFeedback)
    );
    if (!revAllowance.canRequestRevision) {
      const feedbackEl = document.getElementById('proofActionFeedback');
      if (feedbackEl) {
        feedbackEl.textContent = 'No included revisions remain on this order.';
        feedbackEl.className = 'text-xs font-medium text-[#b91c1c] block';
      }
      return;
    }
    const modal = document.getElementById('requestRevisionModal');
    const briefName = document.getElementById('modalRevisionBriefName');
    const statusBadge = document.getElementById('modalRevisionStatusBadge');
    const textarea = document.getElementById('modalRevisionText') as HTMLTextAreaElement | null;
    const counter = document.getElementById('modalRevisionCount');
    const fileInput = document.getElementById('modalRevisionAttachment') as HTMLInputElement | null;
    const errorEl = document.getElementById('modalRevisionError');

    if (!modal) return;
    if (briefName) briefName.textContent = brief.title;
    if (statusBadge) statusBadge.textContent = brief.status;
    if (textarea) textarea.value = '';
    if (counter) counter.textContent = '0 / 1000 characters';
    if (fileInput) fileInput.value = '';
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    textarea?.focus();
  }

  function openAcceptDeliveryModal(brief: BriefRecord): void {
    if (!isReviewStageStatus(brief.status)) return;
    const modal = document.getElementById('acceptDeliveryModal');
    const briefName = document.getElementById('modalAcceptBriefName');
    const checkbox = document.getElementById('modalAcceptCheckbox') as HTMLInputElement | null;
    const notes = document.getElementById('modalAcceptNotes') as HTMLTextAreaElement | null;
    const errorEl = document.getElementById('modalAcceptError');

    if (!modal) return;
    if (briefName) briefName.textContent = brief.title;
    if (checkbox) checkbox.checked = false;
    if (notes) notes.value = '';
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    checkbox?.focus();
  }

  async function downloadAllDeliverableFiles(): Promise<void> {
    const activeBrief = briefs.find((b) => b.id === selectedBriefId);
    if (!activeBrief || !isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(activeBrief, currentUser)) {
      return;
    }
    if (!canDownloadFinalFiles(activeBrief)) return;
    await verifyBackendFinalFilesAccess(activeBrief);
    const verifiedEntry = backendVerificationState.get(activeBrief.id);
    if (!verifiedEntry || verifiedEntry.status !== 'unlocked' || !verifiedEntry.files.length) {
      return;
    }

    const label = document.getElementById('downloadAllBtnLabel');
    const btn = document.getElementById('downloadAllDeliverablesBtn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;

    const total = verifiedEntry.files.length;
    for (let i = 0; i < total; i++) {
      const f = verifiedEntry.files[i];
      if (label) label.textContent = `Downloading ${i + 1} of ${total}...`;
      await triggerAuthorizedBackendDownload(f.downloadEndpoint, f.name);
      if (i < total - 1) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }

    if (label) label.textContent = 'Download All Files';
    if (btn) btn.disabled = false;
  }

  // Trigger handlers for "View File", "Request Revision", and "Accept Delivery"
  const handleViewDeliverables = () => {
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser)) return;
    const verifiedEntry = backendVerificationState.get(brief.id);
    if (canDownloadFinalFiles(brief) && verifiedEntry?.status === 'unlocked' && verifiedEntry.files.length > 0) {
      const first = verifiedEntry.files[0];
      openFilePreviewModal(
        {
          id: first.id,
          briefId: first.briefId,
          clientUid: brief.clientUid,
          uploadedByUid: '',
          uploadedByRole: 'admin',
          category: 'deliverable',
          name: first.name,
          sizeBytes: first.sizeBytes,
          contentType: first.contentType,
          downloadUrl: '',
          downloadEndpoint: first.downloadEndpoint,
          createdAt: null,
        },
        brief
      );
      return;
    }
    if (currentProofPreviewFiles.length > 0) {
      openFilePreviewModal(currentProofPreviewFiles[0], brief);
      return;
    }
    const safeProofUrl = resolveProofPreviewUrl(brief);
    if (safeProofUrl) {
      openFilePreviewModal(
        {
          id: 'proof_preview',
          briefId: brief.id,
          clientUid: brief.clientUid,
          uploadedByUid: '',
          uploadedByRole: 'admin',
          category: 'proof_preview',
          name: `${brief.orderNumber} Watermarked Proof Preview`,
          sizeBytes: 0,
          contentType: 'image/png',
          downloadUrl: safeProofUrl,
          createdAt: brief.updatedAt,
        },
        brief
      );
    }
  };
  previewDeliverablesBtn?.addEventListener('click', handleViewDeliverables);
  document.getElementById('panelPreviewDeliverablesBtn')?.addEventListener('click', handleViewDeliverables);

  const handleOpenRevision = () => {
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief) return;
    openRequestRevisionModal(brief);
  };
  toggleRevisionFormBtn?.addEventListener('click', handleOpenRevision);
  document.getElementById('panelRequestRevisionBtn')?.addEventListener('click', handleOpenRevision);

  const handleOpenAccept = () => {
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief) return;
    openAcceptDeliveryModal(brief);
  };
  acceptDeliveryBtn?.addEventListener('click', handleOpenAccept);
  document.getElementById('panelAcceptDeliveryBtn')?.addEventListener('click', handleOpenAccept);

  document.getElementById('downloadAllDeliverablesBtn')?.addEventListener('click', () => {
    void downloadAllDeliverableFiles();
  });

  // Interactive Proof Pin Annotation System
  interface ProofAnnotationPin {
    id: string;
    number: number;
    xPercent: number;
    yPercent: number;
    comment: string;
  }
  let activeProofPins: ProofAnnotationPin[] = [];
  let isPinAnnotationMode = false;

  interface InteractiveZoomOptions {
    stageEl: HTMLElement;
    layerEl: HTMLElement;
    zoomInBtn?: HTMLButtonElement | null;
    zoomOutBtn?: HTMLButtonElement | null;
    resetBtn?: HTMLButtonElement | null;
  }

  interface InteractiveZoomHandle {
    reset: () => void;
    didJustDrag: () => boolean;
    getScale: () => number;
    destroy: () => void;
  }

  function createInteractiveZoomController(opts: InteractiveZoomOptions): InteractiveZoomHandle {
    const { stageEl, layerEl, zoomInBtn, zoomOutBtn, resetBtn } = opts;
    const MIN_SCALE = 1;
    const MAX_SCALE = 4;
    const STEP = 0.5;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let wasDragging = false;
    let dragDistance = 0;

    const pointers = new Map<number, { x: number; y: number }>();
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let lastPanX = 0;
    let lastPanY = 0;

    function clampTranslation(nextTx: number, nextTy: number, nextScale: number): { x: number; y: number } {
      if (nextScale <= 1.01) return { x: 0, y: 0 };
      const stageRect = stageEl.getBoundingClientRect();
      const baseW = layerEl.offsetWidth || stageRect.width;
      const baseH = layerEl.offsetHeight || stageRect.height;
      const maxX = Math.max(0, (baseW * nextScale - stageRect.width) / 2 + 24);
      const maxY = Math.max(0, (baseH * nextScale - stageRect.height) / 2 + 24);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextTx)),
        y: Math.max(-maxY, Math.min(maxY, nextTy)),
      };
    }

    function applyTransform(interacting = false): void {
      layerEl.classList.toggle('is-interacting', interacting);
      stageEl.classList.toggle('is-interacting', interacting);
      const zoomed = scale > 1.02;
      stageEl.classList.toggle('is-zoomed', zoomed);
      const clamped = clampTranslation(tx, ty, scale);
      tx = clamped.x;
      ty = clamped.y;
      layerEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      if (resetBtn) {
        resetBtn.textContent = `${Math.round(scale * 100)}%`;
      }
      if (zoomOutBtn) zoomOutBtn.disabled = scale <= MIN_SCALE + 0.01;
      if (zoomInBtn) zoomInBtn.disabled = scale >= MAX_SCALE - 0.01;
    }

    function setScale(nextScale: number, focusClientX?: number, focusClientY?: number, interacting = false): void {
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
      if (clampedScale <= 1.01) {
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform(interacting);
        return;
      }
      if (focusClientX !== undefined && focusClientY !== undefined) {
        const rect = stageEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const ratio = clampedScale / scale;
        tx = tx * ratio - (focusClientX - cx) * (ratio - 1);
        ty = ty * ratio - (focusClientY - cy) * (ratio - 1);
      }
      scale = clampedScale;
      applyTransform(interacting);
    }

    function pointerDistance(): number {
      const pts = Array.from(pointers.values());
      if (pts.length < 2) return 0;
      const dx = pts[0].x - pts[1].x;
      const dy = pts[0].y - pts[1].y;
      return Math.hypot(dx, dy);
    }

    function pointerMidpoint(): { x: number; y: number } {
      const pts = Array.from(pointers.values());
      if (pts.length < 2) return pts[0] || { x: 0, y: 0 };
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    }

    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType === 'touch' || scale > 1.02) {
        try {
          stageEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore browsers that reject capture on synthetic pointers.
        }
      }
      if (pointers.size === 1) {
        dragDistance = 0;
        lastPanX = e.clientX;
        lastPanY = e.clientY;
        wasDragging = false;
      } else if (pointers.size === 2) {
        pinchStartDist = pointerDistance();
        pinchStartScale = scale;
        wasDragging = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2 && pinchStartDist > 10) {
        const dist = pointerDistance();
        const mid = pointerMidpoint();
        const targetScale = pinchStartScale * (dist / pinchStartDist);
        setScale(targetScale, mid.x, mid.y, true);
        wasDragging = true;
        return;
      }

      if (pointers.size === 1 && scale > 1.02) {
        const dx = e.clientX - lastPanX;
        const dy = e.clientY - lastPanY;
        dragDistance += Math.hypot(dx, dy);
        if (dragDistance > 6) {
          wasDragging = true;
        }
        tx += dx;
        ty += dy;
        lastPanX = e.clientX;
        lastPanY = e.clientY;
        applyTransform(true);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const hadSingle = pointers.size === 1;
      pointers.delete(e.pointerId);
      if (pointers.size === 1) {
        const remaining = Array.from(pointers.values())[0];
        lastPanX = remaining.x;
        lastPanY = remaining.y;
      }
      if (pointers.size === 0) {
        applyTransform(false);
        if (hadSingle && dragDistance <= 8 && !wasDragging && !(e.target as HTMLElement | null)?.closest('button')) {
          const now = Date.now();
          const nearPrevTap = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 36;
          if (now - lastTapTime < 300 && nearPrevTap) {
            lastTapTime = 0;
            if (scale > 1.15) {
              setScale(1, undefined, undefined, false);
            } else {
              setScale(2.25, e.clientX, e.clientY, false);
            }
            wasDragging = true;
          } else {
            lastTapTime = now;
            lastTapX = e.clientX;
            lastTapY = e.clientY;
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && scale <= 1.02) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.3 : -0.3;
      setScale(scale + delta, e.clientX, e.clientY, true);
      window.setTimeout(() => applyTransform(false), 90);
    };

    const onZoomIn = () => setScale(scale + STEP, undefined, undefined, false);
    const onZoomOut = () => setScale(scale - STEP, undefined, undefined, false);
    const onReset = () => setScale(1, undefined, undefined, false);

    stageEl.addEventListener('pointerdown', onPointerDown);
    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerup', onPointerUp);
    stageEl.addEventListener('pointercancel', onPointerUp);
    stageEl.addEventListener('wheel', onWheel, { passive: false });
    zoomInBtn?.addEventListener('click', onZoomIn);
    zoomOutBtn?.addEventListener('click', onZoomOut);
    resetBtn?.addEventListener('click', onReset);

    applyTransform(false);

    return {
      reset: onReset,
      didJustDrag: () => wasDragging,
      getScale: () => scale,
      destroy: () => {
        stageEl.removeEventListener('pointerdown', onPointerDown);
        stageEl.removeEventListener('pointermove', onPointerMove);
        stageEl.removeEventListener('pointerup', onPointerUp);
        stageEl.removeEventListener('pointercancel', onPointerUp);
        stageEl.removeEventListener('wheel', onWheel);
        zoomInBtn?.removeEventListener('click', onZoomIn);
        zoomOutBtn?.removeEventListener('click', onZoomOut);
        resetBtn?.removeEventListener('click', onReset);
      },
    };
  }

  const proofStageEl = document.getElementById('proofPreviewStage');
  const proofTransformLayerEl = document.getElementById('proofTransformLayer');
  const proofZoomInBtn = document.getElementById('proofZoomInBtn') as HTMLButtonElement | null;
  const proofZoomOutBtn = document.getElementById('proofZoomOutBtn') as HTMLButtonElement | null;
  const proofZoomResetBtn = document.getElementById('proofZoomResetBtn') as HTMLButtonElement | null;
  const inlineProofZoom =
    proofStageEl && proofTransformLayerEl
      ? createInteractiveZoomController({
          stageEl: proofStageEl,
          layerEl: proofTransformLayerEl,
          zoomInBtn: proofZoomInBtn,
          zoomOutBtn: proofZoomOutBtn,
          resetBtn: proofZoomResetBtn,
        })
      : null;

  const proofAnnotateToggleBtn = document.getElementById('proofAnnotateToggleBtn') as HTMLButtonElement | null;
  const proofAnnotateToggleLabel = document.getElementById('proofAnnotateToggleLabel');
  const proofAnnotateHint = document.getElementById('proofAnnotateHint');
  const proofPinsCountBadge = document.getElementById('proofPinsCountBadge');
  const proofPinOverlay = document.getElementById('proofPinOverlay');
  const proofPinsTray = document.getElementById('proofPinsTray');
  const proofPinsItemsList = document.getElementById('proofPinsItemsList');
  const proofClearPinsBtn = document.getElementById('proofClearPinsBtn') as HTMLButtonElement | null;

  function renderProofPins(): void {
    if (!proofPinOverlay) return;
    proofPinOverlay.innerHTML = '';
    if (proofPinsItemsList) proofPinsItemsList.innerHTML = '';

    if (proofPinsCountBadge) {
      if (activeProofPins.length > 0) {
        proofPinsCountBadge.textContent = `${activeProofPins.length} ${activeProofPins.length === 1 ? 'pin' : 'pins'} added`;
        proofPinsCountBadge.classList.remove('hidden');
      } else {
        proofPinsCountBadge.classList.add('hidden');
      }
    }

    if (proofPinsTray) {
      proofPinsTray.classList.toggle('hidden', activeProofPins.length === 0);
    }

    activeProofPins.forEach((pin) => {
      // 1. Touch-friendly Overlay Pin Marker (32px visual + 52px invisible tap hit zone)
      const pinEl = document.createElement('button');
      pinEl.type = 'button';
      pinEl.className = 'pra-pin-marker absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-[#1dbf73] border-2 border-white text-white font-bold text-[11px] flex items-center justify-center shadow-md ring-2 ring-[#095d39]/40 cursor-pointer pointer-events-auto transition-transform hover:scale-125 active:scale-110 z-30 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#1dbf73]/60';
      pinEl.style.left = `${pin.xPercent.toFixed(1)}%`;
      pinEl.style.top = `${pin.yPercent.toFixed(1)}%`;
      pinEl.textContent = String(pin.number);
      pinEl.title = `Pin #${pin.number}: ${pin.comment}`;
      pinEl.setAttribute('aria-label', `Edit Pin ${pin.number}: ${pin.comment}`);
      pinEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const updated = window.prompt(`Edit note for Pin #${pin.number}:`, pin.comment);
        if (updated !== null && updated.trim()) {
          pin.comment = updated.trim().slice(0, 200);
          renderProofPins();
        }
      });
      proofPinOverlay.appendChild(pinEl);

      // 2. Tray Chip
      if (proofPinsItemsList) {
        const chip = document.createElement('div');
        chip.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg bg-white border border-[#b9dfc9] text-xs text-[#111827] shadow-xs';

        const numSpan = document.createElement('span');
        numSpan.className = 'w-5 h-5 sm:w-4 sm:h-4 rounded-full bg-[#1dbf73] text-white text-[10px] font-bold flex items-center justify-center shrink-0';
        numSpan.textContent = String(pin.number);

        const commentSpan = document.createElement('span');
        commentSpan.className = 'max-w-[180px] sm:max-w-[200px] truncate font-medium';
        commentSpan.textContent = pin.comment;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center text-[#719280] hover:text-[#dc2626] -mr-1 cursor-pointer rounded-full';
        delBtn.innerHTML = '<i class="fa-solid fa-xmark text-xs sm:text-[10px]" aria-hidden="true"></i>';
        delBtn.title = 'Remove pin';
        delBtn.setAttribute('aria-label', `Remove Pin ${pin.number}`);
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          activeProofPins = activeProofPins.filter((p) => p.id !== pin.id);
          activeProofPins.forEach((p, idx) => { p.number = idx + 1; });
          renderProofPins();
        });

        chip.append(numSpan, commentSpan, delBtn);
        proofPinsItemsList.appendChild(chip);
      }
    });
  }

  proofAnnotateToggleBtn?.addEventListener('click', () => {
    isPinAnnotationMode = !isPinAnnotationMode;
    if (proofAnnotateToggleBtn) {
      proofAnnotateToggleBtn.className = isPinAnnotationMode
        ? 'min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#095d39] text-white border border-[#095d39] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]'
        : 'min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-full bg-white hover:bg-[#e4fef1] border border-[#CFE3D4] text-xs font-semibold text-[#111827] cursor-pointer inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]';
    }
    if (proofAnnotateToggleLabel) {
      proofAnnotateToggleLabel.textContent = isPinAnnotationMode ? 'Done Pinning' : 'Pin Annotations';
    }
    if (proofAnnotateHint) {
      proofAnnotateHint.classList.toggle('hidden', !isPinAnnotationMode);
    }
    if (proofStageEl) {
      proofStageEl.classList.toggle('is-annotating', isPinAnnotationMode);
    }
    if (proofPinOverlay) {
      proofPinOverlay.style.pointerEvents = isPinAnnotationMode ? 'auto' : 'none';
    }
  });

  proofPinOverlay?.addEventListener('click', (e) => {
    if (!isPinAnnotationMode) return;
    if (inlineProofZoom?.didJustDrag()) return;
    const rect = proofPinOverlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPercent = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    const note = window.prompt(
      `Pin #${activeProofPins.length + 1} at (${Math.round(xPercent)}%, ${Math.round(yPercent)}%)\nEnter adjustment note (e.g., "Fix vector curve", "Pantone 186 C"):`
    );
    if (!note || !note.trim()) return;
    activeProofPins.push({
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      number: activeProofPins.length + 1,
      xPercent,
      yPercent,
      comment: note.trim().slice(0, 200),
    });
    renderProofPins();
  });

  proofClearPinsBtn?.addEventListener('click', () => {
    activeProofPins = [];
    renderProofPins();
  });

  resetProofPinsFn = () => {
    activeProofPins = [];
    isPinAnnotationMode = false;
    inlineProofZoom?.reset();
    renderProofPins();
    if (proofAnnotateHint) proofAnnotateHint.classList.add('hidden');
    if (proofStageEl) proofStageEl.classList.remove('is-annotating');
    if (proofPinOverlay) proofPinOverlay.style.pointerEvents = 'none';
    if (proofAnnotateToggleLabel) proofAnnotateToggleLabel.textContent = 'Pin Annotations';
    if (proofAnnotateToggleBtn) {
      proofAnnotateToggleBtn.className = 'min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-full bg-white hover:bg-[#e4fef1] border border-[#CFE3D4] text-xs font-semibold text-[#111827] cursor-pointer inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#1dbf73]';
    }
  };

  // Inline Proof & Approval Workflow Handlers (Ready for Review)
  const proofApproveUnlockBtn = document.getElementById('proofApproveUnlockBtn') as HTMLButtonElement | null;
  const proofApproveUnlockLabel = document.getElementById('proofApproveUnlockLabel');
  const proofRequestRevisionBtn = document.getElementById('proofRequestRevisionBtn') as HTMLButtonElement | null;
  const proofRevisionForm = document.getElementById('proofRevisionForm') as HTMLFormElement | null;
  const proofRevisionNoteInput = document.getElementById('proofRevisionNoteInput') as HTMLTextAreaElement | null;
  const proofRevisionAttachment = document.getElementById('proofRevisionAttachment') as HTMLInputElement | null;
  const proofRevisionCharCount = document.getElementById('proofRevisionCharCount');
  const proofRevisionError = document.getElementById('proofRevisionError');
  const proofRevisionCancelBtn = document.getElementById('proofRevisionCancelBtn') as HTMLButtonElement | null;
  const proofRevisionSubmitBtn = document.getElementById('proofRevisionSubmitBtn') as HTMLButtonElement | null;
  const proofRevisionSubmitLabel = document.getElementById('proofRevisionSubmitLabel');
  const proofActionFeedback = document.getElementById('proofActionFeedback');

  proofRequestRevisionBtn?.addEventListener('click', () => {
    if (!proofRevisionForm) return;
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (brief) {
      if (!isReviewStageStatus(brief.status) || isRevisionStageStatus(brief.status)) {
        if (proofActionFeedback) {
          proofActionFeedback.textContent = 'A revision is already in progress or not available at this stage.';
          proofActionFeedback.className = 'text-xs font-medium text-[#dc2626] block';
        }
        return;
      }
      const allowance = computeRevisionAllowance(
        brief.numberOfRevisions,
        currentRevisionRequestCount,
        isRevisionStageStatus(brief.status) || Boolean(brief.revisionNote || brief.revisionFeedback)
      );
      if (!allowance.canRequestRevision) {
        if (proofActionFeedback) {
          proofActionFeedback.textContent = 'No included revisions remain on this order.';
          proofActionFeedback.className = 'text-xs font-medium text-[#dc2626] block';
        }
        return;
      }
    }
    const isHidden = proofRevisionForm.classList.contains('hidden');
    proofRevisionForm.classList.toggle('hidden', !isHidden);
    if (proofRevisionError) proofRevisionError.classList.add('hidden');
    if (isHidden) {
      if (activeProofPins.length > 0 && proofRevisionNoteInput) {
        const pinHeader = 'Visual Pin Annotations:';
        if (!proofRevisionNoteInput.value.includes(pinHeader)) {
          const pinText = activeProofPins.map((p) => `• Pin #${p.number} [${Math.round(p.xPercent)}%, ${Math.round(p.yPercent)}%]: ${p.comment}`).join('\n');
          const existing = proofRevisionNoteInput.value.trim();
          proofRevisionNoteInput.value = `${pinHeader}\n${pinText}${existing ? `\n\n${existing}` : ''}`;
          if (proofRevisionCharCount) {
            proofRevisionCharCount.textContent = `${proofRevisionNoteInput.value.length} / 1000`;
          }
        }
      }
      proofRevisionNoteInput?.focus();
    }
  });

  proofRevisionCancelBtn?.addEventListener('click', () => {
    proofRevisionForm?.classList.add('hidden');
    if (proofRevisionError) proofRevisionError.classList.add('hidden');
  });

  proofRevisionNoteInput?.addEventListener('input', () => {
    const len = proofRevisionNoteInput.value.length;
    if (proofRevisionCharCount) proofRevisionCharCount.textContent = `${len} / 1000`;
    if (len >= 5 && proofRevisionError) proofRevisionError.classList.add('hidden');
  });

  proofRevisionForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmittingRevision) return;
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (
      !brief ||
      !isClientRecordOwner(brief, currentUser) ||
      !isReviewStageStatus(brief.status) ||
      isRevisionStageStatus(brief.status)
    ) {
      return;
    }
    const activeUser = currentUser;
    if (!activeUser) return;

    const allowance = computeRevisionAllowance(
      brief.numberOfRevisions,
      currentRevisionRequestCount,
      Boolean(brief.revisionNote || brief.revisionFeedback)
    );
    if (!allowance.canRequestRevision) {
      if (proofRevisionError) {
        proofRevisionError.textContent = 'All included revisions for this order have already been used.';
        proofRevisionError.classList.remove('hidden');
      }
      return;
    }

    const sanitized = sanitizeRevisionNote(proofRevisionNoteInput?.value || '');
    if (!sanitized.valid) {
      if (proofRevisionError) {
        proofRevisionError.textContent = sanitized.error;
        proofRevisionError.classList.remove('hidden');
      }
      proofRevisionNoteInput?.focus();
      return;
    }

    const revFile = proofRevisionAttachment?.files?.[0] || null;
    if (revFile) {
      const fileCheck = validateClientUploadFile(revFile);
      if (!fileCheck.valid) {
        if (proofRevisionError) {
          proofRevisionError.textContent = fileCheck.error;
          proofRevisionError.classList.remove('hidden');
        }
        return;
      }
    }

    isSubmittingRevision = true;
    if (proofRevisionSubmitBtn) proofRevisionSubmitBtn.disabled = true;
    if (proofRevisionSubmitLabel) proofRevisionSubmitLabel.textContent = 'Submitting...';
    if (proofRevisionError) proofRevisionError.classList.add('hidden');

    try {
      let uploadedAttachment: PortalChatAttachment | null = null;
      let uploadedRefMeta: Record<string, unknown> | null = null;
      if (revFile) {
        const uploadRes = await uploadFileToPortalStorage(
          revFile,
          activeUser.uid,
          brief.id,
          'reference'
        );
        const attachmentName = revFile.name.slice(0, 200);
        const attachmentContentType = (uploadRes.contentType || 'application/octet-stream').slice(0, 120);
        const attachmentSizeBytes = Math.min(52428800, Math.max(0, uploadRes.sizeBytes || 0));
        const safeStoragePath = uploadRes.storagePath.slice(0, 500);
        uploadedAttachment = {
          name: attachmentName,
          url: '',
          storagePath: safeStoragePath,
          bucket: uploadRes.bucket,
          contentType: attachmentContentType,
          sizeBytes: attachmentSizeBytes,
        };
        uploadedRefMeta = {
          id: generateSafeId('file'),
          briefId: brief.id,
          clientUid: activeUser.uid,
          uploadedByUid: activeUser.uid,
          uploadedByRole: 'client',
          category: 'reference',
          name: attachmentName,
          sizeBytes: attachmentSizeBytes,
          contentType: attachmentContentType,
          storagePath: safeStoragePath,
          bucket: uploadRes.bucket,
          createdAt: new Date().toISOString(),
        };
      }

      await requestClientRevision(brief.id, sanitized.note);

      if (uploadedRefMeta) {
        try {
          await addClientReferenceFiles(brief.id, [uploadedRefMeta]);
          const nextRefRecord: BriefFileRecord = {
            id: String(uploadedRefMeta.id || generateSafeId('file')),
            briefId: brief.id,
            clientUid: activeUser.uid,
            uploadedByUid: activeUser.uid,
            uploadedByRole: 'client',
            category: 'reference',
            name: String(uploadedRefMeta.name || 'Reference File'),
            sizeBytes: Number(uploadedRefMeta.sizeBytes || 0),
            contentType: String(uploadedRefMeta.contentType || 'application/octet-stream'),
            downloadUrl: '',
            storagePath: String(uploadedRefMeta.storagePath || ''),
            bucket: String(uploadedRefMeta.bucket || SUPABASE_BUCKETS.references),
            createdAt: String(uploadedRefMeta.createdAt || new Date().toISOString()),
          };
          brief.referenceFiles = [nextRefRecord, ...brief.referenceFiles];
          currentReferenceFilesList = [nextRefRecord, ...currentReferenceFilesList];
          renderReferenceFilesCollection(
            referenceFilesListEl,
            currentReferenceFilesList,
            'No reference files uploaded yet.'
          );
        } catch (metaErr) {
          console.warn('Revision attachment metadata update skipped:', metaErr);
        }
      }

      try {
        await addMessage({
          brief_id: brief.id,
          sender_id: activeUser.uid,
          sender_name: (activeUser.displayName || 'Client').slice(0, 120),
          sender_role: 'client',
          kind: 'revision_request',
          content: sanitized.note,
          attachments: (uploadedAttachment ? [uploadedAttachment] : []) as unknown as Json,
        });
        const latestMsgs = await listMessages(brief.id);
        reconcileMessagesList(latestMsgs, brief, activeUser);
      } catch (msgErr) {
        console.warn('Revision saved, but revision chat message insert was skipped:', msgErr);
      }

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: activeUser.uid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'revision_request',
        status: 'Revision',
        title: 'Proof revision requested',
        body: `“${brief.title}” revision note: ${sanitized.note.slice(0, 140)}`,
      });

      proofRevisionForm.reset();
      proofRevisionForm.classList.add('hidden');
      if (proofRevisionCharCount) proofRevisionCharCount.textContent = '0 / 1000';
      if (proofActionFeedback) {
        proofActionFeedback.textContent = 'Revision request sent to Press Ready Art.';
        proofActionFeedback.className = 'text-xs font-medium text-[#0b7a4b] block';
      }
      showToastNotification({
        id: `proof-revision-${brief.id}-${Date.now()}`,
        variant: 'info',
        title: 'Revision requested',
        message: 'Your feedback note was saved and sent to the studio team.',
        durationMs: 5500,
      });
    } catch (err) {
      if (proofRevisionError) {
        proofRevisionError.textContent = describeSupabaseActionError(err, 'submit revision note');
        proofRevisionError.classList.remove('hidden');
      }
      logSnapshotErrorSafely(err, OperationType.UPDATE, `briefs/${brief.id}`);
    } finally {
      isSubmittingRevision = false;
      if (proofRevisionSubmitBtn) proofRevisionSubmitBtn.disabled = false;
      if (proofRevisionSubmitLabel) proofRevisionSubmitLabel.textContent = 'Submit Revision';
    }
  });

  proofApproveUnlockBtn?.addEventListener('click', () => {
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser) || !isReviewStageStatus(brief.status)) {
      return;
    }
    openAcceptDeliveryModal(brief);
  });

  // Modal 1: Request Revision Form Submission
  const revisionModalForm = document.getElementById('modalRevisionForm') as HTMLFormElement | null;
  const revisionModalText = document.getElementById('modalRevisionText') as HTMLTextAreaElement | null;
  const revisionModalAttachment = document.getElementById('modalRevisionAttachment') as HTMLInputElement | null;
  const revisionModalError = document.getElementById('modalRevisionError');
  const revisionModalSubmitBtn = document.getElementById('submitRevisionModalBtn') as HTMLButtonElement | null;
  const revisionModalSubmitText = document.getElementById('submitRevisionModalBtnText');
  const revisionModalCount = document.getElementById('modalRevisionCount');

  revisionModalText?.addEventListener('input', () => {
    const len = revisionModalText.value.length;
    if (revisionModalCount) {
      revisionModalCount.textContent = `${len} / 1000 characters`;
    }
    if (len >= 5 && revisionModalError) {
      revisionModalError.classList.add('hidden');
    }
  });

  revisionModalForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmittingRevision) return;
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser)) return;
    const activeUser = currentUser;
    if (!activeUser) return;

    if (!isReviewStageStatus(brief.status) || isRevisionStageStatus(brief.status)) {
      if (revisionModalError) {
        revisionModalError.textContent = 'Revisions can only be requested when the order is Delivered or Ready for Review.';
        revisionModalError.classList.remove('hidden');
      }
      return;
    }

    const allowance = computeRevisionAllowance(
      brief.numberOfRevisions,
      currentRevisionRequestCount,
      Boolean(brief.revisionNote || brief.revisionFeedback)
    );
    if (!allowance.canRequestRevision) {
      if (revisionModalError) {
        revisionModalError.textContent = 'All included revisions for this order have already been used.';
        revisionModalError.classList.remove('hidden');
      }
      return;
    }

    const sanitized = sanitizeRevisionNote(revisionModalText?.value || '');
    if (!sanitized.valid) {
      if (revisionModalError) {
        revisionModalError.textContent = sanitized.error;
        revisionModalError.classList.remove('hidden');
      }
      revisionModalText?.focus();
      return;
    }

    const file = revisionModalAttachment?.files?.[0] || null;
    if (file) {
      const fileCheck = validateClientUploadFile(file);
      if (!fileCheck.valid) {
        if (revisionModalError) {
          revisionModalError.textContent = fileCheck.error;
          revisionModalError.classList.remove('hidden');
        }
        return;
      }
    }

    isSubmittingRevision = true;
    if (revisionModalSubmitBtn) revisionModalSubmitBtn.disabled = true;
    if (revisionModalSubmitText) revisionModalSubmitText.textContent = 'Submitting Revision...';
    if (revisionModalError) revisionModalError.classList.add('hidden');

    try {
      let uploadedAttachment: PortalChatAttachment | null = null;
      let uploadedRefMeta: Record<string, unknown> | null = null;
      if (file) {
        const uploadRes = await uploadFileToPortalStorage(file, activeUser.uid, brief.id, 'reference');
        const attachmentName = file.name.slice(0, 200);
        const attachmentContentType = (uploadRes.contentType || 'application/octet-stream').slice(0, 120);
        const attachmentSizeBytes = Math.min(52428800, Math.max(0, uploadRes.sizeBytes || 0));
        const safeStoragePath = uploadRes.storagePath.slice(0, 500);
        uploadedAttachment = {
          name: attachmentName,
          url: '',
          storagePath: safeStoragePath,
          bucket: uploadRes.bucket,
          contentType: attachmentContentType,
          sizeBytes: attachmentSizeBytes,
        };
        uploadedRefMeta = {
          id: generateSafeId('file'),
          briefId: brief.id,
          clientUid: activeUser.uid,
          uploadedByUid: activeUser.uid,
          uploadedByRole: 'client',
          category: 'reference',
          name: attachmentName,
          sizeBytes: attachmentSizeBytes,
          contentType: attachmentContentType,
          storagePath: safeStoragePath,
          bucket: uploadRes.bucket,
          createdAt: new Date().toISOString(),
        };
      }

      await requestClientRevision(brief.id, sanitized.note);

      if (uploadedRefMeta) {
        try {
          await addClientReferenceFiles(brief.id, [uploadedRefMeta]);
          const nextRefRecord: BriefFileRecord = {
            id: String(uploadedRefMeta.id || generateSafeId('file')),
            briefId: brief.id,
            clientUid: activeUser.uid,
            uploadedByUid: activeUser.uid,
            uploadedByRole: 'client',
            category: 'reference',
            name: String(uploadedRefMeta.name || 'Reference File'),
            sizeBytes: Number(uploadedRefMeta.sizeBytes || 0),
            contentType: String(uploadedRefMeta.contentType || 'application/octet-stream'),
            downloadUrl: '',
            storagePath: String(uploadedRefMeta.storagePath || ''),
            bucket: String(uploadedRefMeta.bucket || SUPABASE_BUCKETS.references),
            createdAt: String(uploadedRefMeta.createdAt || new Date().toISOString()),
          };
          brief.referenceFiles = [nextRefRecord, ...brief.referenceFiles];
          currentReferenceFilesList = [nextRefRecord, ...currentReferenceFilesList];
          renderReferenceFilesCollection(
            referenceFilesListEl,
            currentReferenceFilesList,
            'No reference files uploaded yet.'
          );
        } catch (metaErr) {
          console.warn('Revision attachment metadata update skipped:', metaErr);
        }
      }

      try {
        await addMessage({
          brief_id: brief.id,
          sender_id: activeUser.uid,
          sender_name: (activeUser.displayName || 'Client').slice(0, 120),
          sender_role: 'client',
          kind: 'revision_request',
          content: sanitized.note,
          attachments: (uploadedAttachment ? [uploadedAttachment] : []) as unknown as Json,
        });
        const latestMsgs = await listMessages(brief.id);
        reconcileMessagesList(latestMsgs, brief, activeUser);
      } catch (msgErr) {
        console.warn('Revision requested, but chat message insert was skipped:', msgErr);
      }

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: activeUser.uid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'revision_request',
        status: 'Revision',
        title: 'Revision requested',
        body: `“${brief.title}” revision: ${sanitized.note.slice(0, 120)}`,
      });
      showPortalToastNotification({
        title: 'Revision request sent',
        body: `Your revision feedback for “${brief.title}” has been sent to the studio.`,
        type: 'revision_request',
        status: 'Revision',
        briefId: brief.id,
        dedupeKey: `brief-update:${brief.id}:Revision:revision_request`,
        triggerBrowserNotification: false,
      });

      const revModal = document.getElementById('requestRevisionModal');
      if (revModal) {
        revModal.classList.add('hidden');
        revModal.classList.remove('flex');
      }
      revisionModalForm.reset();
    } catch (err) {
      if (revisionModalError) {
        revisionModalError.textContent = describeSupabaseActionError(err, 'submit revision request');
        revisionModalError.classList.remove('hidden');
      }
      logSnapshotErrorSafely(err, OperationType.UPDATE, `briefs/${brief.id}`);
    } finally {
      isSubmittingRevision = false;
      if (revisionModalSubmitBtn) revisionModalSubmitBtn.disabled = false;
      if (revisionModalSubmitText) revisionModalSubmitText.textContent = 'Submit Revision Request';
    }
  });

  // Modal 2: Accept Delivery Form Submission
  const acceptModalForm = document.getElementById('modalAcceptForm') as HTMLFormElement | null;
  const acceptModalCheckbox = document.getElementById('modalAcceptCheckbox') as HTMLInputElement | null;
  const acceptModalNotes = document.getElementById('modalAcceptNotes') as HTMLTextAreaElement | null;
  const acceptModalError = document.getElementById('modalAcceptError');
  const acceptModalSubmitBtn = document.getElementById('submitAcceptModalBtn') as HTMLButtonElement | null;
  const acceptModalSubmitText = document.getElementById('submitAcceptModalBtnText');

  acceptModalForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isAcceptingDelivery) return;
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser)) return;
    const activeUser = currentUser;
    if (!activeUser) return;

    if (!isReviewStageStatus(brief.status)) {
      if (acceptModalError) {
        acceptModalError.textContent = 'Order can only be accepted when deliverables are Delivered or Ready for Review.';
        acceptModalError.classList.remove('hidden');
      }
      return;
    }

    if (!acceptModalCheckbox?.checked) {
      if (acceptModalError) {
        acceptModalError.textContent = 'Please confirm that you have inspected the watermarked artwork preview by checking the box.';
        acceptModalError.classList.remove('hidden');
      }
      return;
    }

    isAcceptingDelivery = true;
    if (acceptModalSubmitBtn) acceptModalSubmitBtn.disabled = true;
    if (acceptModalSubmitText) acceptModalSubmitText.textContent = 'Confirming Approval...';
    if (acceptModalError) acceptModalError.classList.add('hidden');

    const isPaid = isOrderPaymentVerified(brief);

    try {
      const orderId = (brief.id || '').trim();
      const notes = acceptModalNotes?.value.trim() || '';

      await acceptLatestDelivery(orderId);

      // Secondary non-blocking audit message & activity event
      try {
        await addMessage({
          brief_id: orderId,
          sender_id: activeUser.uid,
          sender_name: (activeUser.displayName || 'Client').slice(0, 120),
          sender_role: 'client',
          kind: 'delivery_note',
          content: notes
            ? `Delivery accepted and approved by client: ${notes.slice(0, 1800)}`
            : isPaid
            ? 'Delivery accepted and approved by client. Final print files unlocked.'
            : 'Delivery accepted by client. Final files remain locked until admin verifies payment.',
          attachments: [],
        });
        const latestMsgs = await listMessages(orderId);
        reconcileMessagesList(latestMsgs, brief, activeUser);
      } catch (noteErr) {
        console.warn('Delivery accepted, but delivery note message was skipped:', noteErr);
      }

      try {
        await emitPortalNotification({
          briefId: orderId,
          briefTitle: brief.title,
          clientUid: activeUser.uid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: 'delivery_accepted',
          status: 'Order Completed',
          title: 'Order completed',
          body: `“${brief.title}” delivery accepted by client.`,
        });
      } catch (notifErr) {
        console.warn('Delivery accepted, but admin notification was skipped:', notifErr);
      }

      const acceptModal = document.getElementById('acceptDeliveryModal');
      if (acceptModal) {
        acceptModal.classList.add('hidden');
        acceptModal.classList.remove('flex');
      }
      acceptModalForm.reset();

      const reviewSec = document.getElementById('clientReviewSection');
      if (reviewSec) {
        reviewSec.classList.remove('hidden');
        setTimeout(() => reviewSec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
      }
    } catch (err) {
      if (acceptModalError) {
        acceptModalError.textContent = describeSupabaseActionError(err, 'accept delivery');
        acceptModalError.classList.remove('hidden');
      }
      logSnapshotErrorSafely(err, OperationType.UPDATE, `briefs/${brief.id}`);
    } finally {
      isAcceptingDelivery = false;
      if (acceptModalSubmitBtn) acceptModalSubmitBtn.disabled = false;
      if (acceptModalSubmitText) acceptModalSubmitText.textContent = 'Confirm & Accept Delivery';
    }
  });

  // Modal Close & Backdrop Handlers
  document.getElementById('closeRevisionModalBtn')?.addEventListener('click', () => {
    document.getElementById('requestRevisionModal')?.classList.add('hidden');
    document.getElementById('requestRevisionModal')?.classList.remove('flex');
  });
  document.getElementById('cancelRevisionModalBtn')?.addEventListener('click', () => {
    document.getElementById('requestRevisionModal')?.classList.add('hidden');
    document.getElementById('requestRevisionModal')?.classList.remove('flex');
  });
  document.getElementById('closeAcceptModalBtn')?.addEventListener('click', () => {
    document.getElementById('acceptDeliveryModal')?.classList.add('hidden');
    document.getElementById('acceptDeliveryModal')?.classList.remove('flex');
  });
  document.getElementById('cancelAcceptModalBtn')?.addEventListener('click', () => {
    document.getElementById('acceptDeliveryModal')?.classList.add('hidden');
    document.getElementById('acceptDeliveryModal')?.classList.remove('flex');
  });
  document.getElementById('closePreviewModalBtn')?.addEventListener('click', () => {
    document.getElementById('filePreviewModal')?.classList.add('hidden');
    document.getElementById('filePreviewModal')?.classList.remove('flex');
  });

  ['requestRevisionModal', 'acceptDeliveryModal', 'filePreviewModal', 'newBriefModal'].forEach((id) => {
    const modalEl = document.getElementById(id);
    if (modalEl) {
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) {
          modalEl.classList.add('hidden');
          modalEl.classList.remove('flex');
        }
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['requestRevisionModal', 'acceptDeliveryModal', 'filePreviewModal', 'newBriefModal'].forEach((id) => {
        const modalEl = document.getElementById(id);
        if (modalEl && !modalEl.classList.contains('hidden')) {
          modalEl.classList.add('hidden');
          modalEl.classList.remove('flex');
        }
      });
    }
  });

  // ==========================================================================
  // Modal 4: New Brief Modal (in brief.html Orders Portal)
  // ==========================================================================
  function initNewBriefModal(): void {
    const modal = document.getElementById('newBriefModal');
    const form = document.getElementById('modalNewBriefForm') as HTMLFormElement | null;
    const titleInput = document.getElementById('modalBriefTitle') as HTMLInputElement | null;
    const titleError = document.getElementById('modalBriefTitleError');
    const clientNameInput = document.getElementById('modalBriefClientName') as HTMLInputElement | null;
    const clientNameError = document.getElementById('modalBriefClientNameError');
    const serviceSelect = document.getElementById('modalBriefService') as HTMLSelectElement | null;
    const itemsInput = document.getElementById('modalBriefNumberOfItems') as HTMLInputElement | null;
    const itemsError = document.getElementById('modalBriefNumberOfItemsError');
    const complexitySelect = document.getElementById('modalBriefArtworkComplexity') as HTMLSelectElement | null;
    const complexityError = document.getElementById('modalBriefArtworkComplexityError');
    const complexityButtons = document.getElementById('modalBriefComplexityButtons');
    const descInput = document.getElementById('modalBriefDesc') as HTMLTextAreaElement | null;
    const descError = document.getElementById('modalBriefDescError');
    const fileInput = document.getElementById('modalBriefFiles') as HTMLInputElement | null;
    const fileDropzone = document.getElementById('modalBriefDropzone');
    const fileLabel = document.getElementById('modalBriefFileLabel');
    const attachedList = document.getElementById('modalBriefAttachedList');
    const clearFilesBtn = document.getElementById('modalBriefFilesClearBtn');
    const submitBtn = document.getElementById('submitNewBriefModalBtn') as HTMLButtonElement | null;
    const submitText = document.getElementById('submitNewBriefModalText');
    const submitIcon = document.getElementById('submitNewBriefModalIcon');
    const progressWrap = document.getElementById('modalNewBriefProgressWrap');
    const progressBar = document.getElementById('modalNewBriefProgressBar');
    const progressPct = document.getElementById('modalNewBriefProgressPct');
    const progressLabel = document.getElementById('modalNewBriefProgressLabel');
    const feedbackEl = document.getElementById('modalNewBriefFeedback');
    const closeBtn = document.getElementById('closeNewBriefModalBtn');
    const cancelBtn = document.getElementById('cancelNewBriefModalBtn');

    if (!modal || !form) return;

    let modalSelectedFiles: File[] = [];
    let isSubmittingModalBrief = false;

    const setModalFieldError = (
      input: HTMLElement | null,
      errorEl: HTMLElement | null,
      message: string
    ): void => {
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        input.classList.remove('border-[#b9d7c7]', 'focus:border-[#17b978]');
        input.classList.add('border-[#dc2626]', 'focus:border-[#ef4444]', 'ring-1', 'ring-[#ef4444]/40');
      }
      if (errorEl) {
        errorEl.innerHTML = '';
        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-circle-exclamation text-[10px] shrink-0';
        icon.setAttribute('aria-hidden', 'true');
        const textSpan = document.createElement('span');
        textSpan.textContent = message;
        errorEl.append(icon, textSpan);
        errorEl.classList.remove('hidden');
        errorEl.classList.add('flex');
      }
    };

    const clearModalFieldError = (input: HTMLElement | null, errorEl: HTMLElement | null): void => {
      if (input) {
        input.removeAttribute('aria-invalid');
        input.classList.remove('border-[#dc2626]', 'focus:border-[#ef4444]', 'ring-1', 'ring-[#ef4444]/40');
        input.classList.add('border-[#b9d7c7]', 'focus:border-[#17b978]');
      }
      if (errorEl) {
        errorEl.innerHTML = '';
        errorEl.classList.add('hidden');
        errorEl.classList.remove('flex');
      }
    };

    const validateModalTitle = (): boolean => {
      if (!titleInput) return true;
      const val = titleInput.value.trim();
      if (!val) {
        setModalFieldError(titleInput, titleError, 'Please enter a brief title.');
        return false;
      }
      if (val.length < 3) {
        setModalFieldError(titleInput, titleError, 'Brief title must be at least 3 characters.');
        return false;
      }
      if (val.length > 160) {
        setModalFieldError(titleInput, titleError, 'Brief title must be 160 characters or fewer.');
        return false;
      }
      clearModalFieldError(titleInput, titleError);
      return true;
    };

    if (titleInput) {
      ['input', 'change', 'blur'].forEach((evt) => {
        titleInput.addEventListener(evt, () => {
          validateModalTitle();
        });
      });
    }

    const modalOrderFields = bindSharedBriefOrderFields({
      itemsInput,
      itemsErrorEl: itemsError,
      complexitySelect,
      complexityErrorEl: complexityError,
      complexityButtonsWrapEl: complexityButtons,
      setFieldError: setModalFieldError,
      clearFieldError: clearModalFieldError,
    });

    const openModal = () => {
      if (!currentUser) {
        showAuthModal();
        return;
      }
      form.reset();
      clearModalFieldError(titleInput, titleError);
      if (titleInput) titleInput.value = '';
      modalOrderFields.resetDefaults();
      modalSelectedFiles = [];
      renderModalFiles();
      if (clientNameInput && currentUser.displayName) {
        clientNameInput.value = currentUser.displayName.slice(0, 120);
      }
      if (clientNameError) clientNameError.classList.add('hidden');
      if (descError) descError.classList.add('hidden');
      if (feedbackEl) feedbackEl.classList.add('hidden');
      if (progressWrap) progressWrap.classList.add('hidden');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      setTimeout(() => {
        if (titleInput && !titleInput.value.trim()) {
          titleInput.focus();
        } else if (clientNameInput && !clientNameInput.value.trim()) {
          clientNameInput.focus();
        } else if (descInput) {
          descInput.focus();
        }
      }, 100);
    };

    const closeModal = () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      form.reset();
      clearModalFieldError(titleInput, titleError);
      if (titleInput) titleInput.value = '';
      modalOrderFields.resetDefaults();
      modalSelectedFiles = [];
      renderModalFiles();
    };

    document.querySelectorAll('[data-open-brief-modal]').forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        openModal();
      });
    });

    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);

    const renderModalFiles = () => {
      if (!attachedList || !fileLabel) return;
      if (!modalSelectedFiles.length) {
        fileLabel.textContent = 'Attach artwork, sketches, or printer dielines';
        attachedList.innerHTML = '';
        attachedList.classList.add('hidden');
        if (clearFilesBtn) clearFilesBtn.classList.add('hidden');
        return;
      }

      fileLabel.textContent = `${modalSelectedFiles.length} file${modalSelectedFiles.length > 1 ? 's' : ''} selected`;
      attachedList.innerHTML = '';
      attachedList.classList.remove('hidden');
      if (clearFilesBtn) clearFilesBtn.classList.remove('hidden');

      modalSelectedFiles.forEach((f, idx) => {
        const item = document.createElement('div');
        item.className =
          'flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#b9d7c7] text-xs text-[#0f3325]';
        const info = document.createElement('div');
        info.className = 'flex items-center gap-2 min-w-0 flex-1';
        info.innerHTML = `
          <i class="fa-solid fa-file text-[#0b7a4b] text-xs shrink-0"></i>
          <span class="truncate font-medium">${f.name}</span>
          <span class="text-[10px] text-[#567365] shrink-0">${formatFileSize(f.size)}</span>
        `;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className =
          'w-6 h-6 rounded-lg text-[#567365] hover:text-[#dc2626] hover:bg-[#fef2f2] flex items-center justify-center cursor-pointer shrink-0';
        remove.innerHTML = '<i class="fa-solid fa-xmark text-xs"></i>';
        remove.addEventListener('click', () => {
          modalSelectedFiles.splice(idx, 1);
          renderModalFiles();
        });
        item.appendChild(info);
        item.appendChild(remove);
        attachedList.appendChild(item);
      });
    };

    const addFiles = (files: FileList | null) => {
      if (!files) return;
      let rejectedMsg = '';
      Array.from(files).forEach((f) => {
        if (modalSelectedFiles.length >= 10) {
          rejectedMsg = 'Maximum of 10 reference files allowed per brief.';
          return;
        }
        const check = validateClientUploadFile(f);
        if (!check.valid) {
          rejectedMsg = check.error;
          return;
        }
        modalSelectedFiles.push(f);
      });
      if (feedbackEl) {
        if (rejectedMsg) {
          feedbackEl.className =
            'p-3 rounded-xl text-xs font-medium bg-[#fef2f2] text-[#991b1b] border border-[#ef4444]/60 block';
          feedbackEl.textContent = rejectedMsg;
        } else {
          feedbackEl.classList.add('hidden');
        }
      }
      renderModalFiles();
    };

    fileInput?.addEventListener('change', () => {
      addFiles(fileInput.files);
    });

    clearFilesBtn?.addEventListener('click', () => {
      modalSelectedFiles = [];
      if (fileInput) fileInput.value = '';
      if (feedbackEl) feedbackEl.classList.add('hidden');
      renderModalFiles();
    });

    if (fileDropzone) {
      ['dragenter', 'dragover'].forEach((evt) => {
        fileDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          fileDropzone.classList.add('border-[#17b978]', 'bg-[#e4fef1]');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        fileDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          fileDropzone.classList.remove('border-[#17b978]', 'bg-[#e4fef1]');
        });
      });
      fileDropzone.addEventListener('drop', (e) => {
        const dt = (e as DragEvent).dataTransfer;
        if (dt?.files?.length) {
          addFiles(dt.files);
        }
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSubmittingModalBrief) return;
      if (!isVerifiedClientIdentity(currentUser)) {
        if (!currentUser) {
          showAuthModal();
        } else if (feedbackEl) {
          feedbackEl.className =
            'p-3 rounded-xl text-xs font-medium bg-[#fff7ed] text-[#9a3412] border border-[#fed7aa] block';
          feedbackEl.textContent = 'A verified email account is required before submitting a brief.';
        }
        return;
      }

      const activeUser = currentUser;
      if (!activeUser) return;

      const clientName = (
        clientNameInput?.value.trim() ||
        activeUser.displayName?.trim() ||
        activeUser.email?.trim().split('@')[0] ||
        'Client'
      ).slice(0, 120);
      const clientEmail = (activeUser.email || '').trim().toLowerCase().slice(0, 180);
      const desc = descInput?.value.trim() || '';
      const service = serviceSelect?.value.trim() || '';
      const itemsVal = modalOrderFields.validateItems();
      const complexityVal = modalOrderFields.validateComplexity();

      const titleOk = validateModalTitle();
      let hasError = !titleOk;
      if (!clientName) {
        if (clientNameError) {
          clientNameError.textContent = 'Please enter your name.';
          clientNameError.classList.remove('hidden');
        }
        hasError = true;
      } else if (clientNameError) {
        clientNameError.classList.add('hidden');
      }

      if (itemsVal === null || complexityVal === null) {
        hasError = true;
      }

      if (desc.length < 10) {
        if (descError) {
          descError.textContent =
            'Please provide at least 10 characters describing your project requirements.';
          descError.classList.remove('hidden');
        }
        hasError = true;
      } else if (descError) {
        descError.classList.add('hidden');
      }

      if (hasError || itemsVal === null || complexityVal === null || !titleOk) {
        if (!titleOk) titleInput?.focus();
        else if (!clientName) clientNameInput?.focus();
        else if (itemsVal === null) itemsInput?.focus();
        else if (complexityVal === null) (complexityButtons?.querySelector('button') as HTMLButtonElement | null)?.focus();
        else if (desc.length < 10) descInput?.focus();
        return;
      }

      isSubmittingModalBrief = true;
      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'Submitting Brief...';
      if (submitIcon) submitIcon.className = 'fa-solid fa-circle-notch fa-spin text-xs';
      if (feedbackEl) feedbackEl.classList.add('hidden');

      let briefId = '';
      try {
        // Business Rule: One-active-unpaid-brief restriction
        const unpaidBrief = await checkOutstandingPayment(activeUser.uid);
        if (unpaidBrief) {
          closeModal();
          showOutstandingPaymentModal(unpaidBrief);
          return;
        }

        const rawTitle = titleInput?.value.trim() || '';
        const title = (rawTitle || (service ? `${service} - ${clientName}` : `Print Production - ${clientName}`)).slice(0, 160);
        briefId = crypto.randomUUID();

        const modalBriefInsert = buildSupabaseBriefInsertPayload(briefId, {
          clientUid: activeUser.uid,
          clientName,
          clientEmail,
          title: title.slice(0, 160),
          description: desc.slice(0, 3000),
          serviceCategory: service.slice(0, 120),
          printMethod: '',
          specs: '',
          numberOfItems: itemsVal,
          artworkComplexity: complexityVal,
        });

        try {
          await createBrief(modalBriefInsert);
          void sendBriefReceivedEmail({
            briefId,
            title: title.slice(0, 160),
            description: desc.slice(0, 3000),
            clientName,
            clientEmail,
            serviceCategory: service.slice(0, 120),
            printMethod: '',
            specs: '',
            numberOfItems: itemsVal,
            artworkComplexity: complexityVal,
          });
        } catch (saveErr) {
          if (feedbackEl) {
            feedbackEl.className =
              'p-3 rounded-xl text-xs font-medium bg-[#fef2f2] text-[#991b1b] border border-[#ef4444]/60 block';
            feedbackEl.textContent = describeSupabaseActionError(saveErr, 'save your brief');
          }
          logPortalError(OperationType.CREATE, `briefs/${briefId}`, saveErr);
          return;
        }

        // Upload reference files to private Supabase Storage
        let modalStorageWarning = '';
        const uploadedRefFiles: Array<Record<string, unknown>> = [];
        if (modalSelectedFiles.length > 0 && progressWrap && progressBar && progressPct && progressLabel) {
          progressWrap.classList.remove('hidden');
          const total = modalSelectedFiles.length;
          for (let i = 0; i < total; i++) {
            const file = modalSelectedFiles[i];
            const pct = Math.round(((i + 1) / total) * 100);
            progressLabel.textContent = `Uploading file ${i + 1} of ${total}: ${file.name}`;
            progressBar.style.width = `${pct}%`;
            progressPct.textContent = `${pct}%`;

            try {
              const uploaded = await uploadFileToPortalStorage(
                file,
                activeUser.uid,
                briefId,
                'reference'
              );
              uploadedRefFiles.push({
                id: generateSafeId('file'),
                briefId,
                clientUid: activeUser.uid,
                uploadedByUid: activeUser.uid,
                uploadedByRole: 'client',
                category: 'reference',
                name: file.name.slice(0, 200),
                sizeBytes: Math.min(52428800, Math.max(0, uploaded.sizeBytes || 0)),
                contentType: (uploaded.contentType || 'application/octet-stream').slice(0, 120),
                storagePath: uploaded.storagePath.slice(0, 500),
                bucket: uploaded.bucket,
                createdAt: new Date().toISOString(),
              });
            } catch (fileErr) {
              console.warn('Modal file upload warning:', fileErr);
              modalStorageWarning =
                'Brief saved, but one or more reference files could not be uploaded. You can share file links in the brief chat.';
            }
          }
          if (uploadedRefFiles.length > 0) {
            try {
              await addClientReferenceFiles(briefId, uploadedRefFiles);
            } catch (metaErr) {
              console.warn('Modal reference metadata update skipped:', metaErr);
            }
          }
        }

        // Create initial conversation message
        try {
          await addMessage({
            brief_id: briefId,
            sender_id: activeUser.uid,
            sender_name: clientName,
            sender_role: 'client',
            kind: 'message',
            content: desc.slice(0, 2000),
            attachments: [],
          });
        } catch (_mErr) {
          // Ignore
        }

        // Record brief submission activity event
        try {
          await emitPortalNotification({
            briefId,
            briefTitle: title.slice(0, 160),
            clientUid: activeUser.uid,
            actorRole: 'client',
            recipientRole: 'admin',
            recipientUid: 'studio_admin',
            type: 'brief_submitted',
            status: 'Brief Submitted',
            title: 'New brief submitted',
            body: formatBriefSummaryWithSpecs(title.slice(0, 160), clientName, itemsVal, complexityVal),
          });
        } catch (notifErr) {
          console.warn('Modal notification dispatch issue:', notifErr);
        }

        selectedBriefId = briefId;
        window.history.replaceState({}, '', `${window.location.pathname}?brief=${briefId}`);
        closeModal();
        showToastNotification({
          id: `brief-submitted-${briefId}`,
          variant: modalStorageWarning ? 'warning' : 'success',
          title: `Brief submitted: ${title}`,
          message:
            modalStorageWarning ||
            'Your project brief has been saved and is now under studio review.',
          durationMs: 6500,
          action: {
            label: 'View Brief',
            onClick: () => navigateToBriefOrder(briefId),
          },
        });
      } catch (err) {
        console.error('Modal brief finalization issue:', err);
      } finally {
        isSubmittingModalBrief = false;
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'Submit Quick Brief';
        if (submitIcon) submitIcon.className = 'fa-solid fa-paper-plane text-xs';
        if (progressWrap) progressWrap.classList.add('hidden');
      }
    });
  }

  initNewBriefModal();

  // ==========================================================================
  // Client Review Section Handlers & Supabase Sync
  // ==========================================================================
  function subscribeToBriefReviews(brief: BriefRecord): void {
    if (reviewsUnsub) {
      reviewsUnsub();
      reviewsUnsub = null;
    }
    if (!isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser)) return;

    const rawRev = brief.rawBriefData?.review;
    if (rawRev && typeof rawRev === 'object' && !Array.isArray(rawRev)) {
      const revObj = rawRev as Record<string, unknown>;
      currentBriefReview = {
        id: typeof revObj.id === 'string' && revObj.id ? revObj.id : generateSafeId('rev'),
        rating: typeof revObj.rating === 'number' ? revObj.rating : 5,
        headline: typeof revObj.headline === 'string' ? revObj.headline : '',
        comment: typeof revObj.comment === 'string' ? revObj.comment : '',
        createdAt: (revObj.createdAt as PortalTimestamp) || null,
        updatedAt: (revObj.updatedAt as PortalTimestamp) || null,
      };
      renderSavedReview(currentBriefReview);
    } else {
      currentBriefReview = null;
      showReviewForm(true);
    }
  }

  function renderSavedReview(rev: {
    rating: number;
    headline?: string;
    comment: string;
    createdAt?: PortalTimestamp | null;
  }): void {
    if (!savedReviewCard || !reviewForm) return;
    reviewForm.classList.add('hidden');
    savedReviewCard.classList.remove('hidden');

    if (savedReviewStars) {
      savedReviewStars.innerHTML = '';
      for (let i = 1; i <= 5; i++) {
        const star = document.createElement('i');
        star.className = `fa-solid fa-star text-sm ${
          i <= rev.rating ? 'text-[#17b978]' : 'text-[#d4e6dc]'
        }`;
        savedReviewStars.appendChild(star);
      }
      const score = document.createElement('span');
      score.className = 'ml-2 text-xs font-semibold text-[#0b7a4b]';
      score.textContent = `${rev.rating} / 5`;
      savedReviewStars.appendChild(score);
    }

    if (savedReviewHeadline) {
      if (rev.headline && rev.headline.trim().length > 0) {
        savedReviewHeadline.textContent = rev.headline;
        savedReviewHeadline.classList.remove('hidden');
      } else {
        savedReviewHeadline.classList.add('hidden');
      }
    }

    if (savedReviewComment) {
      savedReviewComment.textContent = rev.comment;
    }

    if (savedReviewMeta) {
      savedReviewMeta.textContent = `Submitted ${formatRelativeOrDate(rev.createdAt)}`;
    }
  }

  function showReviewForm(isNew: boolean): void {
    if (!savedReviewCard || !reviewForm) return;
    savedReviewCard.classList.add('hidden');
    reviewForm.classList.remove('hidden');

    if (isNew) {
      updateStarButtons(5);
      if (reviewHeadlineInput) reviewHeadlineInput.value = '';
      if (reviewCommentInput) reviewCommentInput.value = '';
      if (cancelReviewEditBtn) cancelReviewEditBtn.classList.add('hidden');
      if (reviewSubmitText) reviewSubmitText.textContent = 'Submit Review';
    } else if (currentBriefReview) {
      updateStarButtons(currentBriefReview.rating);
      if (reviewHeadlineInput) reviewHeadlineInput.value = currentBriefReview.headline || '';
      if (reviewCommentInput) reviewCommentInput.value = currentBriefReview.comment || '';
      if (cancelReviewEditBtn) cancelReviewEditBtn.classList.remove('hidden');
      if (reviewSubmitText) reviewSubmitText.textContent = 'Update Review';
    }
    if (reviewErrorEl) reviewErrorEl.classList.add('hidden');
    if (reviewFeedbackEl) reviewFeedbackEl.classList.add('hidden');
  }

  function updateStarButtons(rating: number): void {
    selectedRating = Math.max(1, Math.min(5, rating));
    const starBtns = document.querySelectorAll<HTMLButtonElement>('[data-review-star]');
    starBtns.forEach((btn) => {
      const starVal = Number(btn.getAttribute('data-review-star'));
      const isFilled = starVal <= selectedRating;
      btn.setAttribute('aria-checked', String(starVal === selectedRating));
      btn.className = `w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
        isFilled
          ? 'border-[#17b978] bg-[#e4fef1] text-[#17b978]'
          : 'border-[#d4e6dc] bg-[#e4fef1] text-[#94b2a2]'
      }`;
    });
    const labels: Record<number, string> = {
      1: '1 / 5 — Needs improvement',
      2: '2 / 5 — Fair',
      3: '3 / 5 — Good',
      4: '4 / 5 — Very good',
      5: '5 / 5 — Excellent',
    };
    if (reviewRatingLabel) {
      reviewRatingLabel.textContent = labels[selectedRating] || `${selectedRating} / 5`;
    }
  }

  const starButtons = document.querySelectorAll<HTMLButtonElement>('[data-review-star]');
  starButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const starVal = Number(btn.getAttribute('data-review-star'));
      if (starVal >= 1 && starVal <= 5) {
        updateStarButtons(starVal);
      }
    });
  });

  if (editReviewBtn) {
    editReviewBtn.addEventListener('click', () => {
      showReviewForm(false);
    });
  }

  if (cancelReviewEditBtn) {
    cancelReviewEditBtn.addEventListener('click', () => {
      if (currentBriefReview) {
        renderSavedReview(currentBriefReview);
      }
    });
  }

  if (reviewForm) {
    reviewForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const brief = briefs.find((b) => b.id === selectedBriefId);
      if (!brief || !isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser)) return;

      const comment = (reviewCommentInput?.value || '').trim();
      if (comment.length < 10) {
        if (reviewErrorEl) {
          reviewErrorEl.textContent = 'Please enter a review of at least 10 characters.';
          reviewErrorEl.classList.remove('hidden');
        }
        reviewCommentInput?.focus();
        return;
      }
      if (comment.length > 1500) {
        if (reviewErrorEl) {
          reviewErrorEl.textContent = 'Review comment cannot exceed 1,500 characters.';
          reviewErrorEl.classList.remove('hidden');
        }
        return;
      }

      if (reviewErrorEl) reviewErrorEl.classList.add('hidden');
      if (reviewSubmitBtn) reviewSubmitBtn.disabled = true;

      const headline = (reviewHeadlineInput?.value || '').trim().slice(0, 120);
      const isEditing = Boolean(currentBriefReview?.id);
      const reviewId = currentBriefReview?.id || generateSafeId('rev');
      const nowIso = new Date().toISOString();
      const nextReview = {
        id: reviewId,
        briefId: brief.id,
        clientUid: currentUser.uid,
        clientName: (currentUser.displayName || 'Client').slice(0, 120),
        rating: selectedRating,
        headline,
        comment: comment.slice(0, 1500),
        createdAt: currentBriefReview?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      try {
        await submitClientReview({
          briefId: brief.id,
          rating: selectedRating,
          headline,
          comment: comment.slice(0, 1500),
        });

        currentBriefReview = nextReview;
        brief.rawBriefData = { ...brief.rawBriefData, review: nextReview };
        renderSavedReview(nextReview);

        try {
          await emitPortalNotification({
            briefId: brief.id,
            briefTitle: brief.title,
            clientUid: currentUser.uid,
            actorRole: 'client',
            recipientRole: 'admin',
            recipientUid: 'studio_admin',
            type: 'client_review',
            status: 'Order Completed',
            title: 'Client review received',
            body: `“${brief.title}” received a ${selectedRating}-star review.`,
          });
        } catch (notifErr) {
          console.warn('Review saved, but activity event could not be dispatched:', notifErr);
        }

        showPortalToastNotification({
          title: isEditing ? 'Review updated' : 'Review submitted',
          body: `Thank you for rating “${brief.title}” ${selectedRating}/5.`,
          type: 'client_review',
          status: 'Order Completed',
          briefId: brief.id,
          dedupeKey: `review:${brief.id}`,
          triggerBrowserNotification: false,
        });

        if (reviewFeedbackEl) {
          reviewFeedbackEl.className = 'text-xs font-medium text-[#0b7a4b] block';
          reviewFeedbackEl.textContent = isEditing
            ? 'Review updated successfully!'
            : 'Thank you for your review!';
        }
      } catch (err) {
        if (reviewErrorEl) {
          reviewErrorEl.className = 'text-xs font-medium text-[#b91c1c] block';
          reviewErrorEl.textContent = describeSupabaseActionError(err, 'submit review');
        }
        logSnapshotErrorSafely(err, OperationType.WRITE, `briefs/${brief.id}/reviews/${reviewId}`);
      } finally {
        if (reviewSubmitBtn) reviewSubmitBtn.disabled = false;
      }
    });
  }

  const syncMessageInputHeight = (): void => {
    if (!messageInput) return;
    messageInput.style.height = 'auto';
    const nextHeight = Math.min(128, Math.max(44, messageInput.scrollHeight));
    messageInput.style.height = `${nextHeight}px`;
  };

  if (messageInput) {
    messageInput.addEventListener('input', syncMessageInputHeight);
    messageInput.addEventListener('keydown', (evt) => {
      if ((evt.ctrlKey || evt.metaKey) && evt.key === 'Enter' && messageForm) {
        evt.preventDefault();
        messageForm.requestSubmit();
      }
    });
  }

  const resetMessageAttachmentUi = (): void => {
    if (messageAttachInput) messageAttachInput.value = '';
    if (messageAttachLabel) messageAttachLabel.textContent = 'Attach';
    if (messageAttachChip) {
      messageAttachChip.classList.add('hidden');
      messageAttachChip.classList.remove('flex');
    }
    if (messageAttachChipName) messageAttachChipName.textContent = '';
  };

  if (messageAttachClearBtn) {
    messageAttachClearBtn.addEventListener('click', () => {
      resetMessageAttachmentUi();
    });
  }

  // Persistent Conversation Message Submission
  if (messageAttachInput && messageAttachLabel) {
    messageAttachInput.addEventListener('change', () => {
      const f = messageAttachInput.files?.[0];
      if (f) {
        const check = validateClientUploadFile(f);
        if (!check.valid) {
          if (messageErrorEl) {
            messageErrorEl.textContent = check.error;
            messageErrorEl.classList.remove('hidden');
          }
          resetMessageAttachmentUi();
          return;
        }
        if (messageErrorEl) messageErrorEl.classList.add('hidden');
        if (messageAttachChip && messageAttachChipName) {
          messageAttachChipName.textContent = f.name;
          messageAttachChip.classList.remove('hidden');
          messageAttachChip.classList.add('flex');
        }
      } else {
        resetMessageAttachmentUi();
      }
      messageAttachLabel.textContent = f ? f.name.slice(0, 24) : 'Attach';
    });
  }

  if (messageForm && messageInput) {
    messageForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSendingMessage) return;
      const brief = briefs.find((b) => b.id === selectedBriefId);
      if (!brief || !currentUser || !isClientRecordOwner(brief, currentUser)) return;

      const text = messageInput.value.trim();
      const attachedFile = messageAttachInput?.files?.[0] || null;

      if (!text && !attachedFile) {
        if (messageErrorEl) {
          messageErrorEl.textContent = 'Please enter a message or attach a file before sending.';
          messageErrorEl.className = 'text-xs font-medium text-[#dc2626]';
          messageErrorEl.classList.remove('hidden');
        }
        messageInput.focus();
        return;
      }

      if (attachedFile) {
        const check = validateClientUploadFile(attachedFile);
        if (!check.valid) {
          if (messageErrorEl) {
            messageErrorEl.textContent = check.error;
            messageErrorEl.className = 'text-xs font-medium text-[#dc2626]';
            messageErrorEl.classList.remove('hidden');
          }
          return;
        }
      }

      isSendingMessage = true;
      if (messageErrorEl) messageErrorEl.classList.add('hidden');
      if (messageSendBtn) messageSendBtn.disabled = true;

      try {
        let attachmentName = '';
        let attachmentWarning = '';
        const messageAttachments: PortalChatAttachment[] = [];

        // Step 1: Isolate attachment upload so a storage error does not block sending a text message
        if (attachedFile) {
          try {
            const uploaded = await uploadFileToPortalStorage(
              attachedFile,
              currentUser.uid,
              brief.id,
              'reference'
            );
            attachmentName = attachedFile.name.slice(0, 200);
            const attachmentContentType = (uploaded.contentType || 'application/octet-stream').slice(0, 120);
            const attachmentSizeBytes = Math.min(52428800, Math.max(0, uploaded.sizeBytes || 0));
            const safeStoragePath = uploaded.storagePath.slice(0, 500);

            messageAttachments.push({
              name: attachmentName,
              url: '',
              storagePath: safeStoragePath,
              bucket: uploaded.bucket,
              contentType: attachmentContentType,
              sizeBytes: attachmentSizeBytes,
            });

            try {
              const existingRefs = Array.isArray(brief.rawBriefData?.referenceFiles)
                ? brief.rawBriefData.referenceFiles
                : [];
              const nextRefEntry = {
                id: generateSafeId('file'),
                briefId: brief.id,
                clientUid: currentUser.uid,
                uploadedByUid: currentUser.uid,
                uploadedByRole: 'client',
                category: 'reference',
                name: attachmentName,
                sizeBytes: attachmentSizeBytes,
                contentType: attachmentContentType,
                storagePath: safeStoragePath,
                bucket: uploaded.bucket,
                createdAt: new Date().toISOString(),
              };
              await addClientReferenceFiles(brief.id, [nextRefEntry]);
              const nextBriefData = {
                ...brief.rawBriefData,
                referenceFiles: [...existingRefs, nextRefEntry],
              };
              brief.rawBriefData = nextBriefData;
              const nextRefRecord: BriefFileRecord = {
                id: nextRefEntry.id,
                briefId: brief.id,
                clientUid: currentUser.uid,
                uploadedByUid: currentUser.uid,
                uploadedByRole: 'client',
                category: 'reference',
                name: nextRefEntry.name,
                sizeBytes: nextRefEntry.sizeBytes,
                contentType: nextRefEntry.contentType,
                downloadUrl: '',
                storagePath: nextRefEntry.storagePath,
                bucket: nextRefEntry.bucket,
                createdAt: nextRefEntry.createdAt,
              };
              brief.referenceFiles = [nextRefRecord, ...brief.referenceFiles];
              currentReferenceFilesList = [nextRefRecord, ...currentReferenceFilesList];
              renderReferenceFilesCollection(
                referenceFilesListEl,
                currentReferenceFilesList,
                'No reference files uploaded yet.'
              );
            } catch (metaErr) {
              console.warn('Chat attachment metadata sync skipped:', metaErr);
            }
          } catch (attachErr) {
            logSnapshotErrorSafely(attachErr, OperationType.CREATE, `briefs/${brief.id}/files`);
            if (!text) {
              if (messageErrorEl) {
                messageErrorEl.textContent = describeSupabaseActionError(
                  attachErr,
                  'upload attachment'
                );
                messageErrorEl.className = 'text-xs font-medium text-[#dc2626]';
                messageErrorEl.classList.remove('hidden');
              }
              return;
            }
            attachmentName = '';
            attachmentWarning = `Text message sent, but attachment failed to upload: ${describeSupabaseActionError(
              attachErr,
              'upload attachment'
            )}`;
          }
        }

        const senderName = (currentUser.displayName || 'Client').slice(0, 120);
        const bodyText = (text || `Attached file: ${attachmentName || 'file'}`).slice(0, 2000);

        // Step 2: Primary insert into public.messages
        const createdMessage = await addMessage({
          brief_id: brief.id,
          sender_id: currentUser.uid,
          sender_name: senderName,
          sender_role: 'client',
          kind: 'message',
          content: bodyText,
          attachments: messageAttachments as unknown as Json,
        });

        try {
          const latestMsgs = await listMessages(brief.id);
          reconcileMessagesList(
            latestMsgs.length ? latestMsgs : [createdMessage],
            brief,
            currentUser
          );
        } catch (_syncErr) {
          reconcileMessagesList([createdMessage], brief, currentUser);
        }

        // Clear composer immediately after message write succeeds
        messageInput.value = '';
        syncMessageInputHeight();
        resetMessageAttachmentUi();

        if (messageErrorEl) {
          if (attachmentWarning) {
            messageErrorEl.textContent = attachmentWarning;
            messageErrorEl.className = 'text-xs font-medium text-[#92400e]';
            messageErrorEl.classList.remove('hidden');
          } else {
            messageErrorEl.textContent = '';
            messageErrorEl.classList.add('hidden');
          }
        }

        // Step 3: Non-blocking summary & notification updates so side-effect failures never report message failure
        // The messages table is the canonical source for client conversation activity.
        // Do not patch protected brief_data from the browser.

        try {
          await emitPortalNotification({
            briefId: brief.id,
            briefTitle: brief.title,
            clientUid: currentUser.uid,
            actorRole: 'client',
            recipientRole: 'admin',
            recipientUid: 'studio_admin',
            type: messageAttachments.length > 0 ? 'file_upload' : 'message',
            status: brief.status,
            title: brief.orderNumber,
            body: bodyText.slice(0, 140),
          });
        } catch (notifErr) {
          console.warn('Message sent, but notification could not be dispatched:', notifErr);
        }
        void markBriefMessageNotificationsRead(brief.id);
      } catch (err) {
        if (messageErrorEl) {
          messageErrorEl.textContent = describeSupabaseActionError(err, 'send message');
          messageErrorEl.className = 'text-xs font-medium text-[#dc2626]';
          messageErrorEl.classList.remove('hidden');
        }
        logSnapshotErrorSafely(err, OperationType.CREATE, `briefs/${brief.id}/messages`);
      } finally {
        isSendingMessage = false;
        if (messageSendBtn) messageSendBtn.disabled = false;
      }
    });
  }

  onPortalAuthChange((user) => {
    if (!user) {
      activeBriefsUserId = null;
      cleanupSubscriptions();
      resetBriefsPanelStates();
      if (pageHeaderEl) pageHeaderEl.classList.add('hidden');
      renderPortalAuthNotice();
      if (authPromptSection) authPromptSection.classList.remove('hidden');
      if (workspaceSection) workspaceSection.classList.add('hidden');
      return;
    }

    if (!isVerifiedClientIdentity(user)) {
      activeBriefsUserId = null;
      cleanupSubscriptions();
      resetBriefsPanelStates();
      if (pageHeaderEl) pageHeaderEl.classList.add('hidden');
      renderPortalAuthNotice();
      if (authPromptSection) authPromptSection.classList.remove('hidden');
      if (workspaceSection) workspaceSection.classList.add('hidden');
      return;
    }

    pendingOAuthCallbackError = null;
    if (pageHeaderEl) pageHeaderEl.classList.add('hidden');
    renderPortalAuthNotice();
    if (authPromptSection) authPromptSection.classList.add('hidden');
    if (workspaceSection) workspaceSection.classList.remove('hidden');

    if (activeBriefsUserId !== user.uid || briefsUnsub === null) {
      subscribeToBriefsList(true);
    }
  });
}

// ============================================================================
// 8. BOOTSTRAP PORTAL ON DOM READY
// ============================================================================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    renderHeaderAuthControls();
    initBriefSubmissionForm();
    initClientPortalDashboard();
  });
} else {
  renderHeaderAuthControls();
  initBriefSubmissionForm();
  initClientPortalDashboard();
}
