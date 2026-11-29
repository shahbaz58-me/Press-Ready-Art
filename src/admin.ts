import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  writeBatch,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import {
  applyTurnaroundBadgeElement,
  isActiveTurnaroundOrderStatus,
  refreshLiveTurnaroundTimers,
  resolveBriefOrderNumber,
  resolveBriefDeliveryTime,
  resolveBriefNumberOfRevisions,
  type ArtworkComplexityLevel,
} from './briefFormShared';
import {
  describeFirebaseActionError,
  extractMessageText,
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
  type BriefWorkflowStatus,
  type NotificationRecord,
  type NotificationType,
} from './notificationService';
import { incomingMessageSound } from './notificationSound';

// ============================================================================
// 1. FIREBASE INITIALIZATION (SINGLE SOURCE OF TRUTH)
// ============================================================================
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
incomingMessageSound.bindAutoplayUnlock();

const ADMIN_EMAIL = 'txrespect6@gmail.com';

function generateSafeId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).substring(2, 10);
  return `${prefix}_${ts}_${rnd}`;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function formatRelativeOrDate(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  const date = ts.toDate ? ts.toDate() : new Date();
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
  paymentVerifiedAt?: Timestamp | null;
  paymentVerifiedBy?: string;
  proofApproved?: boolean;
  proofApprovedAt?: Timestamp | null;
  proofImageUrl?: string;
  revisionFeedback?: string;
  createdAt: Timestamp | null;
  startedAt?: Timestamp | null;
  updatedAt: Timestamp | null;
  clientDeletedAt?: Timestamp | null;
}

export interface BriefFileRecord {
  id: string;
  briefId: string;
  clientUid: string;
  uploadedByUid: string;
  uploadedByRole: 'client' | 'admin';
  category: 'reference' | 'deliverable';
  name: string;
  sizeBytes: number;
  contentType: string;
  downloadUrl: string;
  storagePath: string;
  createdAt: Timestamp | null;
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
  createdAt: Timestamp | null;
}

export interface BriefReviewRecord {
  id: string;
  rating: number;
  headline?: string;
  comment: string;
  createdAt: Timestamp | null;
}

// ============================================================================
// 3. APPLICATION STATE
// ============================================================================
let currentUser: User | null = null;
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
let filesUnsub: Unsubscribe | null = null;
let messagesUnsub: Unsubscribe | null = null;
let reviewUnsub: Unsubscribe | null = null;
let adminNotificationsUnsub: Unsubscribe | null = null;
let latestAdminMessageNotifications: NotificationRecord[] = [];

// ============================================================================
// 4. DOM ELEMENTS
// ============================================================================
const adminNotifSlot = document.getElementById('adminNotifSlot');
const adminAuthControls = document.getElementById('adminAuthControls');
const viewUnauthenticated = document.getElementById('viewUnauthenticated');
const viewUnauthorized = document.getElementById('viewUnauthorized');
const viewDashboard = document.getElementById('viewDashboard');
const adminLoginBtn = document.getElementById('adminLoginBtn');
const switchAccountBtn = document.getElementById('switchAccountBtn');
const unauthEmailSpan = document.getElementById('unauthEmailSpan');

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

// ============================================================================
// 5. AUTHENTICATION & ACCESS CONTROL
// ============================================================================
async function checkAdminStatus(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email === ADMIN_EMAIL) return true;
  try {
    const tokenResult = await user.getIdTokenResult();
    return Boolean(tokenResult.claims.admin);
  } catch {
    return false;
  }
}

function renderAuthHeader(user: User | null, isAdmin: boolean): void {
  if (!adminAuthControls) return;
  adminAuthControls.innerHTML = '';

  if (!user) {
    const loginBtn = document.createElement('button');
    loginBtn.type = 'button';
    loginBtn.className =
      'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#095d39] hover:bg-[#07472b] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer';
    loginBtn.innerHTML = '<i class="fa-brands fa-google text-xs"></i><span>Admin Sign In</span>';
    loginBtn.addEventListener('click', () => void handleGoogleSignIn());
    adminAuthControls.appendChild(loginBtn);
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'flex items-center gap-2.5';

  const avatar = document.createElement('span');
  avatar.className =
    'w-7 h-7 rounded-full bg-[#e6f7ee] border border-[#a7dfc0] text-[#095d39] text-xs font-bold flex items-center justify-center shrink-0';
  avatar.textContent = (user.email?.charAt(0) || 'A').toUpperCase();

  const emailText = document.createElement('span');
  emailText.className = 'text-xs font-semibold text-[#0f3325] hidden sm:inline max-w-[160px] truncate';
  emailText.textContent = user.email || 'Admin';

  const signOutBtn = document.createElement('button');
  signOutBtn.type = 'button';
  signOutBtn.className =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#d4e6dc] hover:bg-[#fee2e2] hover:text-[#991b1b] hover:border-[#fca5a5] text-xs text-[#567365] transition-colors cursor-pointer';
  signOutBtn.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket text-xs"></i><span class="hidden sm:inline">Sign Out</span>';
  signOutBtn.addEventListener('click', () => void handleSignOut());

  wrapper.append(avatar, emailText, signOutBtn);
  adminAuthControls.appendChild(wrapper);
}

async function handleGoogleSignIn(): Promise<void> {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    console.error('Admin Google sign-in failed:', error);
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
  const unreadForBrief = latestAdminMessageNotifications.filter(
    (item) => item.briefId === briefId && item.read !== true
  );
  if (!unreadForBrief.length) return;
  try {
    const batch = writeBatch(db);
    unreadForBrief.forEach((item) => {
      batch.update(doc(db, 'notifications', item.id), { read: true });
    });
    await batch.commit();
  } catch (err) {
    console.warn('Could not mark admin message notifications read:', err);
  }
}

function initAdminNotifications(user: User): void {
  cleanupAdminNotifications();
  if (!adminNotifSlot) return;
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
    const unread = latestAdminMessageNotifications.filter((item) => item.read !== true);
    if (!unread.length) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((item) => {
        batch.update(doc(db, 'notifications', item.id), { read: true });
      });
      await batch.commit();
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
  const adminNotifQuery = query(
    collection(db, 'notifications'),
    where('recipientRole', '==', 'admin')
  );

  adminNotificationsUnsub = onSnapshot(
    adminNotifQuery,
    (snapshot) => {
      const items: NotificationRecord[] = snapshot.docs
        .map((item) => ({ id: item.id, ...(item.data() as Omit<NotificationRecord, 'id'>) }))
        .filter((item) => isIncomingMessageNotification(item, user.uid, 'admin'))
        .sort((a, b) => {
          const aTime = a.createdAt?.toMillis?.() || 0;
          const bTime = b.createdAt?.toMillis?.() || 0;
          return bTime - aTime;
        });

      latestAdminMessageNotifications = items;

      if (!initialNotifSnapshotDone) {
        snapshot.docs.forEach((d) => knownNotifIds.add(d.id));
        initialNotifSnapshotDone = true;
      } else {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !knownNotifIds.has(change.doc.id)) {
            knownNotifIds.add(change.doc.id);
            const data = change.doc.data() as Omit<NotificationRecord, 'id'>;
            if (isIncomingMessageNotification(data, user.uid, 'admin') && data.read !== true) {
              incomingMessageSound.evaluateAndPlay({
                eventId: change.doc.id,
                briefId: String(data.briefId || ''),
                preview: String(data.body || ''),
                senderUid: String(data.actorUid || ''),
                senderRole: String(data.actorRole || ''),
                currentUserUid: user.uid,
                viewerRole: 'admin',
                createdAtMs: data.createdAt?.toMillis?.() ?? null,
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
            void updateDoc(doc(db, 'notifications', item.id), { read: true }).catch((err) => {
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
  if (filesUnsub) {
    filesUnsub();
    filesUnsub = null;
  }
  if (messagesUnsub) {
    messagesUnsub();
    messagesUnsub = null;
  }
  if (reviewUnsub) {
    reviewUnsub();
    reviewUnsub = null;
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
  cleanupAdminNotifications();
  await signOut(auth);
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  isAuthorizedAdmin = await checkAdminStatus(user);

  renderAuthHeader(user, isAuthorizedAdmin);

  if (!user) {
    viewUnauthenticated?.classList.remove('hidden');
    viewUnauthorized?.classList.add('hidden');
    viewDashboard?.classList.add('hidden');
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    unsubscribeAdminBriefResources();
    selectedBriefId = null;
    isAdminStatusFormDirty = false;
    serverConfirmedAdminUpdatedAtMs.clear();
    cleanupAdminNotifications();
  } else if (!isAuthorizedAdmin) {
    viewUnauthenticated?.classList.add('hidden');
    viewUnauthorized?.classList.remove('hidden');
    viewDashboard?.classList.add('hidden');
    if (unauthEmailSpan) {
      unauthEmailSpan.textContent = user.email || 'Unknown';
    }
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    unsubscribeAdminBriefResources();
    selectedBriefId = null;
    isAdminStatusFormDirty = false;
    serverConfirmedAdminUpdatedAtMs.clear();
    cleanupAdminNotifications();
  } else {
    viewUnauthenticated?.classList.add('hidden');
    viewUnauthorized?.classList.add('hidden');
    viewDashboard?.classList.remove('hidden');
    initAdminDataSync();
    initAdminNotifications(user);
  }
});

adminLoginBtn?.addEventListener('click', () => void handleGoogleSignIn());
switchAccountBtn?.addEventListener('click', () => void handleGoogleSignIn());

// ============================================================================
// 6. FIRESTORE REAL-TIME BRIEF SYNCHRONIZATION
// ============================================================================
function initAdminDataSync(): void {
  if (briefsUnsub) {
    briefsUnsub();
    briefsUnsub = null;
  }
  serverConfirmedAdminUpdatedAtMs.clear();

  const briefsCol = collection(db, 'briefs');
  // Admin rules permit unrestricted listing of briefs
  briefsUnsub = onSnapshot(
    briefsCol,
    (snapshot) => {
      const prevMap = new Map(allBriefs.map((b) => [b.id, b]));
      const records: AdminBrief[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const updatedAtTs = (d.updatedAt as Timestamp | null) || null;
        const updatedAtMs =
          updatedAtTs && typeof updatedAtTs.toMillis === 'function' ? updatedAtTs.toMillis() : 0;

        if (!snapshot.metadata.fromCache && updatedAtMs > 0) {
          serverConfirmedAdminUpdatedAtMs.set(docSnap.id, updatedAtMs);
        } else if (snapshot.metadata.fromCache) {
          const lastServerMs = serverConfirmedAdminUpdatedAtMs.get(docSnap.id);
          const existingRecord = prevMap.get(docSnap.id);
          if (lastServerMs && updatedAtMs < lastServerMs && existingRecord) {
            records.push(existingRecord);
            return;
          }
        }

        const quoteInfo = resolveQuotedPrice(d);
        records.push({
          id: docSnap.id,
          orderNumber: resolveBriefOrderNumber(docSnap.id, d),
          clientUid: typeof d.clientUid === 'string' ? d.clientUid : '',
          clientName: typeof d.clientName === 'string' && d.clientName ? d.clientName : 'Client',
          clientEmail: typeof d.clientEmail === 'string' ? d.clientEmail : '',
          title: typeof d.title === 'string' && d.title ? d.title : 'Untitled Brief',
          description: typeof d.description === 'string' ? d.description : '',
          serviceCategory:
            typeof d.serviceCategory === 'string' && d.serviceCategory
              ? d.serviceCategory
              : 'General Artwork',
          printMethod: typeof d.printMethod === 'string' ? d.printMethod : '',
          specs: typeof d.specs === 'string' ? d.specs : '',
          numberOfItems: typeof d.numberOfItems === 'number' ? d.numberOfItems : null,
          artworkComplexity: (typeof d.artworkComplexity === 'string'
            ? d.artworkComplexity
            : '') as ArtworkComplexityLevel | '',
          deliveryTime: resolveBriefDeliveryTime(d),
          numberOfRevisions: resolveBriefNumberOfRevisions(d),
          quotedPriceAmount: quoteInfo.amount,
          quotedPriceFormatted: quoteInfo.formatted,
          currency: quoteInfo.currency,
          paymentLink: typeof d.paymentLink === 'string' ? d.paymentLink.trim() : '',
          status: normalizeWorkflowStatus(d.status),
          lastUpdateSummary: typeof d.lastUpdateSummary === 'string' ? d.lastUpdateSummary : '',
          paid: isOrderPaymentVerified(d),
          paymentVerified: d.paymentVerified === true,
          paymentStatus: typeof d.paymentStatus === 'string' ? d.paymentStatus : '',
          paymentVerifiedAt: (d.paymentVerifiedAt as Timestamp | null) || null,
          paymentVerifiedBy: typeof d.paymentVerifiedBy === 'string' ? d.paymentVerifiedBy : '',
          proofApproved: typeof d.proofApproved === 'boolean' ? d.proofApproved : false,
          proofApprovedAt: (d.proofApprovedAt as Timestamp | null) || null,
          proofImageUrl:
            typeof d.proofUrl === 'string' && d.proofUrl.trim()
              ? d.proofUrl.trim()
              : typeof d.proofImageUrl === 'string'
              ? d.proofImageUrl.trim()
              : '',
          revisionFeedback:
            typeof d.revisionNote === 'string' && d.revisionNote.trim()
              ? d.revisionNote.trim()
              : typeof d.revisionFeedback === 'string'
              ? d.revisionFeedback.trim()
              : '',
          createdAt: (d.createdAt as Timestamp | null) || null,
          startedAt: (d.startedAt as Timestamp | null) || null,
          updatedAt: updatedAtTs,
          clientDeletedAt: (d.clientDeletedAt as Timestamp | null) || null,
        });
      });

      allBriefs = records;
      updateKpisAndFilters();
      renderBriefsList();

      // If the currently selected brief was updated, re-render workbench without tearing down sub-listeners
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
      const ta = a.createdAt?.toMillis() || 0;
      const tb = b.createdAt?.toMillis() || 0;
      return tb - ta;
    }
    if (currentSort === 'oldest') {
      const ta = a.createdAt?.toMillis() || 0;
      const tb = b.createdAt?.toMillis() || 0;
      return ta - tb;
    }
    if (currentSort === 'updated') {
      const ta = a.updatedAt?.toMillis() || 0;
      const tb = b.updatedAt?.toMillis() || 0;
      return tb - ta;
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
      const startMs = anchorTs?.toMillis ? anchorTs.toMillis() : Date.now();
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
      const startMs = anchorTs?.toMillis ? anchorTs.toMillis() : Date.now();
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
    if (brief.proofImageUrl && brief.proofImageUrl.startsWith('https://')) {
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

  // Attach subcollection listeners ONLY when switching to a different brief
  if (isBriefSwitch) {
    subscribedAdminBriefId = brief.id;
    subscribeBriefFiles(brief);
    subscribeBriefMessages(brief);
    subscribeBriefReview(brief);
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

  // Validate payment link rules cleanly while keeping Order Status and Payment Status separate
  if (targetPaid) {
    // Once payment is manually verified, clear external Pay Now link so client card disappears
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
    const batch = writeBatch(db);
    const briefRef = doc(db, 'briefs', brief.id);
    const nextPaymentStatus = targetPaid
      ? 'verified'
      : targetStatus === 'Payment Pending' || Boolean(targetPaymentLink)
      ? 'pending'
      : 'none';

    const updatePayload: Record<string, unknown> = {
      status: targetStatus,
      orderNumber: targetOrderNo,
      lastUpdateSummary: summary,
      paid: targetPaid,
      paymentVerified: targetPaid,
      paymentStatus: nextPaymentStatus,
      proofImageUrl: targetProofUrl,
      paymentLink: targetPaymentLink,
      updatedAt: serverTimestamp(),
    };

    if (targetPaid && !brief.paid) {
      updatePayload.paymentVerifiedAt = serverTimestamp();
      updatePayload.paymentVerifiedBy = (currentUser.email || currentUser.uid).slice(0, 180);
    }

    if (targetStatus === 'Ready for Review' || targetStatus === 'Revision') {
      updatePayload.proofApproved = false;
    }

    if (targetStatus === 'Order In Progress' && !brief.startedAt) {
      updatePayload.startedAt = serverTimestamp();
    }

    if (targetDeliveryTime) {
      updatePayload.deliveryTime = targetDeliveryTime;
    }
    if (targetRevisions) {
      updatePayload.numberOfRevisions = targetRevisions;
    }

    batch.update(briefRef, updatePayload);

    // Trigger email notification by queueing job in /mail if status is Quote Ready, Files Delivered, or Payment Pending
    if (targetStatus === 'Quote Ready' || targetStatus === 'Files Delivered' || targetStatus === 'Payment Pending') {
      const mailId = generateSafeId('mail');
      const mailPayload: Record<string, unknown> = {
        briefId: brief.id,
        to: brief.clientEmail,
        message: {
          subject: `Press Ready Art Update: ${targetStatus} — ${brief.title}`,
          text: `Hello ${brief.clientName},\n\nYour project brief "${brief.title}" (${brief.orderNumber}) status has been updated to "${targetStatus}".\n\nStudio Note: ${summary}\n\nPlease visit your Client Portal to view details and proceed.\n\nBest regards,\nPress Ready Art Studio`,
          html: `<p>Hello <strong>${brief.clientName}</strong>,</p><p>Your project brief <strong>"${brief.title}"</strong> (<code>${brief.orderNumber}</code>) status has been updated to <strong>${targetStatus}</strong>.</p><p><em>${summary}</em></p><p>Please log in to your <a href="brief.html?brief=${brief.id}">Client Portal</a> to view details.</p><p>Best regards,<br>Press Ready Art Studio</p>`,
        },
        createdAt: serverTimestamp(),
      };
      if (targetStatus === 'Payment Pending' && targetPaymentLink) {
        mailPayload.paymentLink = targetPaymentLink;
      }
      batch.set(doc(db, 'mail', mailId), mailPayload);
    }

    await batch.commit();
    isAdminStatusFormDirty = false;
    await getDocFromServer(briefRef).catch(() => null);

    // Emit Real-Time Notification to Client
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
    showFeedback(describeFirebaseActionError(error, 'update brief status'), true);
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
    const briefRef = doc(db, 'briefs', brief.id);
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

    const verifyPayload: Record<string, unknown> = {
      status: nextStatus,
      paymentLink: '',
      paid: true,
      paymentVerified: true,
      paymentStatus: 'verified',
      paymentVerifiedAt: serverTimestamp(),
      paymentVerifiedBy: (currentUser.email || currentUser.uid).slice(0, 180),
      lastUpdateSummary: summary,
      updatedAt: serverTimestamp(),
    };
    if (!brief.startedAt && nextStatus === 'Order In Progress') {
      verifyPayload.startedAt = serverTimestamp();
    }

    await updateDoc(briefRef, verifyPayload);
    isAdminStatusFormDirty = false;
    await getDocFromServer(briefRef).catch(() => null);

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
    showFeedback(describeFirebaseActionError(error, 'verify payment'), true);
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

// Notification Helper
async function emitClientNotification(params: {
  briefId: string;
  briefTitle: string;
  clientUid: string;
  type: NotificationType;
  status: BriefWorkflowStatus;
  title: string;
  body: string;
}): Promise<void> {
  if (!currentUser || !params.clientUid) return;
  const notifId = generateSafeId('notif');
  await setDoc(doc(db, 'notifications', notifId), {
    briefId: params.briefId,
    briefTitle: params.briefTitle.slice(0, 160),
    clientUid: params.clientUid,
    actorUid: currentUser.uid,
    actorName: (currentUser.displayName || 'Press Ready Art').slice(0, 120),
    actorRole: 'admin',
    recipientRole: 'client',
    recipientUid: params.clientUid,
    type: params.type,
    status: params.status,
    title: params.title.slice(0, 180),
    body: params.body.slice(0, 500),
    read: false,
    link: `brief.html?brief=${params.briefId}`,
    createdAt: serverTimestamp(),
  });
}

// ============================================================================
// 9. FILES & DELIVERABLES REAL-TIME SYNC
// ============================================================================
function subscribeBriefFiles(brief: AdminBrief): void {
  if (filesUnsub) {
    filesUnsub();
    filesUnsub = null;
  }

  const filesCol = collection(db, 'briefs', brief.id, 'files');
  filesUnsub = onSnapshot(
    filesCol,
    (snapshot) => {
      const referenceFiles: BriefFileRecord[] = [];
      const deliverableFiles: BriefFileRecord[] = [];

      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const item: BriefFileRecord = {
          id: docSnap.id,
          briefId: brief.id,
          clientUid: d.clientUid,
          uploadedByUid: d.uploadedByUid,
          uploadedByRole: d.uploadedByRole || 'client',
          category: d.category || 'reference',
          name: d.name || 'File',
          sizeBytes: d.sizeBytes || 0,
          contentType: d.contentType || '',
          downloadUrl: d.downloadUrl || '',
          storagePath: d.storagePath || '',
          createdAt: d.createdAt || null,
        };
        if (item.category === 'deliverable') {
          deliverableFiles.push(item);
        } else {
          referenceFiles.push(item);
        }
      });

      renderFilesList(clientReferenceFilesList, refFilesCount, referenceFiles, false);
      renderFilesList(studioDeliverablesList, delivFilesCount, deliverableFiles, true);
    },
    (err) => {
      console.error('Error fetching files:', err);
    }
  );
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

  files.forEach((f) => {
    const row = document.createElement('div');
    row.className =
      'p-2.5 rounded-lg border border-[#d4e6dc] bg-[#fcfdfc] flex items-center justify-between gap-2';

    const infoDiv = document.createElement('div');
    infoDiv.className = 'flex items-center gap-2 truncate';

    const icon = document.createElement('i');
    icon.className = isDeliverable
      ? 'fa-solid fa-box-open text-xs text-[#095d39]'
      : 'fa-regular fa-file text-xs text-[#567365]';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'font-semibold text-[#0f3325] truncate max-w-[180px] sm:max-w-[240px]';
    nameSpan.textContent = f.name;

    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'text-[11px] text-[#719280] font-mono shrink-0';
    sizeSpan.textContent = formatBytes(f.sizeBytes);

    infoDiv.append(icon, nameSpan, sizeSpan);

    const downloadLink = document.createElement('a');
    downloadLink.href = f.downloadUrl;
    downloadLink.target = '_blank';
    downloadLink.rel = 'noopener noreferrer';
    downloadLink.className =
      'px-2 py-1 rounded bg-[#e6f7ee] hover:bg-[#d1fae5] text-[#095d39] text-[11px] font-semibold transition-colors shrink-0';
    downloadLink.innerHTML = '<i class="fa-solid fa-download mr-1"></i>Download';

    row.append(infoDiv, downloadLink);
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
  showDeliverableFeedback('Uploading deliverable to Firebase Storage...', false);

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
    const storagePath = `briefs/${brief.clientUid || 'unclaimed'}/${brief.id}/deliverables/${safeName}`;
    const fileRef = storageRef(storage, storagePath);

    await uploadBytes(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    const downloadUrl = await getDownloadURL(fileRef);

    const fileId = generateSafeId('deliv');
    await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
      briefId: brief.id,
      clientUid: brief.clientUid,
      uploadedByUid: currentUser.uid,
      uploadedByRole: 'admin',
      category: 'deliverable',
      name: safeName,
      sizeBytes: file.size,
      contentType: (file.type || 'application/octet-stream').slice(0, 120),
      downloadUrl,
      storagePath,
      createdAt: serverTimestamp(),
    });

    // Auto-update status to Delivered if checked
    const autoDeliver = markDeliveredCheckbox?.checked;
    if (autoDeliver) {
      await updateDoc(doc(db, 'briefs', brief.id), {
        status: 'Order Delivered',
        lastUpdateSummary: `Studio delivered print file: ${safeName}`,
        updatedAt: serverTimestamp(),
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
    showDeliverableFeedback(describeFirebaseActionError(error, 'upload deliverable'), true);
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
    // Stored under /deliverables/proof_* so it satisfies storage.rules without extra rule deployment
    const storagePath = `briefs/${brief.clientUid || 'unclaimed'}/${brief.id}/deliverables/proof_${Date.now()}_${safeName}`;
    const fileRef = storageRef(storage, storagePath);

    await uploadBytes(fileRef, file, {
      contentType: file.type || 'image/png',
    });

    const downloadUrl = await getDownloadURL(fileRef);
    const setReady = Boolean(markReadyForReviewCheckbox?.checked);
    const nextStatus: BriefWorkflowStatus = setReady ? 'Ready for Review' : brief.status;

    const updateData: Record<string, unknown> = {
      proofImageUrl: downloadUrl,
      proofApproved: false,
      lastUpdateSummary: setReady
        ? 'Studio uploaded a watermarked proof preview for your approval.'
        : 'Studio updated the watermarked proof preview.',
      updatedAt: serverTimestamp(),
    };
    if (setReady) {
      updateData.status = 'Ready for Review';
    }

    await updateDoc(doc(db, 'briefs', brief.id), updateData);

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
    showProofFeedback(describeFirebaseActionError(error, 'upload proof preview'), true);
  } finally {
    adminProofUploadBtn.disabled = false;
  }
});

// ============================================================================
// 10. REAL-TIME CLIENT-ADMIN CHAT
// ============================================================================
function subscribeBriefMessages(brief: AdminBrief): void {
  if (messagesUnsub) {
    messagesUnsub();
    messagesUnsub = null;
  }

  let initialMessagesSnapshotDone = false;
  const knownMessageIds = new Set<string>();
  const msgsCol = collection(db, 'briefs', brief.id, 'messages');
  messagesUnsub = onSnapshot(
    msgsCol,
    (snapshot) => {
      if (!initialMessagesSnapshotDone) {
        snapshot.docs.forEach((d) => knownMessageIds.add(d.id));
        initialMessagesSnapshotDone = true;
      } else {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !knownMessageIds.has(change.doc.id)) {
            knownMessageIds.add(change.doc.id);
            const d = change.doc.data() as Record<string, unknown>;
            if (isIncomingChatMessage(d, currentUser?.uid, 'admin')) {
              incomingMessageSound.evaluateAndPlay({
                eventId: change.doc.id,
                briefId: brief.id,
                preview: extractMessageText(d) || String(d.attachmentName || ''),
                senderUid: String(d.senderUid || ''),
                senderRole: String(d.senderRole || ''),
                currentUserUid: currentUser?.uid,
                viewerRole: 'admin',
                createdAtMs:
                  typeof (d.createdAt as Timestamp | null)?.toMillis === 'function'
                    ? (d.createdAt as Timestamp).toMillis()
                    : null,
              });
            }
          }
        });
      }

      const messages: BriefMessageRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        messages.push({
          id: docSnap.id,
          briefId: brief.id,
          clientUid: String(d.clientUid || brief.clientUid),
          senderUid: String(d.senderUid || ''),
          senderName: String(d.senderName || 'Sender'),
          senderRole: d.senderRole === 'admin' ? 'admin' : 'client',
          kind:
            d.kind === 'revision_request' ||
            d.kind === 'delivery_note' ||
            d.kind === 'status_update'
              ? d.kind
              : 'message',
          text: extractMessageText(d),
          attachmentName: String(d.attachmentName || ''),
          attachmentUrl: String(d.attachmentUrl || ''),
          createdAt: (d.createdAt as Timestamp | null) || null,
        });
      });

      // Sort chronological
      messages.sort((a, b) => {
        const ta = a.createdAt?.toMillis() || 0;
        const tb = b.createdAt?.toMillis() || 0;
        return ta - tb;
      });

      renderMessageHistory(messages);
    },
    (err) => {
      console.error('Messages sync error:', err);
    }
  );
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

    if (m.attachmentUrl) {
      const attA = document.createElement('a');
      attA.href = m.attachmentUrl;
      attA.target = '_blank';
      attA.rel = 'noopener noreferrer';
      attA.className = 'mt-2 inline-flex items-center gap-1.5 text-[11px] underline font-semibold';
      const iconEl = document.createElement('i');
      iconEl.className = 'fa-solid fa-paperclip';
      const labelEl = document.createElement('span');
      labelEl.textContent = m.attachmentName || 'Attachment';
      attA.append(iconEl, labelEl);
      bubble.appendChild(attA);
    }

    msgWrap.append(metaSpan, bubble);
    adminMessageHistory.appendChild(msgWrap);
  });

  // Auto-scroll to bottom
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
  let attachmentUrl = '';
  let attachmentWarning = '';

  if (attachedFile) {
    try {
      const safeName = attachedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
      const storagePath = `briefs/${brief.clientUid || 'unclaimed'}/${brief.id}/reference/${Date.now()}_${safeName}`;
      const fileRef = storageRef(storage, storagePath);
      await uploadBytes(fileRef, attachedFile, {
        contentType: attachedFile.type || 'application/octet-stream',
      });
      const downloadUrl = await getDownloadURL(fileRef);

      attachmentName = attachedFile.name.slice(0, 200);
      attachmentUrl = downloadUrl.slice(0, 2000);

      const fileId = generateSafeId('file');
      await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        uploadedByUid: currentUser.uid,
        uploadedByRole: 'admin',
        category: 'reference',
        name: attachmentName,
        sizeBytes: Math.min(52428800, Math.max(0, attachedFile.size || 0)),
        contentType: (attachedFile.type || 'application/octet-stream').slice(0, 120),
        downloadUrl: attachmentUrl,
        storagePath: storagePath.slice(0, 500),
        createdAt: serverTimestamp(),
      });
    } catch (attachErr) {
      console.error('Admin chat attachment upload error:', attachErr);
      if (!text) {
        showAdminMessageFeedback(describeFirebaseActionError(attachErr, 'upload attachment'), true);
        if (adminSendMsgBtn) adminSendMsgBtn.disabled = false;
        return;
      }
      attachmentWarning = `Text sent, but attachment failed to upload: ${describeFirebaseActionError(
        attachErr,
        'upload attachment'
      )}`;
    }
  }

  const bodyText = (text || `Attached file: ${attachmentName || 'file'}`).slice(0, 2000);

  try {
    const msgId = generateSafeId('msg');
    await setDoc(doc(db, 'briefs', brief.id, 'messages', msgId), {
      briefId: brief.id,
      clientUid: brief.clientUid,
      senderUid: currentUser.uid,
      senderName: (currentUser.displayName || 'Press Ready Art').slice(0, 120),
      senderRole: 'admin',
      kind: 'message',
      text: bodyText,
      attachmentName,
      attachmentUrl,
      createdAt: serverTimestamp(),
    });

    if (adminMessageInput) adminMessageInput.value = '';
    if (adminMessageAttachment) adminMessageAttachment.value = '';
    if (adminMessageAttachmentLabel) adminMessageAttachmentLabel.textContent = 'Attach';
    showAdminMessageFeedback(attachmentWarning, false);

    // Non-blocking brief summary & notification updates so message send never triggers false errors
    try {
      await updateDoc(doc(db, 'briefs', brief.id), {
        lastUpdateSummary: `Studio: "${bodyText.slice(0, 110)}${bodyText.length > 110 ? '...' : ''}"`,
        updatedAt: serverTimestamp(),
      });
    } catch (summaryErr) {
      console.warn('Admin message sent, summary update skipped:', summaryErr);
    }

    try {
      await emitClientNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        type: attachmentUrl ? 'file_upload' : 'message',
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
    showAdminMessageFeedback(describeFirebaseActionError(err, 'send message'), true);
  } finally {
    if (adminSendMsgBtn) adminSendMsgBtn.disabled = false;
  }
});

// ============================================================================
// 11. CLIENT REVIEW RETRIEVAL
// ============================================================================
function subscribeBriefReview(brief: AdminBrief): void {
  if (reviewUnsub) {
    reviewUnsub();
    reviewUnsub = null;
  }

  const reviewsCol = collection(db, 'briefs', brief.id, 'reviews');
  reviewUnsub = onSnapshot(
    reviewsCol,
    (snapshot) => {
      if (!snapshot.empty) {
        const d = snapshot.docs[0].data();
        const rev: BriefReviewRecord = {
          id: snapshot.docs[0].id,
          rating: typeof d.rating === 'number' ? d.rating : 5,
          headline: d.headline || '',
          comment: d.comment || '',
          createdAt: d.createdAt || null,
        };
        renderReview(rev);
      } else {
        clientReviewSection?.classList.add('hidden');
      }
    },
    (err) => {
      console.warn('Reviews listener warning:', err);
    }
  );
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
