import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Json, Tables } from './supabase.types';
import {
  SUPABASE_BUCKETS,
  createPrivateDownloadUrl,
  resolveStorageLocation,
  uploadPrivateFile,
} from './supabaseStorage';
import {
  addDeliverable,
  addMessage,
  addNotification,
  checkIsAdmin,
  listMessages,
  markAllNotificationsReadForUser,
  markMessageAdminRead,
  markNotificationRead,
  subscribeAllBriefsAdmin,
  subscribeDeliverables,
  subscribeMessages,
  subscribeNotifications,
  updateBrief,
  type SupabaseBrief,
} from './supabaseWorkflow';
import {
  applyTurnaroundBadgeElement,
  isActiveTurnaroundOrderStatus,
  refreshLiveTurnaroundTimers,
  resolveBriefDeliveryTime,
  resolveBriefNumberOfRevisions,
  resolveBriefOrderNumber,
  type ArtworkComplexityLevel,
} from './briefFormShared';
import {
  describeSupabaseActionError,
  extractMessageText,
  isImageAttachment,
  isOrderPaymentVerified,
  isValidExternalHttpsUrl,
  normalizeWorkflowStatus,
  resolvePaymentBadgeState,
  resolveQuotedPrice,
  validateClientUploadFile,
} from './clientWorkflow';
import {
  formatCompactMessageNotification,
  isIncomingChatMessage,
  isIncomingMessageNotification,
  toTimestampMillis,
  type BriefWorkflowStatus,
  type NotificationRecord,
  type NotificationType,
  type PortalTimestamp,
} from './notificationService';
import { incomingMessageSound } from './notificationSound';
import { initAdminBlogCms } from './adminBlogController';

// ============================================================================
// 1. SUPABASE ADMIN INITIALIZATION & HELPERS
// ============================================================================
incomingMessageSound.bindAutoplayUnlock();
const blogCmsController = initAdminBlogCms();

type Unsubscribe = () => void;

export interface AdminUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string | null;
  raw: SupabaseUser;
}

function mapSupabaseUser(user: SupabaseUser | null | undefined): AdminUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    'Press Ready Art';
  return {
    id: user.id,
    uid: user.id,
    email: user.email || null,
    displayName,
    raw: user,
  };
}

function generateSafeId(prefix: string): string {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 10);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function formatRelativeOrDate(ts: PortalTimestamp): string {
  const ms = toTimestampMillis(ts);
  if (!ms) return 'Just now';
  const date = new Date(ms);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function resolveAdminSignedUrl(
  storagePathOrUrl: string,
  defaultBucket: string = SUPABASE_BUCKETS.deliverables
): Promise<string> {
  const trimmed = (storagePathOrUrl || '').trim();
  if (!trimmed || trimmed === '#') return '';
  if (isValidExternalHttpsUrl(trimmed)) return trimmed;
  const loc = resolveStorageLocation(trimmed, defaultBucket);
  if (!loc.path) return '';
  return createPrivateDownloadUrl(loc.bucket, loc.path, 300);
}

async function triggerAdminBlobDownload(
  storagePathOrUrl: string,
  defaultBucket: string,
  filename: string
): Promise<void> {
  const url = await resolveAdminSignedUrl(storagePathOrUrl, defaultBucket);
  if (!url) return;
  try {
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename || 'file';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      return;
    }
  } catch {
    // Fallback to direct signed link if blob fetch is blocked
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.download = filename || 'file';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

// ============================================================================
// 2. DATA INTERFACES
// ============================================================================
export interface AdminBrief {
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
  deliveryTime?: string;
  numberOfRevisions?: string;
  quotedPriceAmount?: number | null;
  quotedPriceFormatted?: string;
  currency?: string;
  paymentLink?: string;
  status: BriefWorkflowStatus;
  lastUpdateSummary: string;
  paid?: boolean;
  paymentVerified?: boolean;
  paymentStatus?: string;
  paymentVerifiedAt?: PortalTimestamp;
  paymentVerifiedBy?: string;
  proofApproved?: boolean;
  proofApprovedAt?: PortalTimestamp;
  proofImageUrl?: string;
  revisionFeedback?: string;
  createdAt: PortalTimestamp;
  startedAt?: PortalTimestamp;
  updatedAt: PortalTimestamp;
  clientDeletedAt?: PortalTimestamp;
  rawBriefData: Record<string, unknown>;
}

export interface BriefFileRecord {
  id: string;
  briefId: string;
  clientUid: string;
  uploadedByUid: string;
  uploadedByRole: 'client' | 'admin';
  category: 'reference' | 'deliverable' | 'proof_preview';
  name: string;
  sizeBytes: number;
  contentType: string;
  downloadUrl: string;
  storagePath: string;
  bucket?: string;
  createdAt: PortalTimestamp;
}

export interface BriefMessageRecord {
  id: string;
  briefId: string;
  clientUid: string;
  senderUid: string;
  senderName: string;
  senderRole: 'client' | 'admin';
  kind: 'message' | 'revision_request' | 'delivery_note' | 'status_update';
  text: string;
  attachmentName: string;
  attachmentUrl: string;
  attachmentStoragePath?: string;
  attachmentBucket?: string;
  createdAt: PortalTimestamp;
}

export interface BriefReviewRecord {
  id: string;
  rating: number;
  headline?: string;
  comment: string;
  createdAt: PortalTimestamp;
}

// ============================================================================
// 3. APPLICATION STATE
// ============================================================================
let currentUser: AdminUser | null = null;
let currentAdminUsername = '';
let isAuthorizedAdmin = false;
let allBriefs: AdminBrief[] = [];
let selectedBriefId: string | null = null;
let subscribedAdminBriefId: string | null = null;
let isAdminStatusFormDirty = false;
const serverConfirmedAdminUpdatedAtMs = new Map<string, number>();
let currentFilter: string = 'all';
let currentSort: 'newest' | 'oldest' | 'updated' = 'newest';
let searchQuery: string = '';

let briefsUnsub: Unsubscribe | null = null;
let deliverablesUnsub: Unsubscribe | null = null;
let messagesUnsub: Unsubscribe | null = null;
let adminNotificationsUnsub: Unsubscribe | null = null;
let latestAdminMessageNotifications: NotificationRecord[] = [];
const markingAdminReadSet = new Set<string>();

// ============================================================================
// 4. DOM ELEMENTS
// ============================================================================
const adminNotifSlot = document.getElementById('adminNotifSlot');
const adminAuthControls = document.getElementById('adminAuthControls');
const viewUnauthenticated = document.getElementById('viewUnauthenticated');
const viewUnauthorized = document.getElementById('viewUnauthorized');
const viewDashboard = document.getElementById('viewDashboard');
const adminLoginForm = document.getElementById('adminLoginForm') as HTMLFormElement | null;
const adminUsernameInput = document.getElementById('adminUsernameInput') as HTMLInputElement | null;
const adminPasswordInput = document.getElementById('adminPasswordInput') as HTMLInputElement | null;
const adminLoginBtn = document.getElementById('adminLoginBtn') as HTMLButtonElement | null;
const adminLoginBtnLabel = document.getElementById('adminLoginBtnLabel');
const adminLoginError = document.getElementById('adminLoginError');

// KPI elements
const kpiTotal = document.getElementById('kpiTotal');
const kpiNew = document.getElementById('kpiNew');
const kpiPaymentPending = document.getElementById('kpiPaymentPending');
const kpiInProgress = document.getElementById('kpiInProgress');
const kpiDelivered = document.getElementById('kpiDelivered');
const kpiCompleted = document.getElementById('kpiCompleted');

// Filter counts
const filterCountAll = document.getElementById('filterCountAll');
const filterCountNew = document.getElementById('filterCountNew');
const filterCountPaymentPending = document.getElementById('filterCountPaymentPending');
const filterCountInProgress = document.getElementById('filterCountInProgress');
const filterCountReadyForReview = document.getElementById('filterCountReadyForReview');
const filterCountDelivered = document.getElementById('filterCountDelivered');
const filterCountRevision = document.getElementById('filterCountRevision');
const filterCountCompleted = document.getElementById('filterCountCompleted');

// Search & Sort
const adminSearchInput = document.getElementById('adminSearchInput') as HTMLInputElement | null;
const adminSortSelect = document.getElementById('adminSortSelect') as HTMLSelectElement | null;
const briefsListContainer = document.getElementById('briefsListContainer');
const listVisibleCount = document.getElementById('listVisibleCount');

// Workbench Elements
const workbenchEmptyState = document.getElementById('workbenchEmptyState');
const workbenchContent = document.getElementById('workbenchContent');
const wbOrderNumber = document.getElementById('wbOrderNumber');
const wbStatusBadge = document.getElementById('wbStatusBadge');
const wbPaidBadge = document.getElementById('wbPaidBadge');
const wbProofBadge = document.getElementById('wbProofBadge');
const wbTurnaroundBadge = document.getElementById('wbTurnaroundBadge');
const wbCreatedDate = document.getElementById('wbCreatedDate');
const wbBriefTitle = document.getElementById('wbBriefTitle');
const wbClientName = document.getElementById('wbClientName');
const wbClientEmailLink = document.getElementById('wbClientEmailLink') as HTMLAnchorElement | null;
const wbClientUid = document.getElementById('wbClientUid');
const wbServiceCategory = document.getElementById('wbServiceCategory');
const wbPrintMethod = document.getElementById('wbPrintMethod');
const wbItemsCount = document.getElementById('wbItemsCount');
const wbComplexity = document.getElementById('wbComplexity');
const wbSpecs = document.getElementById('wbSpecs');
const wbDescription = document.getElementById('wbDescription');
const wbRevisionFeedbackWrap = document.getElementById('wbRevisionFeedbackWrap');
const wbRevisionFeedbackText = document.getElementById('wbRevisionFeedbackText');

// Workflow & Status Elements
const adminPaymentRecordBox = document.getElementById('adminPaymentRecordBox');
const wbPaymentStateLabel = document.getElementById('wbPaymentStateLabel');
const wbPaymentHistoryText = document.getElementById('wbPaymentHistoryText');
const wbPaymentAmount = document.getElementById('wbPaymentAmount');
const manualPaymentVerifyBanner = document.getElementById('manualPaymentVerifyBanner');
const verifyPaymentQuickBtn = document.getElementById('verifyPaymentQuickBtn');
const adminStatusForm = document.getElementById('adminStatusForm') as HTMLFormElement | null;
const statusSelect = document.getElementById('statusSelect') as HTMLSelectElement | null;
const adminOrderNumberInput = document.getElementById('adminOrderNumberInput') as HTMLInputElement | null;
const adminDeliveryTimeInput = document.getElementById('adminDeliveryTimeInput') as HTMLInputElement | null;
const adminRevisionsInput = document.getElementById('adminRevisionsInput') as HTMLInputElement | null;
const payoneerInputWrapper = document.getElementById('payoneerInputWrapper');
const adminPaymentLinkInput = document.getElementById('adminPaymentLinkInput') as HTMLInputElement | null;
const adminProofUrlInput = document.getElementById('adminProofUrlInput') as HTMLInputElement | null;
const adminPaidCheckbox = document.getElementById('adminPaidCheckbox') as HTMLInputElement | null;
const adminSummaryInput = document.getElementById('adminSummaryInput') as HTMLInputElement | null;
const adminStatusFeedback = document.getElementById('adminStatusFeedback');
const saveStatusBtn = document.getElementById('saveStatusBtn') as HTMLButtonElement | null;

// Files & Deliverables Elements
const refFilesCount = document.getElementById('refFilesCount');
const clientReferenceFilesList = document.getElementById('clientReferenceFilesList');
const delivFilesCount = document.getElementById('delivFilesCount');
const studioDeliverablesList = document.getElementById('studioDeliverablesList');
const wbProofCurrentLink = document.getElementById('wbProofCurrentLink') as HTMLAnchorElement | null;
const adminProofImageInput = document.getElementById('adminProofImageInput') as HTMLInputElement | null;
const markReadyForReviewCheckbox = document.getElementById('markReadyForReviewCheckbox') as HTMLInputElement | null;
const adminProofUploadBtn = document.getElementById('adminProofUploadBtn') as HTMLButtonElement | null;
const proofUploadFeedback = document.getElementById('proofUploadFeedback');
const adminDeliverableInput = document.getElementById('adminDeliverableInput') as HTMLInputElement | null;
const markDeliveredCheckbox = document.getElementById('markDeliveredCheckbox') as HTMLInputElement | null;
const adminUploadDeliverableBtn = document.getElementById('adminUploadDeliverableBtn') as HTMLButtonElement | null;
const deliverableUploadFeedback = document.getElementById('deliverableUploadFeedback');

// Chat Elements
const adminMessageHistory = document.getElementById('adminMessageHistory');
const adminMessageForm = document.getElementById('adminMessageForm') as HTMLFormElement | null;
const adminMessageInput = document.getElementById('adminMessageInput') as HTMLInputElement | null;
const adminMessageAttachment = document.getElementById('adminMessageAttachment') as HTMLInputElement | null;
const adminMessageAttachmentLabel = document.getElementById('adminMessageAttachmentLabel');
const adminMessageError = document.getElementById('adminMessageError');
const adminSendMsgBtn = document.getElementById('adminSendMsgBtn') as HTMLButtonElement | null;

// Review Elements
const clientReviewSection = document.getElementById('clientReviewSection');
const reviewStarsWrap = document.getElementById('reviewStarsWrap');
const reviewHeadlineText = document.getElementById('reviewHeadlineText');
const reviewCommentText = document.getElementById('reviewCommentText');
const reviewDateText = document.getElementById('reviewDateText');

// File Preview Modal Elements
const adminFilePreviewModal = document.getElementById('adminFilePreviewModal');
const adminPreviewModalTitle = document.getElementById('adminPreviewModalTitle');
const adminPreviewModalMeta = document.getElementById('adminPreviewModalMeta');
const adminPreviewModalBody = document.getElementById('adminPreviewModalBody');
const adminPreviewDownloadBtn = document.getElementById('adminPreviewDownloadBtn') as HTMLButtonElement | null;
const adminPreviewCloseBtn = document.getElementById('adminPreviewCloseBtn') as HTMLButtonElement | null;

// ============================================================================
// 5. AUTHENTICATION & ACCESS CONTROL
// ============================================================================
interface AdminProofOfWorkChallenge {
  challengeId: string;
  expiresAt: string;
  difficulty: number;
  signature: string;
}

interface AdminLoginChallengeResponse {
  mode: 'pow' | 'turnstile';
  challenge?: AdminProofOfWorkChallenge;
}

interface AdminLoginResponse {
  session?: {
    access_token: string;
    refresh_token: string;
  };
  admin?: {
    id: string;
    username: string;
    role: string;
  };
  error?: string;
}

async function checkAdminStatus(user: AdminUser | null): Promise<boolean> {
  if (!user || !supabase) {
    currentAdminUsername = '';
    return false;
  }
  try {
    const allowed = await checkIsAdmin();
    if (!allowed) {
      currentAdminUsername = '';
      return false;
    }

    const profileRpc = supabase as unknown as {
      rpc: (name: 'admin_get_my_profile') => Promise<{
        data:
          | { id: string; username: string; role: string }
          | Array<{ id: string; username: string; role: string }>
          | null;
        error: unknown;
      }>;
    };
    const { data, error } = await profileRpc.rpc('admin_get_my_profile');
    const profile = Array.isArray(data) ? data[0] : data;
    if (
      error ||
      !profile ||
      profile.id !== user.id ||
      typeof profile.username !== 'string' ||
      !profile.username.trim()
    ) {
      currentAdminUsername = '';
      return false;
    }

    currentAdminUsername = profile.username;
    return true;
  } catch {
    currentAdminUsername = '';
    return false;
  }
}

function renderAuthHeader(user: AdminUser | null, _isAdmin: boolean): void {
  if (!adminAuthControls) return;
  adminAuthControls.innerHTML = '';

  if (!user) {
    const label = document.createElement('span');
    label.className = 'text-xs font-medium text-[#719280]';
    label.textContent = 'Admin sign-in required';
    adminAuthControls.appendChild(label);
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'flex items-center gap-2.5';

  const avatar = document.createElement('span');
  avatar.className =
    'w-7 h-7 rounded-full bg-[#e6f7ee] border border-[#a7dfc0] text-[#095d39] text-xs font-bold flex items-center justify-center shrink-0';
  avatar.textContent = (currentAdminUsername.charAt(0) || 'A').toUpperCase();

  const usernameText = document.createElement('span');
  usernameText.className = 'text-xs font-semibold text-[#0f3325] hidden sm:inline max-w-[160px] truncate';
  usernameText.textContent = currentAdminUsername || 'Admin';

  const signOutBtn = document.createElement('button');
  signOutBtn.type = 'button';
  signOutBtn.className =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#d4e6dc] hover:bg-[#fee2e2] hover:text-[#991b1b] hover:border-[#fca5a5] text-xs text-[#567365] transition-colors cursor-pointer';
  signOutBtn.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket text-xs"></i><span class="hidden sm:inline">Sign Out</span>';
  signOutBtn.addEventListener('click', () => void handleSignOut());

  wrapper.append(avatar, usernameText, signOutBtn);
  adminAuthControls.appendChild(wrapper);
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}

async function solveAdminProofOfWork(challenge: AdminProofOfWorkChallenge): Promise<string> {
  const expiresAt = Date.parse(challenge.expiresAt);
  if (
    !challenge.challengeId ||
    !challenge.signature ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now() ||
    !Number.isInteger(challenge.difficulty) ||
    challenge.difficulty < 4 ||
    challenge.difficulty > 6
  ) {
    throw new Error('The admin security challenge is invalid or expired. Please try again.');
  }

  // Run a small batch of independent Web Crypto operations concurrently.
  // The previous one-hash-at-a-time loop could spend too much of the
  // 120-second challenge window waiting on thousands of serial promises,
  // especially on slower mobile devices.
  const encoder = new TextEncoder();
  const requiredPrefix = '0'.repeat(challenge.difficulty);
  const batchSize = 128;
  let firstNonce = 0;

  while (Date.now() < expiresAt) {
    const batch = await Promise.all(
      Array.from({ length: batchSize }, async (_, offset) => {
        const candidate = (firstNonce + offset).toString(36);
        const digest = await crypto.subtle.digest(
          'SHA-256',
          encoder.encode(`${challenge.challengeId}:${candidate}`)
        );
        return {
          candidate,
          valid: toHex(digest).startsWith(requiredPrefix),
        };
      })
    );

    // Promise.all preserves input order, so the lowest valid nonce wins.
    const solution = batch.find((result) => result.valid);
    if (solution) return solution.candidate;

    firstNonce += batchSize;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }

  throw new Error('Admin security verification timed out. Please refresh and try again.');
}

async function getAdminFunctionErrorMessage(error: unknown): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = (await context.clone().json()) as { error?: unknown };
        if (typeof payload.error === 'string' && payload.error.trim()) {
          return payload.error;
        }
      } catch {
        // Fall back to the SDK error message below.
      }
    }
  }

  if (error instanceof Error && error.message) return error.message;
  return 'Admin sign-in failed. Please check your username and password.';
}

async function handleAdminUsernamePasswordSignIn(): Promise<void> {
  if (!supabase || !adminUsernameInput || !adminPasswordInput || !adminLoginBtn) {
    return;
  }

  const username = adminUsernameInput.value.trim();
  const password = adminPasswordInput.value;
  if (!username || !password) {
    if (adminLoginError) {
      adminLoginError.textContent = 'Enter both your admin username and password.';
      adminLoginError.classList.remove('hidden');
    }
    return;
  }

  adminLoginBtn.disabled = true;
  if (adminLoginBtnLabel) adminLoginBtnLabel.textContent = 'Preparing secure sign-in…';
  if (adminLoginError) {
    adminLoginError.textContent = '';
    adminLoginError.classList.add('hidden');
  }

  try {
    const { data: challengeResponse, error: challengeError } =
      await supabase.functions.invoke<AdminLoginChallengeResponse>('admin-login', {
        body: { action: 'challenge' },
      });

    if (challengeError) {
      throw new Error(await getAdminFunctionErrorMessage(challengeError));
    }

    if (challengeResponse?.mode !== 'pow' || !challengeResponse.challenge) {
      throw new Error(
        'The admin security check is unavailable. Please contact the site administrator.'
      );
    }

    if (adminLoginBtnLabel) adminLoginBtnLabel.textContent = 'Verifying credentials…';
    const powNonce = await solveAdminProofOfWork(challengeResponse.challenge);

    const { data: loginResponse, error: loginError } =
      await supabase.functions.invoke<AdminLoginResponse>('admin-login', {
        body: {
          username,
          password,
          powChallenge: challengeResponse.challenge,
          powNonce,
        },
      });

    if (loginError) {
      throw new Error(await getAdminFunctionErrorMessage(loginError));
    }

    if (
      !loginResponse?.session?.access_token ||
      !loginResponse.session.refresh_token ||
      !loginResponse.admin?.id ||
      !loginResponse.admin.username
    ) {
      throw new Error('The authentication service returned an incomplete admin session.');
    }

    if (adminLoginBtnLabel) adminLoginBtnLabel.textContent = 'Opening Admin Panel…';
    const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
      access_token: loginResponse.session.access_token,
      refresh_token: loginResponse.session.refresh_token,
    });

    if (sessionError) {
      throw sessionError;
    }

    if (!sessionData.user || sessionData.user.id !== loginResponse.admin.id) {
      await supabase.auth.signOut({ scope: 'local' });
      throw new Error('Admin account verification failed. Please sign in again.');
    }

    adminUsernameInput.value = loginResponse.admin.username;
    adminPasswordInput.value = '';
  } catch (error) {
    const message = await getAdminFunctionErrorMessage(error);
    if (adminLoginError) {
      adminLoginError.textContent = message;
      adminLoginError.classList.remove('hidden');
    }
    adminPasswordInput.value = '';
  } finally {
    adminLoginBtn.disabled = false;
    if (adminLoginBtnLabel) adminLoginBtnLabel.textContent = 'Sign In to Admin Panel';
  }
}

function cleanupAdminNotifications(): void {
  if (adminNotificationsUnsub) {
    adminNotificationsUnsub();
    adminNotificationsUnsub = null;
  }
  latestAdminMessageNotifications = [];
  if (adminNotifSlot) {
    adminNotifSlot.classList.add('hidden');
    adminNotifSlot.replaceChildren();
  }
}

async function markAdminBriefMessageNotificationsRead(briefId: string): Promise<void> {
  if (!briefId || !latestAdminMessageNotifications.length) return;
  const unreadIds = latestAdminMessageNotifications
    .filter((item) => item.briefId === briefId && item.read !== true)
    .map((item) => item.id);
  if (!unreadIds.length) return;
  try {
    await markAllNotificationsReadForUser(unreadIds);
  } catch (err) {
    console.warn('Could not mark admin message notifications read:', err);
  }
}

function mapSupabaseNotificationAdmin(
  row: Tables<'notifications'>,
  adminUid: string
): NotificationRecord {
  const matchedBrief = allBriefs.find((b) => b.id === row.brief_id);
  return {
    id: row.id,
    briefId: row.brief_id || '',
    briefTitle: matchedBrief?.title || row.title || 'Order Notification',
    clientUid: matchedBrief?.clientUid || '',
    actorUid: matchedBrief?.clientUid || '',
    actorName: matchedBrief?.clientName || 'Client',
    actorRole: 'client',
    recipientRole: 'admin',
    recipientUid: adminUid,
    type: (row.type as NotificationType) || 'message',
    status: matchedBrief?.status || 'Brief Submitted',
    title: row.title,
    body: row.body,
    read: Boolean(row.read_at),
    link: row.brief_id ? `admin.html?brief=${encodeURIComponent(row.brief_id)}` : 'admin.html',
    createdAt: row.created_at || null,
  };
}

function initAdminNotifications(user: AdminUser): void {
  cleanupAdminNotifications();
  if (!adminNotifSlot || !supabase) return;
  adminNotifSlot.classList.remove('hidden');

  const wrapper = document.createElement('div');
  wrapper.className = 'relative';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className =
    'relative w-9 h-9 rounded-full bg-white border border-[#d4e6dc] hover:border-[#17b978] text-[#0f3325] hover:bg-[#f4fbf7] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
  toggle.setAttribute('aria-label', 'Message notifications');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<i class="fa-regular fa-bell text-sm" aria-hidden="true"></i>';

  const badge = document.createElement('span');
  badge.className =
    'hidden absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#17b978] text-white text-[9px] font-bold items-center justify-center tabular-nums';
  toggle.appendChild(badge);

  const panel = document.createElement('section');
  panel.className =
    'hidden fixed sm:absolute right-3 sm:right-0 top-[4.25rem] sm:top-11 z-[100] w-[calc(100vw-1.5rem)] sm:w-[23rem] max-h-[72vh] overflow-y-auto rounded-2xl bg-white border border-[#d4e6dc] shadow-xl';
  panel.setAttribute('aria-label', 'Client message notifications');

  const heading = document.createElement('div');
  heading.className =
    'px-4 py-3 border-b border-[#e2eee7] flex items-center justify-between gap-2 bg-[#f7fbf9] sticky top-0 z-10';
  const headingTitle = document.createElement('span');
  headingTitle.className = 'text-xs font-bold text-[#0f3325]';
  headingTitle.textContent = 'Client Messages';

  const markAllBtn = document.createElement('button');
  markAllBtn.type = 'button';
  markAllBtn.className =
    'hidden px-2.5 py-1 rounded-full text-[10px] font-semibold text-[#095d39] hover:bg-[#e6f7ee] cursor-pointer transition-colors';
  markAllBtn.textContent = 'Mark all read';
  markAllBtn.addEventListener('click', async () => {
    const unreadIds = latestAdminMessageNotifications
      .filter((item) => item.read !== true)
      .map((item) => item.id);
    if (!unreadIds.length) return;
    try {
      await markAllNotificationsReadForUser(unreadIds);
    } catch (err) {
      console.warn('Could not mark all admin notifications read:', err);
    }
  });

  heading.append(headingTitle, markAllBtn);

  const list = document.createElement('div');
  list.className = 'divide-y divide-[#eef4f0]';
  panel.append(heading, list);

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !opening);
    toggle.setAttribute('aria-expanded', String(opening));
  });

  document.addEventListener('click', (e) => {
    if (!wrapper.contains(e.target as Node) && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  wrapper.append(toggle, panel);
  adminNotifSlot.appendChild(wrapper);

  let initialNotifSnapshotDone = false;
  const knownNotifIds = new Set<string>();

  adminNotificationsUnsub = subscribeNotifications(
    user.uid,
    (rows) => {
      const mapped = rows.map((row) => mapSupabaseNotificationAdmin(row, user.uid));
      const items: NotificationRecord[] = mapped
        .filter((item) => isIncomingMessageNotification(item, user.uid, 'admin'))
        .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));

      latestAdminMessageNotifications = items;

      if (!initialNotifSnapshotDone) {
        items.forEach((d) => knownNotifIds.add(d.id));
        initialNotifSnapshotDone = true;
      } else {
        items.forEach((data) => {
          if (!knownNotifIds.has(data.id)) {
            knownNotifIds.add(data.id);
            if (data.read !== true) {
              incomingMessageSound.evaluateAndPlay({
                eventId: data.id,
                briefId: String(data.briefId || ''),
                preview: String(data.body || ''),
                senderUid: String(data.actorUid || ''),
                senderRole: String(data.actorRole || ''),
                currentUserUid: user.uid,
                viewerRole: 'admin',
                createdAtMs: toTimestampMillis(data.createdAt) || null,
              });
            }
          }
        });
      }

      const unreadCount = items.filter((item) => item.read !== true).length;
      badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
      badge.style.display = unreadCount > 0 ? 'flex' : 'none';
      markAllBtn.classList.toggle('hidden', unreadCount === 0);
      list.replaceChildren();

      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'px-4 py-6 text-center text-xs text-[#567365]';
        empty.textContent = 'No client messages yet.';
        list.appendChild(empty);
        return;
      }

      items.forEach((item) => {
        const isUnread = item.read !== true;
        const matchedBrief = allBriefs.find((b) => b.id === item.briefId);
        const compact = formatCompactMessageNotification(item, matchedBrief?.orderNumber);

        const row = document.createElement('button');
        row.type = 'button';
        row.className = `w-full text-left px-4 py-3 hover:bg-[#f4fbf7] flex items-start gap-3 transition-colors cursor-pointer ${
          isUnread ? 'bg-[#f4fbf7]' : 'bg-white'
        }`;

        const brandBadge = document.createElement('span');
        brandBadge.className =
          'w-8 h-8 rounded-xl bg-[#e6f7ee] border border-[#a7dfc0] text-[#095d39] text-[10px] font-extrabold tracking-tight flex items-center justify-center shrink-0 mt-0.5';
        brandBadge.textContent = compact.brandLabel;

        const textWrap = document.createElement('div');
        textWrap.className = 'min-w-0 flex-1';

        const topLine = document.createElement('div');
        topLine.className = 'flex items-center justify-between gap-2';

        const metaLeft = document.createElement('div');
        metaLeft.className = 'flex items-center gap-1.5 min-w-0';

        const orderSpan = document.createElement('span');
        orderSpan.className = 'font-mono text-[11px] font-bold text-[#095d39] shrink-0';
        orderSpan.textContent = compact.orderNumber;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'text-[10px] text-[#719280] truncate';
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
          if (isUnread) {
            void markNotificationRead(item.id).catch((err) => {
              console.warn('Could not mark admin notification read:', err);
            });
          }
          const targetBrief = allBriefs.find((b) => b.id === item.briefId);
          if (targetBrief) {
            currentFilter = 'all';
            searchQuery = '';
            if (adminSearchInput) adminSearchInput.value = '';
            document.querySelectorAll('.admin-filter-btn').forEach((b) => {
              const btnEl = b as HTMLButtonElement;
              const isAll = btnEl.dataset.filter === 'all';
              btnEl.classList.toggle('bg-[#095d39]', isAll);
              btnEl.classList.toggle('text-white', isAll);
              btnEl.classList.toggle('font-semibold', isAll);
              btnEl.classList.toggle('text-[#3d5a4c]', !isAll);
              btnEl.classList.toggle('font-medium', !isAll);
            });
            selectedBriefId = targetBrief.id;
            renderBriefsList();
            renderWorkbenchBrief(targetBrief);
            window.requestAnimationFrame(() => {
              if (adminMessageHistory) {
                adminMessageHistory.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
              adminMessageInput?.focus({ preventScroll: true });
            });
          }
        });

        list.appendChild(row);
      });
    },
    (error) => {
      console.warn('Admin notifications could not be loaded:', error);
    }
  );
}

function unsubscribeAdminBriefResources(): void {
  if (deliverablesUnsub) {
    deliverablesUnsub();
    deliverablesUnsub = null;
  }
  if (messagesUnsub) {
    messagesUnsub();
    messagesUnsub = null;
  }
  subscribedAdminBriefId = null;
}

async function handleSignOut(): Promise<void> {
  if (briefsUnsub) {
    briefsUnsub();
    briefsUnsub = null;
  }
  unsubscribeAdminBriefResources();
  selectedBriefId = null;
  isAdminStatusFormDirty = false;
  serverConfirmedAdminUpdatedAtMs.clear();
  markingAdminReadSet.clear();
  cleanupAdminNotifications();
  blogCmsController.setAuthorizedUser(null);
  if (supabase) {
    await supabase.auth.signOut({ scope: 'local' });
  }
}

async function applyAdminAuthState(rawUser: SupabaseUser | null): Promise<void> {
  const user = mapSupabaseUser(rawUser);
  currentUser = user;
  isAuthorizedAdmin = await checkAdminStatus(user);

  renderAuthHeader(user, isAuthorizedAdmin);

  if (!user) {
    viewUnauthenticated?.classList.remove('hidden');
    viewUnauthorized?.classList.add('hidden');
    viewDashboard?.classList.add('hidden');
    blogCmsController.setAuthorizedUser(null);
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    unsubscribeAdminBriefResources();
    selectedBriefId = null;
    isAdminStatusFormDirty = false;
    serverConfirmedAdminUpdatedAtMs.clear();
    markingAdminReadSet.clear();
    cleanupAdminNotifications();
  } else if (!isAuthorizedAdmin) {
    viewUnauthenticated?.classList.add('hidden');
    viewUnauthorized?.classList.remove('hidden');
    viewDashboard?.classList.add('hidden');
    blogCmsController.setAuthorizedUser(null);
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    unsubscribeAdminBriefResources();
    selectedBriefId = null;
    isAdminStatusFormDirty = false;
    serverConfirmedAdminUpdatedAtMs.clear();
    markingAdminReadSet.clear();
    cleanupAdminNotifications();
  } else {
    viewUnauthenticated?.classList.add('hidden');
    viewUnauthorized?.classList.add('hidden');
    viewDashboard?.classList.remove('hidden');
    initAdminDataSync();
    initAdminNotifications(user);
    blogCmsController.setAuthorizedUser({ uid: user.uid, email: user.email });
  }
}

if (supabase) {
  void supabase.auth.getSession().then(({ data }) => {
    void applyAdminAuthState(data.session?.user || null);
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    void applyAdminAuthState(session?.user || null);
  });
} else {
  void applyAdminAuthState(null);
}

adminLoginForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  void handleAdminUsernamePasswordSignIn();
});

// ============================================================================
// 6. SUPABASE REAL-TIME BRIEF SYNCHRONIZATION
// ============================================================================
function parseReferenceFilesFromBriefDataAdmin(
  briefId: string,
  clientUid: string,
  rawBriefData: Record<string, unknown>
): BriefFileRecord[] {
  const list = Array.isArray(rawBriefData.referenceFiles) ? rawBriefData.referenceFiles : [];
  const files: BriefFileRecord[] = [];
  list.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const rawPath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
    const rawUrl = typeof rec.downloadUrl === 'string' ? rec.downloadUrl.trim() : '';
    if (!rawPath && !isValidExternalHttpsUrl(rawUrl)) return;
    files.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id : `ref_${idx}`,
      briefId,
      clientUid,
      uploadedByUid: typeof rec.uploadedByUid === 'string' ? rec.uploadedByUid : clientUid,
      uploadedByRole: rec.uploadedByRole === 'admin' ? 'admin' : 'client',
      category: 'reference',
      name: typeof rec.name === 'string' && rec.name ? rec.name : 'Reference File',
      sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
      contentType: typeof rec.contentType === 'string' ? rec.contentType : 'application/octet-stream',
      downloadUrl: isValidExternalHttpsUrl(rawUrl) ? rawUrl : '',
      storagePath: rawPath,
      bucket: typeof rec.bucket === 'string' ? rec.bucket : SUPABASE_BUCKETS.references,
      createdAt: (rec.createdAt as PortalTimestamp) || null,
    });
  });
  return files;
}

function mapSupabaseBriefToAdminBrief(row: SupabaseBrief): AdminBrief {
  const rawBriefData =
    row.brief_data && typeof row.brief_data === 'object' && !Array.isArray(row.brief_data)
      ? { ...(row.brief_data as Record<string, unknown>) }
      : {};

  const mergedForHelpers: Record<string, unknown> = {
    ...rawBriefData,
    orderNumber: row.order_number ?? rawBriefData.orderNumber,
    quotedPrice: row.quote_amount ?? rawBriefData.quotedPrice,
    currency: row.currency ?? rawBriefData.currency,
    deliveryTime: row.delivery_time ?? rawBriefData.deliveryTime,
    numberOfRevisions: row.number_of_revisions ?? rawBriefData.numberOfRevisions,
    paymentStatus: row.payment_status,
    paymentLink: row.payment_link ?? rawBriefData.paymentLink,
    paymentVerifiedAt: row.payment_verified_at ?? rawBriefData.paymentVerifiedAt,
    paymentVerifiedBy: row.payment_verified_by ?? rawBriefData.paymentVerifiedBy,
    revisionNote: row.revision_note ?? rawBriefData.revisionNote,
    acceptedAt: row.accepted_at ?? rawBriefData.acceptedAt,
    acceptedByUid: row.accepted_by ?? rawBriefData.acceptedByUid,
  };

  const quoteInfo = resolveQuotedPrice(mergedForHelpers);
  const paid = isOrderPaymentVerified(mergedForHelpers);
  const proofApproved = Boolean(row.accepted_at) || row.status === 'Order Completed' || rawBriefData.proofApproved === true;

  return {
    id: row.id,
    orderNumber: resolveBriefOrderNumber(row.id, mergedForHelpers),
    clientUid: row.client_id || '',
    clientName:
      (typeof row.client_name === 'string' && row.client_name) ||
      (typeof rawBriefData.clientName === 'string' && rawBriefData.clientName) ||
      'Client',
    clientEmail: row.client_email || '',
    title:
      (typeof rawBriefData.title === 'string' && rawBriefData.title) || 'Untitled Brief',
    description: typeof rawBriefData.description === 'string' ? rawBriefData.description : '',
    serviceCategory:
      typeof rawBriefData.serviceCategory === 'string' && rawBriefData.serviceCategory
        ? rawBriefData.serviceCategory
        : 'General Artwork',
    printMethod: typeof rawBriefData.printMethod === 'string' ? rawBriefData.printMethod : '',
    specs: typeof rawBriefData.specs === 'string' ? rawBriefData.specs : '',
    numberOfItems: typeof rawBriefData.numberOfItems === 'number' ? rawBriefData.numberOfItems : null,
    artworkComplexity: (typeof rawBriefData.artworkComplexity === 'string'
      ? rawBriefData.artworkComplexity
      : '') as ArtworkComplexityLevel | '',
    deliveryTime: resolveBriefDeliveryTime(mergedForHelpers),
    numberOfRevisions: resolveBriefNumberOfRevisions(mergedForHelpers),
    quotedPriceAmount: quoteInfo.amount,
    quotedPriceFormatted: quoteInfo.formatted,
    currency: quoteInfo.currency,
    paymentLink:
      typeof row.payment_link === 'string'
        ? row.payment_link.trim()
        : typeof rawBriefData.paymentLink === 'string'
        ? rawBriefData.paymentLink.trim()
        : '',
    status: normalizeWorkflowStatus(row.status),
    lastUpdateSummary:
      typeof rawBriefData.lastUpdateSummary === 'string' ? rawBriefData.lastUpdateSummary : '',
    paid,
    paymentVerified: paid,
    paymentStatus: row.payment_status || '',
    paymentVerifiedAt: row.payment_verified_at || (rawBriefData.paymentVerifiedAt as PortalTimestamp) || null,
    paymentVerifiedBy: row.payment_verified_by || (typeof rawBriefData.paymentVerifiedBy === 'string' ? rawBriefData.paymentVerifiedBy : ''),
    proofApproved,
    proofApprovedAt: row.accepted_at || (rawBriefData.proofApprovedAt as PortalTimestamp) || null,
    proofImageUrl:
      typeof rawBriefData.proofUrl === 'string' && rawBriefData.proofUrl.trim()
        ? rawBriefData.proofUrl.trim()
        : typeof rawBriefData.proofImageUrl === 'string'
        ? rawBriefData.proofImageUrl.trim()
        : '',
    revisionFeedback:
      typeof row.revision_note === 'string' && row.revision_note.trim()
        ? row.revision_note.trim()
        : typeof rawBriefData.revisionFeedback === 'string'
        ? rawBriefData.revisionFeedback.trim()
        : '',
    createdAt: row.created_at || null,
    startedAt: (rawBriefData.startedAt as PortalTimestamp) || null,
    updatedAt: row.updated_at || null,
    clientDeletedAt: (rawBriefData.clientDeletedAt as PortalTimestamp) || null,
    rawBriefData,
  };
}

function initAdminDataSync(): void {
  if (briefsUnsub) {
    briefsUnsub();
    briefsUnsub = null;
  }
  serverConfirmedAdminUpdatedAtMs.clear();
  if (!supabase) return;

  briefsUnsub = subscribeAllBriefsAdmin(
    (rows) => {
      const records = rows.map((row) => {
        const mapped = mapSupabaseBriefToAdminBrief(row);
        const updatedAtMs = toTimestampMillis(mapped.updatedAt);
        if (updatedAtMs > 0) {
          serverConfirmedAdminUpdatedAtMs.set(mapped.id, updatedAtMs);
        }
        return mapped;
      });

      allBriefs = records;
      updateKpisAndFilters();
      renderBriefsList();

      if (selectedBriefId) {
        const updated = allBriefs.find((b) => b.id === selectedBriefId);
        if (updated) {
          renderWorkbenchBrief(updated);
        } else {
          selectedBriefId = null;
          showWorkbenchEmpty();
        }
      }
    },
    (error) => {
      console.error('Admin briefs listener error:', error);
    }
  );
}

function updateKpisAndFilters(): void {
  // Exclude soft-deleted briefs from active count metrics
  const activeBriefs = allBriefs.filter((b) => !b.clientDeletedAt);

  const total = activeBriefs.length;
  const newCount = activeBriefs.filter((b) => b.status === 'Brief Submitted').length;
  const paymentPendingCount = activeBriefs.filter((b) => b.status === 'Payment Pending').length;
  const inProgressCount = activeBriefs.filter(
    (b) => b.status === 'Order In Progress' || b.status === 'Brief Reviewed'
  ).length;
  const readyForReviewCount = activeBriefs.filter((b) => b.status === 'Ready for Review').length;
  const deliveredCount = activeBriefs.filter(
    (b) => b.status === 'Order Delivered' || b.status === 'Files Delivered'
  ).length;
  const revisionCount = activeBriefs.filter((b) => b.status === 'Revision').length;
  const completedCount = activeBriefs.filter((b) => b.status === 'Order Completed').length;

  if (kpiTotal) kpiTotal.textContent = String(total);
  if (kpiNew) kpiNew.textContent = String(newCount);
  if (kpiPaymentPending) kpiPaymentPending.textContent = String(paymentPendingCount);
  if (kpiInProgress) kpiInProgress.textContent = String(inProgressCount + revisionCount);
  if (kpiDelivered) kpiDelivered.textContent = String(deliveredCount + readyForReviewCount);
  if (kpiCompleted) kpiCompleted.textContent = String(completedCount);

  if (filterCountAll) filterCountAll.textContent = String(total);
  if (filterCountNew) filterCountNew.textContent = String(newCount);
  if (filterCountPaymentPending) filterCountPaymentPending.textContent = String(paymentPendingCount);
  if (filterCountInProgress) filterCountInProgress.textContent = String(inProgressCount);
  if (filterCountReadyForReview) filterCountReadyForReview.textContent = String(readyForReviewCount);
  if (filterCountDelivered) filterCountDelivered.textContent = String(deliveredCount);
  if (filterCountRevision) filterCountRevision.textContent = String(revisionCount);
  if (filterCountCompleted) filterCountCompleted.textContent = String(completedCount);
}

function getFilteredBriefs(): AdminBrief[] {
  let list = allBriefs.filter((b) => !b.clientDeletedAt);

  // Status Filter
  if (currentFilter !== 'all') {
    list = list.filter((b) => b.status === currentFilter);
  }

  // Search Filter
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    list = list.filter(
      (b) =>
        b.orderNumber.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.clientName.toLowerCase().includes(q) ||
        b.clientEmail.toLowerCase().includes(q) ||
        b.serviceCategory.toLowerCase().includes(q)
    );
  }

  // Sort
  list.sort((a, b) => {
    if (currentSort === 'newest') {
      return toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt);
    }
    if (currentSort === 'oldest') {
      return toTimestampMillis(a.createdAt) - toTimestampMillis(b.createdAt);
    }
    if (currentSort === 'updated') {
      return toTimestampMillis(b.updatedAt) - toTimestampMillis(a.updatedAt);
    }
    return 0;
  });

  return list;
}

function renderBriefsList(): void {
  if (!briefsListContainer) return;
  briefsListContainer.innerHTML = '';

  const list = getFilteredBriefs();
  if (listVisibleCount) {
    listVisibleCount.textContent = `${list.length} ${list.length === 1 ? 'brief' : 'briefs'}`;
  }

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'p-6 text-center text-xs text-[#719280]';
    empty.textContent = searchQuery ? 'No briefs match your search filter.' : 'No briefs in this tab.';
    briefsListContainer.appendChild(empty);
    return;
  }

  list.forEach((brief) => {
    const isSelected = brief.id === selectedBriefId;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5 focus-visible:outline-2 focus-visible:outline-[#17b978] ${
      isSelected
        ? 'bg-[#e6f7ee] border-[#17b978] shadow-xs ring-1 ring-[#17b978]'
        : 'bg-white border-[#d4e6dc] hover:border-[#a7dfc0] hover:bg-[#fcfdfc]'
    }`;

    // Header row: orderNumber + status badge
    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-center justify-between gap-2';

    const orderSpan = document.createElement('span');
    orderSpan.className = 'font-mono text-xs font-bold text-[#095d39]';
    orderSpan.textContent = brief.orderNumber;

    const badge = createStatusBadge(brief.status);
    headerRow.append(orderSpan, badge);

    // Title
    const titleEl = document.createElement('h3');
    titleEl.className = 'text-xs font-bold text-[#0f3325] truncate';
    titleEl.textContent = brief.title;

    // Client & Date
    const metaRow = document.createElement('div');
    metaRow.className = 'flex items-center justify-between text-[11px] text-[#567365] gap-2';

    const clientSpan = document.createElement('span');
    clientSpan.className = 'truncate max-w-[150px]';
    clientSpan.textContent = brief.clientName;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'shrink-0 text-[#719280]';
    timeSpan.textContent = formatRelativeOrDate(brief.createdAt);

    metaRow.append(clientSpan, timeSpan);

    // Footer info: items & complexity + live 24h turnaround timer on active cards
    const footerRow = document.createElement('div');
    footerRow.className = 'flex items-center justify-between gap-2 text-[10px] text-[#719280] pt-1.5 border-t border-[#e2eee7]';

    const specsSpan = document.createElement('span');
    specsSpan.className = 'truncate';
    specsSpan.textContent = `${brief.serviceCategory} · ${brief.numberOfItems || 1} item · ${brief.artworkComplexity || 'Standard'}`;
    footerRow.appendChild(specsSpan);

    if (isActiveTurnaroundOrderStatus(brief.status) && !brief.clientDeletedAt) {
      const anchorTs = brief.startedAt || brief.createdAt;
      const startMs = toTimestampMillis(anchorTs) || Date.now();
      const timerBadge = document.createElement('span');
      applyTurnaroundBadgeElement(timerBadge, startMs);
      footerRow.appendChild(timerBadge);
    }

    card.append(headerRow, titleEl, metaRow, footerRow);

    card.addEventListener('click', () => {
      selectedBriefId = brief.id;
      renderBriefsList();
      renderWorkbenchBrief(brief);
    });

    briefsListContainer.appendChild(card);
  });
}

window.setInterval(() => {
  refreshLiveTurnaroundTimers();
}, 10_000);

function applyStatusBadgeStyles(badge: HTMLElement, status: BriefWorkflowStatus, baseClass: string): void {
  badge.className = baseClass;

  switch (status) {
    case 'Brief Submitted':
      badge.className += ' bg-[#e6f7ee] text-[#095d39] border border-[#a7dfc0]';
      badge.textContent = 'New Brief';
      break;
    case 'Brief Reviewed':
      badge.className += ' bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]';
      badge.textContent = 'Reviewed';
      break;
    case 'Quote Ready':
      badge.className += ' bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]';
      badge.textContent = 'Quote Ready';
      break;
    case 'Payment Pending':
      badge.className += ' bg-[#fef3c7] text-[#92400e] border border-[#fde68a]';
      badge.textContent = 'Unpaid';
      break;
    case 'Order In Progress':
      badge.className += ' bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe]';
      badge.textContent = 'In Progress';
      break;
    case 'Ready for Review':
      badge.className += ' bg-[#ede9fe] text-[#6d28d9] border border-[#ddd6fe]';
      badge.textContent = 'Ready for Review';
      break;
    case 'Order Delivered':
      badge.className += ' bg-[#ccfbf1] text-[#0f766e] border border-[#99f6e4]';
      badge.textContent = 'Delivered';
      break;
    case 'Files Delivered':
      badge.className += ' bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]';
      badge.textContent = 'Files Delivered';
      break;
    case 'Revision':
      badge.className += ' bg-[#fee2e2] text-[#991b1b] border border-[#fecaca]';
      badge.textContent = 'Revision';
      break;
    case 'Order Completed':
      badge.className += ' bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]';
      badge.textContent = 'Completed';
      break;
    default:
      badge.className += ' bg-gray-100 text-gray-700';
      badge.textContent = status;
  }
}

function createStatusBadge(status: BriefWorkflowStatus): HTMLElement {
  const badge = document.createElement('span');
  applyStatusBadgeStyles(
    badge,
    status,
    'text-[10px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1'
  );
  return badge;
}

// ============================================================================
// 7. ACTIVE BRIEF WORKBENCH RENDERING & ACTIONS
// ============================================================================
function showWorkbenchEmpty(): void {
  unsubscribeAdminBriefResources();
  isAdminStatusFormDirty = false;
  workbenchEmptyState?.classList.remove('hidden');
  workbenchContent?.classList.add('hidden');
}

function renderWorkbenchBrief(brief: AdminBrief): void {
  const isBriefSwitch = brief.id !== subscribedAdminBriefId;
  if (isBriefSwitch) {
    isAdminStatusFormDirty = false;
    if (adminMessageAttachment) adminMessageAttachment.value = '';
    if (adminMessageAttachmentLabel) adminMessageAttachmentLabel.textContent = 'Attach';
    if (adminMessageError) {
      adminMessageError.textContent = '';
      adminMessageError.classList.add('hidden');
    }
    if (adminStatusFeedback) adminStatusFeedback.textContent = '';
    if (proofUploadFeedback) {
      proofUploadFeedback.textContent = '';
      proofUploadFeedback.classList.add('hidden');
    }
    if (deliverableUploadFeedback) {
      deliverableUploadFeedback.textContent = '';
      deliverableUploadFeedback.classList.add('hidden');
    }
  }

  workbenchEmptyState?.classList.add('hidden');
  workbenchContent?.classList.remove('hidden');

  if (wbOrderNumber) wbOrderNumber.textContent = brief.orderNumber;
  if (wbStatusBadge) {
    applyStatusBadgeStyles(
      wbStatusBadge,
      brief.status,
      'text-xs font-semibold px-2.5 py-1 rounded-md inline-flex items-center gap-1'
    );
  }
  if (wbPaidBadge) {
    if (brief.paid) {
      wbPaidBadge.textContent = 'Paid';
      wbPaidBadge.className =
        'text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]';
    } else {
      wbPaidBadge.textContent = 'Unpaid';
      wbPaidBadge.className =
        'text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#fef3c7] text-[#92400e] border border-[#fde68a]';
    }
  }
  if (wbProofBadge) {
    if (brief.proofApproved) {
      wbProofBadge.classList.remove('hidden');
    } else {
      wbProofBadge.classList.add('hidden');
    }
  }
  if (wbTurnaroundBadge) {
    if (isActiveTurnaroundOrderStatus(brief.status) && !brief.clientDeletedAt) {
      const anchorTs = brief.startedAt || brief.createdAt;
      const startMs = toTimestampMillis(anchorTs) || Date.now();
      applyTurnaroundBadgeElement(wbTurnaroundBadge, startMs);
    } else {
      wbTurnaroundBadge.className = 'hidden';
      wbTurnaroundBadge.removeAttribute('data-turnaround-timer');
      wbTurnaroundBadge.textContent = '';
    }
  }
  if (wbCreatedDate) wbCreatedDate.textContent = `Submitted ${formatRelativeOrDate(brief.createdAt)}`;
  if (wbBriefTitle) wbBriefTitle.textContent = brief.title;
  if (wbClientName) wbClientName.textContent = brief.clientName;
  if (wbClientEmailLink) {
    wbClientEmailLink.href = `mailto:${brief.clientEmail}`;
    wbClientEmailLink.textContent = brief.clientEmail;
  }
  if (wbClientUid) wbClientUid.textContent = brief.clientUid || 'Pending client login';
  if (wbServiceCategory) wbServiceCategory.textContent = brief.serviceCategory;
  if (wbPrintMethod) wbPrintMethod.textContent = brief.printMethod || 'Standard';
  if (wbItemsCount) {
    const n = brief.numberOfItems || 1;
    wbItemsCount.textContent = `${n} ${n === 1 ? 'item' : 'items'}`;
  }
  if (wbComplexity) wbComplexity.textContent = brief.artworkComplexity || 'Standard';
  if (wbSpecs) wbSpecs.textContent = brief.specs || 'None provided';
  if (wbDescription) wbDescription.textContent = brief.description;

  if (wbRevisionFeedbackWrap && wbRevisionFeedbackText) {
    if (brief.revisionFeedback && brief.revisionFeedback.trim()) {
      wbRevisionFeedbackText.textContent = brief.revisionFeedback.trim();
      wbRevisionFeedbackWrap.classList.remove('hidden');
    } else {
      wbRevisionFeedbackText.textContent = '';
      wbRevisionFeedbackWrap.classList.add('hidden');
    }
  }

  // Only overwrite form controls when switching briefs or when admin has no active unsaved edits
  if (isBriefSwitch || !isAdminStatusFormDirty) {
    if (statusSelect) statusSelect.value = brief.status;
    if (adminOrderNumberInput) adminOrderNumberInput.value = brief.orderNumber;
    if (adminDeliveryTimeInput) adminDeliveryTimeInput.value = brief.deliveryTime || '';
    if (adminRevisionsInput) adminRevisionsInput.value = brief.numberOfRevisions || '';
    if (adminPaymentLinkInput) adminPaymentLinkInput.value = brief.paymentLink || '';
    if (adminProofUrlInput) adminProofUrlInput.value = brief.proofImageUrl || '';
    if (adminPaidCheckbox) adminPaidCheckbox.checked = Boolean(brief.paid);
    if (adminSummaryInput) adminSummaryInput.value = brief.lastUpdateSummary || '';

    togglePayoneerVisibility(brief.status === 'Payment Pending' || Boolean(brief.paymentLink));
  }

  if (wbProofCurrentLink) {
    if (brief.proofImageUrl && isValidExternalHttpsUrl(brief.proofImageUrl)) {
      wbProofCurrentLink.href = brief.proofImageUrl;
      wbProofCurrentLink.classList.remove('hidden');
    } else {
      wbProofCurrentLink.href = '#';
      wbProofCurrentLink.classList.add('hidden');
    }
  }

  // Payment Record & Verification History (always preserved & visible in Admin Panel)
  const paymentState = resolvePaymentBadgeState(brief);
  const hasAnyPaymentRecord =
    Boolean(brief.paid) ||
    Boolean(brief.quotedPriceFormatted) ||
    Boolean(brief.paymentLink) ||
    brief.status === 'Payment Pending' ||
    brief.status === 'Quote Ready';

  if (adminPaymentRecordBox && wbPaymentStateLabel && wbPaymentHistoryText && wbPaymentAmount) {
    if (hasAnyPaymentRecord) {
      adminPaymentRecordBox.classList.remove('hidden');
      wbPaymentAmount.textContent = brief.quotedPriceFormatted || (brief.paid ? 'Paid (No quote field)' : 'Not quoted');
      if (brief.paid) {
        wbPaymentStateLabel.textContent = 'Paid & Verified';
        wbPaymentStateLabel.className =
          'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]';
        const verifiedWhen = formatRelativeOrDate(brief.paymentVerifiedAt || brief.updatedAt);
        const verifiedBy = brief.paymentVerifiedBy || 'Studio Admin';
        wbPaymentHistoryText.textContent = `Verified by ${verifiedBy} (${verifiedWhen}). Client Payment Card is automatically hidden while full payment history stays preserved here.`;
      } else {
        wbPaymentStateLabel.textContent = paymentState.badgeLabel;
        wbPaymentStateLabel.className =
          'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] border border-[#fde68a]';
        wbPaymentHistoryText.textContent = brief.paymentLink
          ? 'External payment link issued. Awaiting client confirmation screenshot and manual admin verification.'
          : 'Quote/payment stage active. Payment has not been marked verified yet.';
      }
    } else {
      adminPaymentRecordBox.classList.add('hidden');
    }
  }

  // Manual payment verification quick banner (shown whenever payment is unverified and pending/quoted)
  if (manualPaymentVerifyBanner) {
    const showVerifyBanner =
      !brief.paid &&
      (paymentState.showCard ||
        brief.status === 'Payment Pending' ||
        brief.status === 'Quote Ready' ||
        Boolean(brief.paymentLink));
    manualPaymentVerifyBanner.classList.toggle('hidden', !showVerifyBanner);
  }

  // Refresh review from brief_data & keep Client Reference Files live-synced
  renderBriefReviewFromData(brief);
  if (!isBriefSwitch) {
    const refreshedReferenceFiles = parseReferenceFilesFromBriefDataAdmin(
      brief.id,
      brief.clientUid,
      brief.rawBriefData
    );
    renderFilesList(clientReferenceFilesList, refFilesCount, refreshedReferenceFiles, false);
  }
  if (isBriefSwitch) {
    subscribedAdminBriefId = brief.id;
    subscribeBriefFiles(brief);
    subscribeBriefMessages(brief);
  }
}

function togglePayoneerVisibility(show: boolean): void {
  if (!payoneerInputWrapper) return;
  if (show) {
    payoneerInputWrapper.classList.remove('hidden');
  } else {
    payoneerInputWrapper.classList.add('hidden');
  }
}

[
  statusSelect,
  adminOrderNumberInput,
  adminDeliveryTimeInput,
  adminRevisionsInput,
  adminPaymentLinkInput,
  adminProofUrlInput,
  adminPaidCheckbox,
  adminSummaryInput,
].forEach((field) => {
  field?.addEventListener('input', () => {
    isAdminStatusFormDirty = true;
  });
  field?.addEventListener('change', () => {
    isAdminStatusFormDirty = true;
  });
});

statusSelect?.addEventListener('change', () => {
  togglePayoneerVisibility(
    statusSelect.value === 'Payment Pending' || Boolean(adminPaymentLinkInput?.value.trim())
  );
});

// ============================================================================
// 8. STATUS UPDATE & MANUAL PAYMENT VERIFICATION
// ============================================================================
adminStatusForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const brief = allBriefs.find((b) => b.id === selectedBriefId);
  if (!brief || !currentUser || !isAuthorizedAdmin) return;

  const targetStatus = normalizeWorkflowStatus(statusSelect?.value || brief.status);
  const targetOrderNo = adminOrderNumberInput?.value.trim().slice(0, 60) || brief.orderNumber;
  const targetDeliveryTime = adminDeliveryTimeInput?.value.trim().slice(0, 120) || '';
  const targetRevisions = adminRevisionsInput?.value.trim().slice(0, 60) || '';
  let targetPaymentLink = adminPaymentLinkInput?.value.trim() || '';
  const targetProofUrl = adminProofUrlInput?.value.trim() || '';
  const targetPaid = Boolean(adminPaidCheckbox?.checked);
  const summary = (adminSummaryInput?.value.trim() || `Studio updated order status to ${targetStatus}`).slice(0, 300);

  if (targetProofUrl && (!targetProofUrl.startsWith('https://') || targetProofUrl.length > 2000)) {
    showFeedback('Proof preview URL must start with https:// and be under 2000 characters.', true);
    adminProofUrlInput?.focus();
    return;
  }

  if (targetPaid) {
    targetPaymentLink = '';
  } else if (targetStatus === 'Payment Pending') {
    if (!targetPaymentLink) {
      showFeedback('Payoneer payment link is required for Payment Pending status.', true);
      adminPaymentLinkInput?.focus();
      return;
    }
    const payoneerRegex = /^https:\/\/([A-Za-z0-9-]+\.)*payoneer\.com([/?#].*)?$/;
    if (!payoneerRegex.test(targetPaymentLink)) {
      showFeedback('Payment link must be a valid https://...payoneer.com URL.', true);
      adminPaymentLinkInput?.focus();
      return;
    }
  } else if (targetPaymentLink) {
    if (!isValidExternalHttpsUrl(targetPaymentLink)) {
      showFeedback('Payment link must be a valid https:// URL.', true);
      adminPaymentLinkInput?.focus();
      return;
    }
  }

  if (saveStatusBtn) saveStatusBtn.disabled = true;
  showFeedback('Updating brief and notifying client...', false);

  try {
    const nowIso = new Date().toISOString();
    const nextPaymentStatus = targetPaid
      ? 'verified'
      : targetStatus === 'Payment Pending' || Boolean(targetPaymentLink)
      ? 'pending'
      : 'none';

    const revMatch = targetRevisions.match(/\d+/);
    const parsedRevNum = revMatch ? Number(revMatch[0]) : null;

    const nextBriefData: Record<string, unknown> = {
      ...brief.rawBriefData,
      orderNumber: targetOrderNo,
      lastUpdateSummary: summary,
      paid: targetPaid,
      paymentVerified: targetPaid,
      paymentStatus: nextPaymentStatus,
      proofImageUrl: targetProofUrl,
      paymentLink: targetPaymentLink,
      ...(targetDeliveryTime ? { deliveryTime: targetDeliveryTime } : {}),
      ...(targetRevisions ? { numberOfRevisions: targetRevisions } : {}),
      ...(targetPaid && !brief.paid
        ? {
            paymentVerifiedAt: nowIso,
            paymentVerifiedBy: (currentUser.email || currentUser.uid).slice(0, 180),
          }
        : {}),
      ...(targetStatus === 'Ready for Review' || targetStatus === 'Revision'
        ? { proofApproved: false }
        : {}),
      ...(targetStatus === 'Order In Progress' && !brief.startedAt ? { startedAt: nowIso } : {}),
    };

    await updateBrief(brief.id, {
      status: targetStatus,
      order_number: targetOrderNo,
      delivery_time: targetDeliveryTime || null,
      number_of_revisions: parsedRevNum,
      payment_link: targetPaymentLink || null,
      payment_status: nextPaymentStatus,
      ...(targetPaid && !brief.paid
        ? {
            payment_verified_at: nowIso,
            payment_verified_by: currentUser.uid,
          }
        : {}),
      brief_data: nextBriefData as unknown as Json,
    });

    isAdminStatusFormDirty = false;

    let notifType: NotificationType = 'status_update';
    if (targetStatus === 'Payment Pending' && !targetPaid) notifType = 'payment_pending';
    else if (
      targetStatus === 'Ready for Review' ||
      targetStatus === 'Order Delivered' ||
      targetStatus === 'Files Delivered'
    ) {
      notifType = 'deliverable';
    }

    try {
      await emitClientNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        type: notifType,
        status: targetStatus,
        title:
          targetStatus === 'Ready for Review'
            ? 'Proof Ready for Your Review'
            : `Order Status: ${targetStatus}`,
        body: summary,
      });
    } catch (notifErr) {
      console.warn('Status saved but client notification warning:', notifErr);
    }

    showFeedback('Status updated successfully and client notified!', false);
  } catch (error) {
    console.error('Failed to update status:', error);
    showFeedback(describeSupabaseActionError(error, 'update brief status'), true);
  } finally {
    if (saveStatusBtn) saveStatusBtn.disabled = false;
  }
});

// Quick Action: Verify Payment Manually
verifyPaymentQuickBtn?.addEventListener('click', async () => {
  const brief = allBriefs.find((b) => b.id === selectedBriefId);
  if (!brief || !currentUser || !isAuthorizedAdmin) return;

  const confirmed = window.confirm(
    `Confirm manual payment verification for ${brief.orderNumber} (${brief.clientName})? This will mark the payment verified, preserve payment records in Admin, and immediately hide the Payment Card on the Client Portal.`
  );
  if (!confirmed) return;

  if (verifyPaymentQuickBtn) (verifyPaymentQuickBtn as HTMLButtonElement).disabled = true;

  try {
    const nowIso = new Date().toISOString();
    const advanceableStatuses: BriefWorkflowStatus[] = [
      'Brief Submitted',
      'Brief Reviewed',
      'Quote Ready',
      'Payment Pending',
    ];
    const nextStatus: BriefWorkflowStatus = advanceableStatuses.includes(brief.status)
      ? 'Order In Progress'
      : brief.status;
    const summary =
      nextStatus === 'Order In Progress' && brief.status !== 'Order In Progress'
        ? 'Payment verified manually by Studio Admin. Production started.'
        : 'Payment verified manually by Studio Admin.';

    const nextBriefData: Record<string, unknown> = {
      ...brief.rawBriefData,
      paymentLink: '',
      paid: true,
      paymentVerified: true,
      paymentStatus: 'verified',
      paymentVerifiedAt: nowIso,
      paymentVerifiedBy: (currentUser.email || currentUser.uid).slice(0, 180),
      lastUpdateSummary: summary,
      ...(!brief.startedAt && nextStatus === 'Order In Progress' ? { startedAt: nowIso } : {}),
    };

    await updateBrief(brief.id, {
      status: nextStatus,
      payment_link: null,
      payment_status: 'verified',
      payment_verified_at: nowIso,
      payment_verified_by: currentUser.uid,
      brief_data: nextBriefData as unknown as Json,
    });

    isAdminStatusFormDirty = false;

    try {
      await emitClientNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        type: 'status_update',
        status: nextStatus,
        title: 'Payment Verified',
        body: `Your payment for “${brief.title}” has been verified.`,
      });
    } catch (notifErr) {
      console.warn('Payment verified but notification warning:', notifErr);
    }

    showFeedback('Payment verified & marked paid! Client Payment Card is now hidden.', false);
  } catch (error) {
    console.error('Payment verification error:', error);
    showFeedback(describeSupabaseActionError(error, 'verify payment'), true);
  } finally {
    if (verifyPaymentQuickBtn) (verifyPaymentQuickBtn as HTMLButtonElement).disabled = false;
  }
});

function showFeedback(msg: string, isError: boolean): void {
  if (!adminStatusFeedback) return;
  adminStatusFeedback.textContent = msg;
  adminStatusFeedback.className = isError
    ? 'text-xs font-semibold text-[#dc2626]'
    : 'text-xs font-semibold text-[#095d39]';
}

// Notification Helper (Deprecated: DB triggers handle client notifications automatically)
async function emitClientNotification(_params: {
  briefId: string;
  briefTitle: string;
  clientUid: string;
  type: NotificationType;
  status: BriefWorkflowStatus;
  title: string;
  body: string;
}): Promise<void> {
  // No-op: DB triggers handle client notification insertion automatically to prevent duplicates.
}

// ============================================================================
// 9. FILES & DELIVERABLES REAL-TIME SYNC
// ============================================================================
function subscribeBriefFiles(brief: AdminBrief): void {
  if (deliverablesUnsub) {
    deliverablesUnsub();
    deliverablesUnsub = null;
  }

  const referenceFiles = parseReferenceFilesFromBriefDataAdmin(
    brief.id,
    brief.clientUid,
    brief.rawBriefData
  );
  renderFilesList(clientReferenceFilesList, refFilesCount, referenceFiles, false);

  deliverablesUnsub = subscribeDeliverables(
    brief.id,
    (rows) => {
      const deliverableFiles: BriefFileRecord[] = rows.map((row) => ({
        id: row.id,
        briefId: row.brief_id,
        clientUid: brief.clientUid,
        uploadedByUid: row.uploaded_by,
        uploadedByRole: 'admin',
        category: row.is_preview ? 'proof_preview' : 'deliverable',
        name: row.name || (row.is_preview ? 'Watermarked Proof Preview' : 'Deliverable File'),
        sizeBytes: row.size_bytes || 0,
        contentType: row.content_type || 'application/octet-stream',
        downloadUrl: '',
        storagePath: row.storage_path,
        bucket: SUPABASE_BUCKETS.deliverables,
        createdAt: row.created_at || null,
      }));

      const nonPreviewDeliverables = deliverableFiles.filter((f) => f.category === 'deliverable');
      renderFilesList(studioDeliverablesList, delivFilesCount, nonPreviewDeliverables, true);

      const latestPreview = deliverableFiles.find((f) => f.category === 'proof_preview');
      if (latestPreview && wbProofCurrentLink && latestPreview.storagePath) {
        void resolveAdminSignedUrl(latestPreview.storagePath, SUPABASE_BUCKETS.deliverables)
          .then((signedUrl) => {
            if (signedUrl && wbProofCurrentLink) {
              wbProofCurrentLink.href = signedUrl;
              wbProofCurrentLink.classList.remove('hidden');
            }
          })
          .catch(() => {});
      }
    },
    (err) => {
      console.error('Error fetching deliverables:', err);
    }
  );
}

function closeAdminFilePreviewModal(): void {
  if (!adminFilePreviewModal) return;
  adminFilePreviewModal.classList.add('hidden');
  adminFilePreviewModal.classList.remove('flex');
  if (adminPreviewModalBody) adminPreviewModalBody.innerHTML = '';
}

adminPreviewCloseBtn?.addEventListener('click', closeAdminFilePreviewModal);
adminFilePreviewModal?.addEventListener('click', (evt) => {
  if (evt.target === adminFilePreviewModal) {
    closeAdminFilePreviewModal();
  }
});
window.addEventListener('keydown', (evt) => {
  if (evt.key === 'Escape' && adminFilePreviewModal && !adminFilePreviewModal.classList.contains('hidden')) {
    closeAdminFilePreviewModal();
  }
});

function openAdminFilePreviewModal(
  file: {
    name: string;
    contentType?: string;
    sizeBytes?: number;
    storagePath?: string;
    downloadUrl?: string;
    bucket?: string;
    createdAt?: PortalTimestamp;
  },
  defaultBucket: string
): void {
  if (!adminFilePreviewModal || !adminPreviewModalTitle || !adminPreviewModalBody) return;
  const targetRef = file.storagePath || file.downloadUrl || '';
  const bucket = file.bucket || defaultBucket;

  adminPreviewModalTitle.textContent = file.name || 'File Preview';
  if (adminPreviewModalMeta) {
    const parts: string[] = [];
    if (typeof file.sizeBytes === 'number' && file.sizeBytes > 0) parts.push(formatBytes(file.sizeBytes));
    if (file.createdAt) parts.push(formatRelativeOrDate(file.createdAt));
    adminPreviewModalMeta.textContent = parts.join(' - ');
  }

  if (adminPreviewDownloadBtn) {
    if (targetRef) {
      adminPreviewDownloadBtn.classList.remove('hidden');
      adminPreviewDownloadBtn.onclick = async () => {
        adminPreviewDownloadBtn.disabled = true;
        try {
          await triggerAdminBlobDownload(targetRef, bucket, file.name || 'file');
        } finally {
          adminPreviewDownloadBtn.disabled = false;
        }
      };
    } else {
      adminPreviewDownloadBtn.classList.add('hidden');
      adminPreviewDownloadBtn.onclick = null;
    }
  }

  const isImg =
    (file.contentType && file.contentType.startsWith('image/')) ||
    isImageAttachment(file.name, targetRef);
  const isPdf = file.contentType === 'application/pdf' || /\.pdf$/i.test(file.name || '');

  const renderFallback = (hintText?: string) => {
    adminPreviewModalBody.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'p-8 text-center space-y-3 max-w-md';
    const iconBox = document.createElement('div');
    iconBox.className =
      'w-14 h-14 rounded-2xl bg-[#e6f7ee] border border-[#a7dfc0] text-[#095d39] mx-auto flex items-center justify-center text-xl';
    iconBox.innerHTML = '<i class="fa-regular fa-file-lines" aria-hidden="true"></i>';
    const nameEl = document.createElement('p');
    nameEl.className = 'text-sm font-bold text-[#0f3325] break-all';
    nameEl.textContent = file.name || 'Attachment';
    const descEl = document.createElement('p');
    descEl.className = 'text-xs text-[#567365] leading-relaxed';
    descEl.textContent =
      hintText ||
      'Inline preview is not available for this file format (such as AI, EPS, PSD, or ZIP). Click Download above to open it locally.';
    card.append(iconBox, nameEl, descEl);
    adminPreviewModalBody.appendChild(card);
  };

  adminFilePreviewModal.classList.remove('hidden');
  adminFilePreviewModal.classList.add('flex');

  if (!targetRef) {
    renderFallback('No storage path or URL found for this attachment.');
    return;
  }

  if (!isImg && !isPdf) {
    renderFallback();
    return;
  }

  adminPreviewModalBody.innerHTML =
    '<div class="p-8 text-center text-xs text-[#3d5a4c]"><i class="fa-solid fa-circle-notch fa-spin text-base text-[#17b978] mr-2"></i>Loading file preview...</div>';

  void resolveAdminSignedUrl(targetRef, bucket)
    .then((signedUrl) => {
      if (!signedUrl || !isValidExternalHttpsUrl(signedUrl)) {
        renderFallback('Unable to sign a preview URL for this file.');
        return;
      }
      adminPreviewModalBody.innerHTML = '';
      if (isImg) {
        const img = document.createElement('img');
        img.src = signedUrl;
        img.alt = file.name || 'Attachment preview';
        img.referrerPolicy = 'no-referrer';
        img.className = 'max-h-[65vh] max-w-full object-contain rounded-xl shadow-sm bg-white';
        img.addEventListener('error', () => {
          renderFallback('Preview image could not be displayed. Use Download above to inspect the file.');
        });
        adminPreviewModalBody.appendChild(img);
      } else if (isPdf) {
        const frame = document.createElement('iframe');
        frame.src = signedUrl;
        frame.title = file.name || 'PDF preview';
        frame.className = 'w-full h-[65vh] rounded-xl border border-[#d4e6dc] bg-white';
        adminPreviewModalBody.appendChild(frame);
      }
    })
    .catch((err) => {
      console.error('Admin file preview failed:', err);
      renderFallback('Preview failed to load. Use Download above to fetch the file.');
    });
}

function renderFilesList(
  container: HTMLElement | null,
  countEl: HTMLElement | null,
  files: BriefFileRecord[],
  isDeliverable: boolean
): void {
  if (!container) return;
  container.innerHTML = '';
  if (countEl) countEl.textContent = `${files.length} ${files.length === 1 ? 'file' : 'files'}`;

  if (files.length === 0) {
    const emptyP = document.createElement('p');
    emptyP.className = 'text-xs text-[#719280] italic';
    emptyP.textContent = isDeliverable ? 'No deliverables uploaded yet.' : 'No reference files uploaded by client.';
    container.appendChild(emptyP);
    return;
  }

  const defaultBucket = isDeliverable ? SUPABASE_BUCKETS.deliverables : SUPABASE_BUCKETS.references;

  files.forEach((f) => {
    const row = document.createElement('div');
    row.className =
      'p-2.5 rounded-lg border border-[#d4e6dc] bg-[#fcfdfc] flex items-center justify-between gap-2';

    const infoDiv = document.createElement('div');
    infoDiv.className = 'flex items-center gap-2 min-w-0 flex-1 cursor-pointer';
    infoDiv.title = 'Click to view file';

    const icon = document.createElement('i');
    icon.className = isDeliverable
      ? 'fa-solid fa-box-open text-xs text-[#095d39] shrink-0'
      : 'fa-regular fa-file text-xs text-[#567365] shrink-0';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'font-semibold text-[#0f3325] truncate';
    nameSpan.textContent = f.name;

    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'text-[11px] text-[#719280] font-mono shrink-0';
    sizeSpan.textContent = formatBytes(f.sizeBytes);

    infoDiv.append(icon, nameSpan, sizeSpan);
    infoDiv.addEventListener('click', () => {
      openAdminFilePreviewModal(f, defaultBucket);
    });

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'flex items-center gap-1.5 shrink-0';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className =
      'px-2 py-1 rounded bg-white hover:bg-[#f4fbf7] border border-[#cde3d7] text-[#0f3325] text-[11px] font-semibold transition-colors shrink-0 cursor-pointer';
    viewBtn.innerHTML = '<i class="fa-solid fa-eye mr-1 text-[#17b978]" aria-hidden="true"></i>View';
    viewBtn.addEventListener('click', () => {
      openAdminFilePreviewModal(f, defaultBucket);
    });

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className =
      'px-2 py-1 rounded bg-[#e6f7ee] hover:bg-[#d1fae5] text-[#095d39] text-[11px] font-semibold transition-colors shrink-0 cursor-pointer';
    downloadBtn.innerHTML = '<i class="fa-solid fa-download mr-1" aria-hidden="true"></i>Download';
    downloadBtn.addEventListener('click', async () => {
      try {
        downloadBtn.disabled = true;
        await triggerAdminBlobDownload(
          f.storagePath || f.downloadUrl,
          f.bucket || defaultBucket,
          f.name || 'file'
        );
      } catch (err) {
        console.error('Admin file download failed:', err);
      } finally {
        downloadBtn.disabled = false;
      }
    });

    actionsWrap.append(viewBtn, downloadBtn);
    row.append(infoDiv, actionsWrap);
    container.appendChild(row);
  });
}

// Upload Deliverable
adminUploadDeliverableBtn?.addEventListener('click', async () => {
  const brief = allBriefs.find((b) => b.id === selectedBriefId);
  const file = adminDeliverableInput?.files?.[0];
  if (!brief || !currentUser || !isAuthorizedAdmin) return;
  if (!file) {
    showDeliverableFeedback('Please select a file to upload.', true);
    return;
  }
  if (file.size > 52428800) {
    showDeliverableFeedback('File size exceeds the 50MB limit.', true);
    return;
  }

  adminUploadDeliverableBtn.disabled = true;
  showDeliverableFeedback('Uploading deliverable to Supabase Storage...', false);

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
    const objectPath = `${brief.clientUid || 'unclaimed'}/${brief.id}/${Date.now()}_${safeName}`;
    await uploadPrivateFile(SUPABASE_BUCKETS.deliverables, objectPath, file);
    const storedPath = `${SUPABASE_BUCKETS.deliverables}/${objectPath}`;

    await addDeliverable({
      brief_id: brief.id,
      name: safeName,
      storage_path: storedPath,
      content_type: (file.type || 'application/octet-stream').slice(0, 120),
      size_bytes: file.size,
      is_preview: false,
      uploaded_by: currentUser.uid,
    });

    // Auto-update status to Delivered if checked
    const autoDeliver = Boolean(markDeliveredCheckbox?.checked);
    if (autoDeliver) {
      await updateBrief(brief.id, {
        status: 'Order Delivered',
        brief_data: {
          ...brief.rawBriefData,
          lastUpdateSummary: `Studio delivered print file: ${safeName}`,
        } as unknown as Json,
      });
    }

    // Emit deliverable notification to client
    await emitClientNotification({
      briefId: brief.id,
      briefTitle: brief.title,
      clientUid: brief.clientUid,
      type: 'deliverable',
      status: autoDeliver ? 'Order Delivered' : brief.status,
      title: 'Print Deliverable Ready',
      body: `Press Ready Art uploaded “${safeName}”. Please inspect and review.`,
    });

    showDeliverableFeedback('Deliverable uploaded and client notified!', false);
    if (adminDeliverableInput) adminDeliverableInput.value = '';
  } catch (error) {
    console.error('Deliverable upload error:', error);
    showDeliverableFeedback(describeSupabaseActionError(error, 'upload deliverable'), true);
  } finally {
    adminUploadDeliverableBtn.disabled = false;
  }
});

function showDeliverableFeedback(msg: string, isError: boolean): void {
  if (!deliverableUploadFeedback) return;
  deliverableUploadFeedback.textContent = msg;
  deliverableUploadFeedback.className = isError
    ? 'mt-2 text-xs font-semibold text-[#dc2626] block'
    : 'mt-2 text-xs font-semibold text-[#095d39] block';
}

function showProofFeedback(msg: string, isError: boolean): void {
  if (!proofUploadFeedback) return;
  proofUploadFeedback.textContent = msg;
  proofUploadFeedback.className = isError
    ? 'text-xs font-semibold text-[#dc2626] block'
    : 'text-xs font-semibold text-[#0369a1] block';
}

// Upload Watermarked Proof Preview Image
adminProofUploadBtn?.addEventListener('click', async () => {
  const brief = allBriefs.find((b) => b.id === selectedBriefId);
  const file = adminProofImageInput?.files?.[0];
  if (!brief || !currentUser || !isAuthorizedAdmin) return;
  if (!file) {
    showProofFeedback('Please select a watermarked proof image (PNG, JPG, or WebP).', true);
    return;
  }
  if (!file.type.startsWith('image/')) {
    showProofFeedback('Proof preview must be an image file (PNG, JPG, WebP).', true);
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    showProofFeedback('Proof image size exceeds the 20MB limit.', true);
    return;
  }

  adminProofUploadBtn.disabled = true;
  showProofFeedback('Uploading watermarked proof preview...', false);

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
    const objectPath = `${brief.clientUid || 'unclaimed'}/${brief.id}/proof_${Date.now()}_${safeName}`;
    await uploadPrivateFile(SUPABASE_BUCKETS.deliverables, objectPath, file);
    const storedPath = `${SUPABASE_BUCKETS.deliverables}/${objectPath}`;

    await addDeliverable({
      brief_id: brief.id,
      name: safeName,
      storage_path: storedPath,
      content_type: (file.type || 'image/png').slice(0, 120),
      size_bytes: file.size,
      is_preview: true,
      uploaded_by: currentUser.uid,
    });

    const setReady = Boolean(markReadyForReviewCheckbox?.checked);
    const nextStatus: BriefWorkflowStatus = setReady ? 'Ready for Review' : brief.status;

    const nextBriefData: Record<string, unknown> = {
      ...brief.rawBriefData,
      proofStoragePath: storedPath,
      proofApproved: false,
      lastUpdateSummary: setReady
        ? 'Studio uploaded a watermarked proof preview for your approval.'
        : 'Studio updated the watermarked proof preview.',
    };

    await updateBrief(brief.id, {
      ...(setReady ? { status: 'Ready for Review' } : {}),
      brief_data: nextBriefData as unknown as Json,
    });

    await emitClientNotification({
      briefId: brief.id,
      briefTitle: brief.title,
      clientUid: brief.clientUid,
      type: 'deliverable',
      status: nextStatus,
      title: 'Watermarked Proof Ready for Review',
      body: `Please review your watermarked proof for “${brief.title}” and approve it or request a revision.`,
    });

    if (adminProofImageInput) adminProofImageInput.value = '';
    showProofFeedback('Proof preview uploaded and client notified!', false);
  } catch (error) {
    console.error('Proof upload error:', error);
    showProofFeedback(describeSupabaseActionError(error, 'upload proof preview'), true);
  } finally {
    adminProofUploadBtn.disabled = false;
  }
});

// ============================================================================
// 10. REAL-TIME CLIENT-ADMIN CHAT
// ============================================================================
function mapSupabaseMessageAdmin(
  row: Tables<'messages'>,
  brief: AdminBrief
): BriefMessageRecord {
  const rawAttachments = Array.isArray(row.attachments) ? row.attachments : [];
  const firstAtt =
    rawAttachments.length > 0 && rawAttachments[0] && typeof rawAttachments[0] === 'object'
      ? (rawAttachments[0] as Record<string, unknown>)
      : null;

  const attachmentName =
    firstAtt && typeof firstAtt.name === 'string' && firstAtt.name.trim()
      ? firstAtt.name.trim()
      : '';
  const attachmentUrl =
    firstAtt && typeof firstAtt.url === 'string' && isValidExternalHttpsUrl(firstAtt.url)
      ? firstAtt.url.trim()
      : '';
  const attachmentStoragePath =
    firstAtt && typeof firstAtt.storagePath === 'string' ? firstAtt.storagePath.trim() : '';
  const attachmentBucket =
    firstAtt && typeof firstAtt.bucket === 'string' && firstAtt.bucket.trim()
      ? firstAtt.bucket.trim()
      : SUPABASE_BUCKETS.references;

  const kind: BriefMessageRecord['kind'] =
    row.kind === 'revision_request' ||
    row.kind === 'delivery_note' ||
    row.kind === 'status_update'
      ? row.kind
      : 'message';

  return {
    id: row.id,
    briefId: row.brief_id || brief.id,
    clientUid: brief.clientUid,
    senderUid: row.sender_id || '',
    senderName: row.sender_name || (row.sender_role === 'admin' ? 'Press Ready Art' : brief.clientName),
    senderRole: row.sender_role === 'admin' ? 'admin' : 'client',
    kind,
    text: extractMessageText(row as unknown as Record<string, unknown>) || row.content || '',
    attachmentName,
    attachmentUrl,
    attachmentStoragePath,
    attachmentBucket,
    createdAt: row.created_at || null,
  };
}

function subscribeBriefMessages(brief: AdminBrief): void {
  if (messagesUnsub) {
    messagesUnsub();
    messagesUnsub = null;
  }

  let initialMessagesSnapshotDone = false;
  const knownMessageIds = new Set<string>();
  messagesUnsub = subscribeMessages(brief.id, (rows) => {
    const messages = rows
      .map((row) => mapSupabaseMessageAdmin(row, brief))
      .sort((a, b) => toTimestampMillis(a.createdAt) - toTimestampMillis(b.createdAt));

    if (!initialMessagesSnapshotDone) {
      messages.forEach((m) => knownMessageIds.add(m.id));
      initialMessagesSnapshotDone = true;
    } else {
      messages.forEach((msg) => {
        if (!knownMessageIds.has(msg.id)) {
          knownMessageIds.add(msg.id);
          if (isIncomingChatMessage(msg as unknown as Record<string, unknown>, currentUser?.uid, 'admin')) {
            incomingMessageSound.evaluateAndPlay({
              eventId: msg.id,
              briefId: brief.id,
              preview: msg.text || msg.attachmentName,
              senderUid: msg.senderUid,
              senderRole: msg.senderRole,
              currentUserUid: currentUser?.uid,
              viewerRole: 'admin',
              createdAtMs: toTimestampMillis(msg.createdAt) || null,
            });
          }
        }
      });
    }

    rows.forEach((row) => {
      if (row.sender_role !== 'admin' && !row.admin_read_at && !markingAdminReadSet.has(row.id)) {
        markingAdminReadSet.add(row.id);
        void markMessageAdminRead(row.id).catch(() => {
          markingAdminReadSet.delete(row.id);
        });
      }
    });

    renderMessageHistory(messages);
  });
}

function renderMessageHistory(messages: BriefMessageRecord[]): void {
  if (!adminMessageHistory) return;
  adminMessageHistory.innerHTML = '';

  if (messages.length === 0) {
    const emptyP = document.createElement('p');
    emptyP.className = 'text-xs text-[#719280] italic text-center py-4';
    emptyP.textContent = 'No messages in this brief yet. Start the conversation below.';
    adminMessageHistory.appendChild(emptyP);
    return;
  }

  messages.forEach((m) => {
    const isAdmin = m.senderRole === 'admin';
    const isRevision = m.kind === 'revision_request';

    const msgWrap = document.createElement('div');
    msgWrap.className = `flex flex-col ${isAdmin ? 'items-end' : 'items-start'} max-w-full`;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'text-[10px] text-[#719280] mb-1 px-1';
    metaSpan.textContent = `${m.senderName} · ${formatRelativeOrDate(m.createdAt)}`;

    const bubble = document.createElement('div');
    if (isRevision) {
      bubble.className =
        'p-3 rounded-xl bg-[#fee2e2] border border-[#fecaca] text-[#991b1b] text-xs max-w-[85%]';
      const revHeader = document.createElement('div');
      revHeader.className = 'font-bold flex items-center gap-1.5 mb-1';
      revHeader.innerHTML = '<i class="fa-solid fa-rotate-left"></i><span>Client Revision Request</span>';
      const revBody = document.createElement('p');
      revBody.className = 'whitespace-pre-wrap';
      revBody.textContent = m.text;
      bubble.append(revHeader, revBody);
    } else if (isAdmin) {
      bubble.className =
        'p-3 rounded-xl bg-[#095d39] text-white text-xs max-w-[85%] rounded-br-none whitespace-pre-wrap';
      bubble.textContent = m.text;
    } else {
      bubble.className =
        'p-3 rounded-xl bg-white border border-[#d4e6dc] text-[#0f3325] text-xs max-w-[85%] rounded-bl-none whitespace-pre-wrap';
      bubble.textContent = m.text;
    }

    if (m.attachmentUrl || m.attachmentStoragePath) {
      const targetStorageOrUrl = m.attachmentStoragePath || m.attachmentUrl || '';
      const targetBucket = m.attachmentBucket || SUPABASE_BUCKETS.references;
      const attMeta = {
        name: m.attachmentName || 'Attachment',
        storagePath: m.attachmentStoragePath || '',
        downloadUrl: m.attachmentUrl || '',
        bucket: targetBucket,
        createdAt: m.createdAt,
      };

      const attWrap = document.createElement('div');
      attWrap.className = 'mt-2 space-y-1.5';

      if (isImageAttachment(m.attachmentName, targetStorageOrUrl)) {
        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className =
          'block rounded-lg overflow-hidden border border-[#cde3d7] bg-white cursor-pointer hover:opacity-95 transition-opacity';
        thumbBtn.title = `Preview ${attMeta.name}`;
        const thumbImg = document.createElement('img');
        thumbImg.alt = attMeta.name;
        thumbImg.loading = 'lazy';
        thumbImg.referrerPolicy = 'no-referrer';
        thumbImg.className = 'max-h-40 w-auto max-w-full object-contain';
        thumbBtn.appendChild(thumbImg);
        thumbBtn.addEventListener('click', () => {
          openAdminFilePreviewModal(attMeta, targetBucket);
        });

        void resolveAdminSignedUrl(targetStorageOrUrl, targetBucket)
          .then((signedUrl) => {
            if (signedUrl && isValidExternalHttpsUrl(signedUrl)) {
              thumbImg.src = signedUrl;
              attWrap.insertBefore(thumbBtn, attWrap.firstChild);
            }
          })
          .catch(() => {});
      }

      const actionsBar = document.createElement('div');
      actionsBar.className = 'flex flex-wrap items-center gap-1.5';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = isAdmin
        ? 'px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors'
        : 'px-2.5 py-1 rounded-md bg-[#f4fbf7] hover:bg-[#e6f7ee] border border-[#b9d7c7] text-[#095d39] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors';
      const iconEl = document.createElement('i');
      iconEl.className = 'fa-solid fa-eye text-[10px]';
      const labelEl = document.createElement('span');
      labelEl.className = 'truncate max-w-[160px]';
      labelEl.textContent = attMeta.name;
      viewBtn.append(iconEl, labelEl);
      viewBtn.addEventListener('click', () => {
        openAdminFilePreviewModal(attMeta, targetBucket);
      });

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = isAdmin
        ? 'px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors'
        : 'px-2 py-1 rounded-md bg-[#e6f7ee] hover:bg-[#d1fae5] text-[#095d39] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors';
      dlBtn.innerHTML = '<i class="fa-solid fa-download text-[10px]" aria-hidden="true"></i><span>Download</span>';
      dlBtn.addEventListener('click', async () => {
        try {
          dlBtn.disabled = true;
          await triggerAdminBlobDownload(targetStorageOrUrl, targetBucket, attMeta.name);
        } catch (err) {
          console.warn('Could not download chat attachment:', err);
        } finally {
          dlBtn.disabled = false;
        }
      });

      actionsBar.append(viewBtn, dlBtn);
      attWrap.appendChild(actionsBar);
      bubble.appendChild(attWrap);
    }

    msgWrap.append(metaSpan, bubble);
    adminMessageHistory.appendChild(msgWrap);
  });

  adminMessageHistory.scrollTop = adminMessageHistory.scrollHeight;
}

function showAdminMessageFeedback(msg: string, isError: boolean): void {
  if (!adminMessageError) return;
  if (!msg) {
    adminMessageError.textContent = '';
    adminMessageError.classList.add('hidden');
    return;
  }
  adminMessageError.textContent = msg;
  adminMessageError.className = isError
    ? 'text-xs font-medium text-[#dc2626]'
    : 'text-xs font-medium text-[#92400e]';
  adminMessageError.classList.remove('hidden');
}

adminMessageAttachment?.addEventListener('change', () => {
  const file = adminMessageAttachment.files?.[0];
  if (!file) {
    if (adminMessageAttachmentLabel) adminMessageAttachmentLabel.textContent = 'Attach';
    showAdminMessageFeedback('', false);
    return;
  }
  const check = validateClientUploadFile(file);
  if (!check.valid) {
    showAdminMessageFeedback(check.error, true);
    adminMessageAttachment.value = '';
    if (adminMessageAttachmentLabel) adminMessageAttachmentLabel.textContent = 'Attach';
    return;
  }
  showAdminMessageFeedback('', false);
  if (adminMessageAttachmentLabel) {
    adminMessageAttachmentLabel.textContent = file.name.slice(0, 24);
  }
});

adminMessageForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const brief = allBriefs.find((b) => b.id === selectedBriefId);
  const text = adminMessageInput?.value.trim() || '';
  const attachedFile = adminMessageAttachment?.files?.[0] || null;
  if (!brief || !currentUser || !isAuthorizedAdmin) return;
  if (!text && !attachedFile) {
    showAdminMessageFeedback('Please enter a message or attach a file before sending.', true);
    adminMessageInput?.focus();
    return;
  }

  if (attachedFile) {
    const check = validateClientUploadFile(attachedFile);
    if (!check.valid) {
      showAdminMessageFeedback(check.error, true);
      return;
    }
  }

  showAdminMessageFeedback('', false);
  if (adminSendMsgBtn) adminSendMsgBtn.disabled = true;

  let attachmentName = '';
  let attachmentWarning = '';
  const messageAttachments: Array<Record<string, unknown>> = [];

  if (attachedFile) {
    try {
      const safeName = attachedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
      const objectPath = `${brief.clientUid || 'unclaimed'}/${brief.id}/${Date.now()}_${safeName}`;
      await uploadPrivateFile(SUPABASE_BUCKETS.references, objectPath, attachedFile);
      const storedPath = `${SUPABASE_BUCKETS.references}/${objectPath}`;
      const contentType = (attachedFile.type || 'application/octet-stream').slice(0, 120);
      const sizeBytes = Math.min(52428800, Math.max(0, attachedFile.size || 0));

      attachmentName = attachedFile.name.slice(0, 200);
      messageAttachments.push({
        name: attachmentName,
        storagePath: storedPath,
        bucket: SUPABASE_BUCKETS.references,
        contentType,
        sizeBytes,
      });

      const existingRefs = Array.isArray(brief.rawBriefData?.referenceFiles)
        ? brief.rawBriefData.referenceFiles
        : [];
      const refEntry = {
        id: generateSafeId('file'),
        briefId: brief.id,
        clientUid: brief.clientUid,
        uploadedByUid: currentUser.uid,
        uploadedByRole: 'admin',
        category: 'reference',
        name: attachmentName,
        sizeBytes,
        contentType,
        storagePath: storedPath,
        bucket: SUPABASE_BUCKETS.references,
        createdAt: new Date().toISOString(),
      };
      const nextBriefData = {
        ...brief.rawBriefData,
        referenceFiles: [...existingRefs, refEntry],
      };
      await updateBrief(brief.id, {
        brief_data: nextBriefData as unknown as Json,
      });
      brief.rawBriefData = nextBriefData;
      const updatedRefs = parseReferenceFilesFromBriefDataAdmin(
        brief.id,
        brief.clientUid,
        nextBriefData
      );
      renderFilesList(clientReferenceFilesList, refFilesCount, updatedRefs, false);
    } catch (attachErr) {
      console.error('Admin chat attachment upload error:', attachErr);
      if (!text) {
        showAdminMessageFeedback(describeSupabaseActionError(attachErr, 'upload attachment'), true);
        if (adminSendMsgBtn) adminSendMsgBtn.disabled = false;
        return;
      }
      attachmentWarning = `Text sent, but attachment failed to upload: ${describeSupabaseActionError(
        attachErr,
        'upload attachment'
      )}`;
    }
  }

  const bodyText = (text || `Attached file: ${attachmentName || 'file'}`).slice(0, 2000);

  try {
    const createdMsg = await addMessage({
      brief_id: brief.id,
      sender_id: currentUser.uid,
      sender_name: (currentUser.displayName || 'Press Ready Art').slice(0, 120),
      sender_role: 'admin',
      kind: 'message',
      content: bodyText,
      attachments: messageAttachments as unknown as Json,
    });

    try {
      const latestRows = await listMessages(brief.id);
      const mapped = (latestRows.length ? latestRows : [createdMsg]).map((r) =>
        mapSupabaseMessageAdmin(r, brief)
      );
      renderMessageHistory(mapped);
    } catch (_syncErr) {
      renderMessageHistory([mapSupabaseMessageAdmin(createdMsg, brief)]);
    }

    if (adminMessageInput) adminMessageInput.value = '';
    if (adminMessageAttachment) adminMessageAttachment.value = '';
    if (adminMessageAttachmentLabel) adminMessageAttachmentLabel.textContent = 'Attach';
    showAdminMessageFeedback(attachmentWarning, false);

    // Non-blocking brief summary & notification updates so message send never triggers false errors
    try {
      const summaryText = `Studio: "${bodyText.slice(0, 110)}${bodyText.length > 110 ? '...' : ''}"`;
      const nextBriefData = {
        ...brief.rawBriefData,
        lastUpdateSummary: summaryText,
      };
      await updateBrief(brief.id, {
        brief_data: nextBriefData as unknown as Json,
      });
      brief.rawBriefData = nextBriefData;
    } catch (summaryErr) {
      console.warn('Admin message sent, summary update skipped:', summaryErr);
    }

    try {
      await emitClientNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        type: messageAttachments.length > 0 ? 'file_upload' : 'message',
        status: brief.status,
        title: brief.orderNumber,
        body: bodyText.slice(0, 140),
      });
    } catch (notifErr) {
      console.warn('Admin message sent, notification warning:', notifErr);
    }
    void markAdminBriefMessageNotificationsRead(brief.id);
  } catch (err) {
    console.error('Failed to send admin message:', err);
    showAdminMessageFeedback(describeSupabaseActionError(err, 'send message'), true);
  } finally {
    if (adminSendMsgBtn) adminSendMsgBtn.disabled = false;
  }
});

// ============================================================================
// 11. CLIENT REVIEW RETRIEVAL
// ============================================================================
function renderBriefReviewFromData(brief: AdminBrief): void {
  const rawRev = brief.rawBriefData?.review;
  if (rawRev && typeof rawRev === 'object' && !Array.isArray(rawRev)) {
    const d = rawRev as Record<string, unknown>;
    const rev: BriefReviewRecord = {
      id: typeof d.id === 'string' && d.id ? d.id : brief.id,
      rating: typeof d.rating === 'number' ? d.rating : 5,
      headline: typeof d.headline === 'string' ? d.headline : '',
      comment: typeof d.comment === 'string' ? d.comment : '',
      createdAt: (d.createdAt as PortalTimestamp) || null,
    };
    renderReview(rev);
  } else {
    clientReviewSection?.classList.add('hidden');
  }
}

function renderReview(rev: BriefReviewRecord): void {
  if (!clientReviewSection) return;
  clientReviewSection.classList.remove('hidden');

  if (reviewStarsWrap) {
    reviewStarsWrap.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
      const star = document.createElement('i');
      star.className = `fa-solid fa-star text-xs ${i <= rev.rating ? 'text-amber-500' : 'text-gray-300'}`;
      reviewStarsWrap.appendChild(star);
    }
    const score = document.createElement('span');
    score.className = 'ml-1.5 text-xs font-bold text-[#0f3325]';
    score.textContent = `${rev.rating} / 5`;
    reviewStarsWrap.appendChild(score);
  }

  if (reviewHeadlineText) {
    reviewHeadlineText.textContent = rev.headline || 'Client Rating';
  }
  if (reviewCommentText) {
    reviewCommentText.textContent = rev.comment;
  }
  if (reviewDateText) {
    reviewDateText.textContent = `Submitted ${formatRelativeOrDate(rev.createdAt)}`;
  }
}

// ============================================================================
// 12. FILTER & SEARCH CONTROLS EVENT WIRING
// ============================================================================
document.querySelectorAll<HTMLButtonElement>('.admin-filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.admin-filter-btn').forEach((b) => {
      b.classList.remove('bg-[#095d39]', 'text-white', 'font-semibold');
      b.classList.add('text-[#3d5a4c]', 'font-medium');
    });
    btn.classList.add('bg-[#095d39]', 'text-white', 'font-semibold');
    btn.classList.remove('text-[#3d5a4c]', 'font-medium');

    currentFilter = btn.dataset.filter || 'all';
    renderBriefsList();
  });
});

adminSearchInput?.addEventListener('input', () => {
  searchQuery = adminSearchInput.value;
  renderBriefsList();
});

adminSortSelect?.addEventListener('change', () => {
  currentSort = (adminSortSelect.value as 'newest' | 'oldest' | 'updated') || 'newest';
  renderBriefsList();
});
