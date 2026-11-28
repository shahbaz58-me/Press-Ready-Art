import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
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
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  writeBatch,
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
import {
  getNotificationMeta,
  type BriefWorkflowStatus,
  type NotificationRecord,
  type NotificationType,
} from './notificationService';
import {
  applyTurnaroundBadgeElement,
  bindSharedBriefOrderFields,
  buildBriefFirestorePayload,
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
  buildClientAcceptDeliveryPayload,
  buildClientPaymentConfirmationMessage,
  buildClientRevisionUpdatePayload,
  canDownloadFinalFiles,
  computeRevisionAllowance,
  isClientRecordOwner,
  isDeliveryAccepted,
  isOrderPaymentVerified,
  isReviewStageStatus,
  isRevisionStageStatus,
  isValidExternalHttpsUrl,
  resolveExternalPaymentUrl,
  isVerifiedClientIdentity,
  normalizeWorkflowStatus,
  resolveProofPreviewUrl,
  resolveQuotedPrice,
  sanitizePaymentConfirmationInput,
  sanitizeRevisionNote,
  shouldShowQuotePaymentPanel,
  validateClientUploadFile,
} from './clientWorkflow';
import firebaseConfig from '../firebase-applet-config.json';
import { getFunctions, httpsCallable } from 'firebase/functions';

// ============================================================================
// 1. FIREBASE INITIALIZATION & CONNECTION VALIDATION
// ============================================================================
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const functions = getFunctions(app, 'asia-southeast1');

async function requestDeliverableDownloadUrl(briefId: string, fileId: string): Promise<string> {
  const getUrl = httpsCallable<{ briefId: string; fileId: string }, { url: string }>(
    functions,
    'getFinalFileDownloadUrl'
  );
  const result = await getUrl({ briefId, fileId });
  return result.data.url;
}
export const auth = getAuth(app);
export const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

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
  quotedPrice: number | null;
  currency: string;
  paymentLink: string;
  paid: boolean;
  paymentVerified: boolean;
  paymentStatus: string;
  proofApproved: boolean;
  acceptanceStatus: string;
  proofApprovedAt?: Timestamp | null;
  proofUrl: string;
  proofImageUrl: string;
  finalFileUrl: string;
  finalFilesUrl: string;
  revisionFeedback: string;
  revisionNote: string;
  status: BriefStatus;
  lastUpdateSummary: string;
  createdAt: Timestamp | null;
  startedAt: Timestamp | null;
  updatedAt: Timestamp | null;
  clientDeletedAt: Timestamp | null;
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
        badgeClass: 'bg-[#eef9f3] border-[#a7dfc0] text-[#0b7a4b]',
        dotClass: 'bg-[#17b978]',
      };
    case 'Brief Reviewed':
    case 'Quote Ready':
      return {
        badgeClass: 'bg-[#f0fbf5] border-[#b9e6cc] text-[#0e633d]',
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
        badgeClass: 'bg-[#eefaf3] border-[#86d5ab] text-[#0f603d] font-bold',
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

export function formatRelativeOrDate(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  const date = ts.toDate();
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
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

export function formatFullTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Sending...';
  return ts.toDate().toLocaleString(undefined, {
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

async function uploadFileToPortalStorage(
  file: File,
  clientUid: string,
  briefId: string,
  category: 'reference' | 'deliverable'
): Promise<{ downloadUrl: string; storagePath: string }> {
  const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const storageCategory = category === 'deliverable' ? 'deliverables' : 'reference';
  const path = `briefs/${clientUid}/${briefId}/${storageCategory}/${Date.now()}_${safeFilename}`;
  const fileRef = storageRef(storage, path);
  const snapshot = await uploadBytes(fileRef, file, {
    contentType: file.type || 'application/octet-stream',
  });
  const downloadUrl = await getDownloadURL(snapshot.ref);
  return { downloadUrl, storagePath: path };
}

// ============================================================================
// 5. GLOBAL AUTH STATE & HEADER NAVIGATION UPDATER
// ============================================================================
let currentUser: User | null = null;
let authReady = false;
const authListeners: Array<(user: User | null) => void> = [];

function notifyAuthListeners(): void {
  authListeners.forEach((cb) => cb(currentUser));
}

export function onPortalAuthChange(cb: (user: User | null) => void): void {
  authListeners.push(cb);
  if (authReady) {
    cb(currentUser);
  }
}

let lastAuthNotice: string | null = null;

export function getLastAuthNotice(): string | null {
  return lastAuthNotice;
}

export async function triggerGoogleSignIn(): Promise<User | null> {
  lastAuthNotice = null;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      lastAuthNotice = 'Sign-in popup closed. Click Sign in with Google whenever you are ready.';
      return null;
    }

    if (code === 'auth/popup-blocked') {
      lastAuthNotice =
        'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      return null;
    }

    console.warn('Google Sign-In could not complete:', code || err);
    lastAuthNotice =
      err instanceof Error
        ? `Google sign-in could not complete (${err.message}).`
        : 'Google sign-in could not complete. Please try again.';
    return null;
  }
}

const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export async function triggerAppleSignIn(): Promise<User | null> {
  lastAuthNotice = null;
  try {
    const cred = await signInWithPopup(auth, appleProvider);
    return cred.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      lastAuthNotice = 'Apple sign-in popup closed. Click Sign in with Apple whenever you are ready.';
      return null;
    }
    console.warn('Apple Sign-In could not complete:', code || err);
    lastAuthNotice =
      err instanceof Error
        ? `Apple sign-in could not complete (${err.message}).`
        : 'Apple sign-in could not complete. Please try again.';
    return null;
  }
}

export function showAuthModal(): void {
  let modal = document.getElementById('studioAuthModal');
  if (modal) {
    modal.classList.remove('hidden');
    return;
  }

  modal = document.createElement('div');
  modal.id = 'studioAuthModal';
  modal.className = 'fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-[#dff0e7]/80 backdrop-blur-sm animate-fadeIn';
  modal.innerHTML = `
    <div class="relative w-full max-w-md bg-white border border-[#d4e6dc] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-[#0f3325]">
      <div class="flex items-center justify-between pb-4 border-b border-[#e3efe8]">
        <div class="flex items-center gap-2.5">
          <div class="w-10 h-10 rounded-2xl bg-[#eef9f3] border border-[#a7dfc0] flex items-center justify-center text-[#0b7a4b]">
            <i class="fa-solid fa-lock text-sm"></i>
          </div>
          <div>
            <h3 class="font-display text-lg font-bold">Sign in to Press Ready Art</h3>
            <p class="text-xs text-[#3d5a4c]">Access secure order history &amp; live updates</p>
          </div>
        </div>
        <button type="button" id="closeStudioAuthModal" class="w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#0f3325] flex items-center justify-center cursor-pointer transition-colors" aria-label="Close">
          <i class="fa-solid fa-xmark text-sm"></i>
        </button>
      </div>

      <div class="space-y-3">
        <button type="button" id="modalGoogleSignInBtn" class="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-[#f3faf6] border border-[#b9d7c7] hover:border-[#17b978] text-sm font-semibold text-[#0f3325] flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-xs">
          <i class="fa-brands fa-google text-[#0b7a4b] text-base"></i>
          <span>Continue with Google</span>
        </button>

        <button type="button" id="modalAppleSignInBtn" class="w-full py-3.5 px-5 rounded-2xl bg-[#eefaf3] hover:bg-[#e1f5ea] border border-[#a7dfc0] hover:border-[#17b978] text-[#0f3325] text-sm font-semibold flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-xs">
          <i class="fa-brands fa-apple text-[#0f3325] text-base"></i>
          <span>Continue with Apple</span>
        </button>
      </div>

      <p class="text-xs text-center text-[#567365] leading-relaxed">
        By continuing, you secure your submitted briefs, artwork files, and real-time studio conversations. <a href="privacy.html" class="text-[#0b7a4b] hover:underline font-medium">Privacy Policy</a>
      </p>
    </div>
  `;
  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('#closeStudioAuthModal');
  const googleBtn = modal.querySelector('#modalGoogleSignInBtn') as HTMLButtonElement | null;
  const appleBtn = modal.querySelector('#modalAppleSignInBtn') as HTMLButtonElement | null;

  const closeModal = () => {
    modal?.classList.add('hidden');
  };

  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  googleBtn?.addEventListener('click', async () => {
    googleBtn.disabled = true;
    const user = await triggerGoogleSignIn();
    googleBtn.disabled = false;
    if (user) {
      closeModal();
      window.location.assign('brief.html');
    }
  });

  appleBtn?.addEventListener('click', async () => {
    appleBtn.disabled = true;
    const user = await triggerAppleSignIn();
    appleBtn.disabled = false;
    if (user) {
      closeModal();
      window.location.assign('brief.html');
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
  await signOut(auth);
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
        'inline-flex items-center gap-2 px-4 h-10 rounded-full bg-white hover:bg-[#f3faf6] border border-[#cde3d7] hover:border-[#17b978] text-xs font-semibold text-[#0f3325] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#17b978]';
      signInBtn.innerHTML =
        '<i class="fa-brands fa-google text-[#0b7a4b]" aria-hidden="true"></i><span>Sign in</span>';
      signInBtn.addEventListener('click', async () => {
        signInBtn.disabled = true;
        await triggerGoogleSignIn();
        signInBtn.disabled = false;
      });
      slot.appendChild(signInBtn);
      return;
    }

    const displayName =
      currentUser.displayName || currentUser.email?.split('@')[0] || 'Account';
    const initial = (displayName.trim().charAt(0) || 'A').toUpperCase();
    const photoUrl =
      currentUser.photoURL ||
      currentUser.providerData?.find((provider) => Boolean(provider?.photoURL))?.photoURL ||
      '';

    const wrapper = document.createElement('div');
    wrapper.className = 'relative';

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className =
      'inline-flex items-center gap-2 pl-1.5 pr-3 h-10 rounded-full bg-white hover:bg-[#f3faf6] border border-[#cde3d7] hover:border-[#17b978] text-xs font-semibold text-[#0f3325] transition-colors cursor-pointer whitespace-nowrap max-w-full shadow-2xs focus-visible:outline-2 focus-visible:outline-[#17b978]';
    triggerBtn.setAttribute('aria-haspopup', 'menu');
    triggerBtn.setAttribute('aria-expanded', 'false');
    triggerBtn.setAttribute('aria-label', `${displayName} profile menu`);

    const avatarCircle = document.createElement('span');
    avatarCircle.className =
      'w-7 h-7 rounded-full overflow-hidden bg-[#eefaf3] border border-[#b9e6cc] text-[#0b7a4b] text-[11px] font-bold inline-flex items-center justify-center shrink-0';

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
    orderListLink.href = 'brief.html';
    orderListLink.setAttribute('role', 'menuitem');
    orderListLink.className =
      'flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#0f3325] hover:bg-[#eefaf3] hover:text-[#0b7a4b] transition-colors';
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
let briefUpdatesWatcherUnsub: Unsubscribe | null = null;
const recentToastDedupeMap = new Map<string, number>();

function navigateToBriefOrder(briefId: string): void {
  const onPortalPage = /(^|\/)brief\.html$/i.test(window.location.pathname);
  if (onPortalPage && briefId) {
    window.dispatchEvent(new CustomEvent('portal:select-brief', { detail: { briefId } }));
    return;
  }
  const target = briefId ? `brief.html?brief=${encodeURIComponent(briefId)}` : 'brief.html';
  window.location.assign(target);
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
    link: params.briefId ? `brief.html?brief=${params.briefId}` : 'brief.html',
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
        void updateDoc(doc(db, 'notifications', params.notificationId), { read: true }).catch(() => {});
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
    'w-6 h-6 rounded-lg text-[#567365] hover:text-[#0f3325] hover:bg-[#f3faf6] flex items-center justify-center shrink-0 cursor-pointer transition-colors';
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
        icon: '/assets/Art%20Logo.svg',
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
  if (!clientUid || !isVerifiedClientIdentity(currentUser) || !currentUser.email) return null;
  try {
    const q = query(
      collection(db, 'briefs'),
      where('clientUid', '==', clientUid),
      where('clientEmail', '==', currentUser.email),
      where('status', '==', 'Payment Pending')
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      if (!isClientRecordOwner(data, currentUser)) continue;
      if (isOrderPaymentVerified(data)) continue;
      const rawLink = typeof data.paymentLink === 'string' ? data.paymentLink : '';
      return {
        id: docSnap.id,
        orderNumber: resolveBriefOrderNumber(docSnap.id, data),
        title: (data.title as string) || 'Project Brief',
        status: 'Payment Pending',
        paymentLink: resolveExternalPaymentUrl(rawLink),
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
    'fixed inset-0 z-[999999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 transition-opacity duration-200';

  const card = document.createElement('div');
  card.className =
    'bg-white rounded-2xl border border-[#fde68a] shadow-2xl max-w-md w-full p-6 relative flex flex-col gap-4';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className =
    'absolute top-4 right-4 text-[#719280] hover:text-[#0f3325] p-1.5 rounded-lg hover:bg-[#f4fbf7] transition-colors cursor-pointer';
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

  const externalPaymentUrl = resolveExternalPaymentUrl(unpaidBrief.paymentLink);
  if (externalPaymentUrl) {
    const payBtn = document.createElement('a');
    payBtn.href = externalPaymentUrl;
    payBtn.target = '_blank';
    payBtn.rel = 'noopener noreferrer';
    payBtn.className =
      'w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#095d39] hover:bg-[#07472b] text-white text-xs font-semibold shadow-xs transition-colors';
    payBtn.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true"></i><span>Pay Now</span>';
    actionsDiv.appendChild(payBtn);
  }

  const viewOrderBtn = document.createElement('a');
  viewOrderBtn.href = `brief.html?brief=${unpaidBrief.id}`;
  viewOrderBtn.className =
    'w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#f4fbf7] border border-[#d4e6dc] text-xs font-semibold text-[#0f3325] transition-colors';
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
  if (!currentUser) return;
  try {
    const notifId = generateSafeId('notif');
    const actorName = (
      currentUser.displayName ||
      (params.actorRole === 'admin' ? 'Press Ready Art' : 'Client')
    ).slice(0, 120);
    await setDoc(doc(db, 'notifications', notifId), {
      briefId: params.briefId,
      briefTitle: (params.briefTitle || 'Project Brief').slice(0, 160),
      clientUid: params.clientUid,
      actorUid: currentUser.uid,
      actorName,
      actorRole: params.actorRole,
      recipientRole: params.recipientRole,
      recipientUid: params.recipientUid,
      type: params.type,
      status: params.status,
      title: params.title.slice(0, 180),
      body: params.body.slice(0, 500),
      read: false,
      link: `brief.html?brief=${params.briefId}`,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification dispatch skipped:', err);
  }
}

function renderHeaderNotifications(user: User | null): void {
  if (headerNotificationsUnsub) {
    headerNotificationsUnsub();
    headerNotificationsUnsub = null;
  }
  if (briefUpdatesWatcherUnsub) {
    briefUpdatesWatcherUnsub();
    briefUpdatesWatcherUnsub = null;
  }

  const slots = document.querySelectorAll<HTMLElement>('[data-portal-notif-slot]');
  slots.forEach((slot) => {
    slot.replaceChildren();
  });
  if (!user) return;

  type BellSlotUI = {
    badge: HTMLElement;
    markAllBtn: HTMLButtonElement;
    list: HTMLElement;
    panel: HTMLElement;
    toggle: HTMLButtonElement;
  };
  const slotUIs: BellSlotUI[] = [];

  const updateAlertBtnState = (btn: HTMLButtonElement) => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      btn.classList.add('hidden');
      return;
    }
    if (Notification.permission === 'granted') {
      btn.textContent = 'Alerts On';
      btn.className =
        'px-2 py-1 rounded-full bg-[#eefaf3] border border-[#b9e6cc] text-[10px] font-semibold text-[#0b7a4b] cursor-default';
      btn.disabled = true;
    } else if (Notification.permission === 'denied') {
      btn.textContent = 'Blocked';
      btn.title = 'Enable browser notifications in site settings';
      btn.className =
        'px-2 py-1 rounded-full bg-gray-100 border border-gray-200 text-[10px] font-medium text-[#567365] cursor-not-allowed';
      btn.disabled = true;
    } else {
      btn.textContent = 'Enable alerts';
      btn.className =
        'px-2 py-1 rounded-full bg-white hover:bg-[#eefaf3] border border-[#b9d7c7] hover:border-[#17b978] text-[10px] font-semibold text-[#0f3325] cursor-pointer transition-colors';
      btn.disabled = false;
    }
  };

  let latestItems: NotificationRecord[] = [];

  const markAllNotificationsRead = async () => {
    const unread = latestItems.filter((item) => item.read !== true);
    if (!unread.length) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((item) => {
        batch.update(doc(db, 'notifications', item.id), { read: true });
      });
      await batch.commit();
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
      'relative w-10 h-10 rounded-full bg-white border border-[#cde3d7] hover:border-[#17b978] text-[#0f3325] hover:bg-[#f3faf6] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#17b978]';
    toggle.setAttribute('aria-label', 'Notifications');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<i class="fa-regular fa-bell" aria-hidden="true"></i>';
    const badge = document.createElement('span');
    badge.className =
      'hidden absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#17b978] text-white text-[9px] font-bold items-center justify-center';
    toggle.appendChild(badge);

    const panel = document.createElement('section');
    panel.className =
      'hidden absolute right-0 top-12 z-[100] w-[min(23rem,calc(100vw-2rem))] max-h-[72vh] overflow-y-auto rounded-2xl bg-white border border-[#d4e6dc] shadow-xl';
    panel.setAttribute('aria-label', 'Notifications');

    const heading = document.createElement('div');
    heading.className =
      'px-4 py-3 border-b border-[#e3efe8] flex items-center justify-between gap-2 bg-[#f7fbf9] sticky top-0 z-10';
    const headingTitle = document.createElement('span');
    headingTitle.className = 'text-xs font-bold text-[#0f3325]';
    headingTitle.textContent = 'Notifications';

    const headingActions = document.createElement('div');
    headingActions.className = 'flex items-center gap-1.5';

    const alertPermBtn = document.createElement('button');
    alertPermBtn.type = 'button';
    updateAlertBtnState(alertPermBtn);
    alertPermBtn.addEventListener('click', async () => {
      if (!('Notification' in window)) return;
      try {
        await Notification.requestPermission();
        updateAlertBtnState(alertPermBtn);
        if (Notification.permission === 'granted') {
          showPortalToastNotification({
            title: 'Desktop notifications enabled',
            body: 'You will receive alerts for every order update, delivery, and studio reply.',
            type: 'status_update',
            triggerBrowserNotification: false,
            dedupeKey: 'desktop-alerts-enabled',
          });
        }
      } catch (_err) {
        updateAlertBtnState(alertPermBtn);
      }
    });

    const markAllBtn = document.createElement('button');
    markAllBtn.type = 'button';
    markAllBtn.className =
      'hidden px-2 py-1 rounded-full text-[10px] font-semibold text-[#0b7a4b] hover:bg-[#eefaf3] cursor-pointer transition-colors';
    markAllBtn.textContent = 'Mark all read';
    markAllBtn.addEventListener('click', () => {
      void markAllNotificationsRead();
    });

    headingActions.append(alertPermBtn, markAllBtn);
    heading.append(headingTitle, headingActions);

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
    slot.appendChild(wrapper);
    slotUIs.push({ badge, markAllBtn, list, panel, toggle });
  });

  if (!slotUIs.length) return;

  // 1. Live Firestore /notifications listener
  let initialNotifSnapshotDone = false;
  const knownNotifIds = new Set<string>();
  const notificationsQuery = query(
    collection(db, 'notifications'),
    where('recipientUid', '==', user.uid)
  );
  headerNotificationsUnsub = onSnapshot(
    notificationsQuery,
    (snapshot) => {
      const items: NotificationRecord[] = snapshot.docs
        .map((item) => ({ id: item.id, ...(item.data() as Omit<NotificationRecord, 'id'>) }))
        .sort((a, b) => {
          const aTime = a.createdAt?.toMillis?.() || 0;
          const bTime = b.createdAt?.toMillis?.() || 0;
          return bTime - aTime;
        });
      latestItems = items;

      if (!initialNotifSnapshotDone) {
        snapshot.docs.forEach((d) => knownNotifIds.add(d.id));
        initialNotifSnapshotDone = true;
      } else {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !knownNotifIds.has(change.doc.id)) {
            knownNotifIds.add(change.doc.id);
            const data = change.doc.data() as Omit<NotificationRecord, 'id'>;
            if (data.read !== true) {
              showPortalToastNotification({
                title: String(data.title || 'Order update'),
                body: String(data.body || 'There is a new update on your order.'),
                type: data.type || 'status_update',
                status: (data.status as BriefWorkflowStatus) || 'Brief Submitted',
                briefId: data.briefId,
                notificationId: change.doc.id,
                dedupeKey: `brief-update:${data.briefId}:${data.status}:${data.type}`,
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
          empty.textContent = 'You are all caught up.';
          list.appendChild(empty);
          return;
        }

        items.forEach((item) => {
          const meta = getNotificationMeta(item);
          const isUnread = item.read !== true;

          const row = document.createElement('button');
          row.type = 'button';
          row.className = `w-full text-left px-4 py-3 hover:bg-[#f4fbf7] flex items-start gap-3 transition-colors cursor-pointer ${
            isUnread ? 'bg-[#f4fbf7]' : 'bg-white'
          }`;

          const iconWrap = document.createElement('span');
          iconWrap.className = `w-8 h-8 rounded-xl border ${meta.iconWrapClass} flex items-center justify-center shrink-0 mt-0.5`;
          iconWrap.innerHTML = `<i class="${meta.iconClass} text-[11px]" aria-hidden="true"></i>`;

          const textWrap = document.createElement('div');
          textWrap.className = 'min-w-0 flex-1';

          const topLine = document.createElement('div');
          topLine.className = 'flex items-center justify-between gap-2';

          const title = document.createElement('span');
          title.className = 'text-xs font-semibold text-[#0f3325] truncate';
          title.textContent = String(item.title || 'Update');
          topLine.appendChild(title);

          if (isUnread) {
            const dot = document.createElement('span');
            dot.className = 'w-2 h-2 rounded-full bg-[#17b978] shrink-0';
            dot.setAttribute('aria-label', 'Unread');
            topLine.appendChild(dot);
          }

          const body = document.createElement('span');
          body.className = 'mt-0.5 block text-[11px] leading-relaxed text-[#567365]';
          body.textContent = String(item.body || 'There is an update on your order.');

          const date = document.createElement('span');
          date.className = 'mt-1 block text-[10px] text-[#789184]';
          date.textContent = `${meta.typeLabel} · ${formatRelativeOrDate(item.createdAt || null)}`;

          textWrap.append(topLine, body, date);
          row.append(iconWrap, textWrap);

          row.addEventListener('click', () => {
            panel.classList.add('hidden');
            toggle.setAttribute('aria-expanded', 'false');
            const notificationRef = doc(db, 'notifications', item.id);
            const markRead = isUnread ? updateDoc(notificationRef, { read: true }) : Promise.resolve();
            void markRead
              .catch((error) => {
                console.warn('Could not mark notification as read:', error);
              })
              .then(() => {
                if (item.briefId) {
                  navigateToBriefOrder(item.briefId);
                } else {
                  const destination =
                    typeof item.link === 'string' &&
                    /^brief\.html\?brief=[A-Za-z0-9_-]{1,128}$/.test(item.link)
                      ? item.link
                      : 'brief.html';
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

  // 2. Real-time client briefs watcher so EVERY external/admin update to an order
  // triggers an instant live notification even if the admin panel did not write /notifications directly
  let initialBriefWatchDone = false;
  const briefStateCache = new Map<
    string,
    { status: BriefWorkflowStatus; lastUpdateSummary: string; title: string; paid: boolean }
  >();
  if (isVerifiedClientIdentity(user) && user.email) {
    briefUpdatesWatcherUnsub = onSnapshot(
      query(
        collection(db, 'briefs'),
        where('clientUid', '==', user.uid),
        where('clientEmail', '==', user.email)
      ),
      (snap) => {
        if (!initialBriefWatchDone) {
          snap.docs.forEach((d) => {
            const data = d.data() as Record<string, unknown>;
            if (!isClientRecordOwner(data, user)) return;
            briefStateCache.set(d.id, {
              status: normalizeBriefStatus(data.status),
              lastUpdateSummary: String(data.lastUpdateSummary || ''),
              title: String(data.title || 'Project Brief'),
              paid: isOrderPaymentVerified(data),
            });
          });
          initialBriefWatchDone = true;
          return;
        }

        snap.docChanges().forEach((change) => {
          const d = change.doc.data() as Record<string, unknown>;
          if (!isClientRecordOwner(d, user)) return;
          const nextStatus = normalizeBriefStatus(d.status);
          const nextSummary = String(d.lastUpdateSummary || '');
          const nextTitle = String(d.title || 'Project Brief');
          const nextPaid = isOrderPaymentVerified(d);
          const prev = briefStateCache.get(change.doc.id);
          briefStateCache.set(change.doc.id, {
            status: nextStatus,
            lastUpdateSummary: nextSummary,
            title: nextTitle,
            paid: nextPaid,
          });

          if (change.type === 'modified' && prev) {
            const statusChanged = prev.status !== nextStatus;
            const summaryChanged = prev.lastUpdateSummary !== nextSummary;
            const paidChanged = prev.paid !== nextPaid && nextPaid === true;
            if (!statusChanged && !summaryChanged && !paidChanged) return;

            let notifType: NotificationType = 'status_update';
            let toastTitle = `${nextTitle} · ${nextStatus}`;
            if (paidChanged && nextStatus !== 'Order Completed') {
              notifType = 'status_update';
              toastTitle = `Payment verified · ${nextTitle}`;
            } else if (nextStatus === 'Quote Ready') {
              notifType = 'status_update';
              toastTitle = `Quote ready for review · ${nextTitle}`;
            } else if (nextStatus === 'Payment Pending') {
              notifType = 'payment_pending';
              toastTitle = 'Payment pending for your order';
            } else if (nextStatus === 'Ready for Review' || nextStatus === 'Order Delivered') {
              notifType = 'deliverable';
              toastTitle = 'Watermarked proof ready for review';
            } else if (nextStatus === 'Files Delivered') {
              notifType = 'deliverable';
              toastTitle = 'Final files delivered';
            } else if (nextStatus === 'Order Completed') {
              notifType = 'delivery_accepted';
              toastTitle = nextPaid
                ? 'Order completed · Final files unlocked'
                : 'Delivery accepted · Awaiting payment verification';
            } else if (nextStatus === 'Revision') {
              notifType = 'revision_request';
              toastTitle = `Revision update · ${nextTitle}`;
            } else if (nextSummary.startsWith('Studio reply:') || nextSummary.startsWith('Studio:')) {
              notifType = 'message';
              toastTitle = `New studio message · ${nextTitle}`;
            } else if (nextStatus === 'Brief Reviewed') {
              toastTitle = `Brief reviewed · ${nextTitle}`;
            } else if (nextStatus === 'Order In Progress') {
              toastTitle = `Work in progress · ${nextTitle}`;
            }

            showPortalToastNotification({
              title: toastTitle,
              body: nextSummary || `Order status is now ${nextStatus}.`,
              type: notifType,
              status: nextStatus,
              briefId: change.doc.id,
              dedupeKey: `brief-update:${change.doc.id}:${nextStatus}:${notifType}:${nextPaid ? 'paid' : 'unpaid'}`,
            });
          }
        });
      },
      (error) => {
        console.warn('Live brief watcher warning:', error);
      }
    );
  }
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  authReady = true;
  renderHeaderAuthControls();
  renderHeaderNotifications(user);
  notifyAuthListeners();
});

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
      if (serviceInput && draft.service) {
        serviceInput.value = draft.service;
        serviceInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (itemsInput && draft.numberOfItems) {
        itemsInput.value = draft.numberOfItems;
      }
      if (complexitySelect && draft.artworkComplexity) {
        complexitySelect.value = draft.artworkComplexity;
        orderFields.syncComplexityButtons();
      }
      if (methodInput && !methodInput.value.trim() && draft.printMethod) {
        methodInput.value = draft.printMethod;
      }
      if (specsInput && !specsInput.value.trim() && draft.specs) {
        specsInput.value = draft.specs;
      }

      if (feedback && (draft.title || draft.description)) {
        feedback.className =
          'mb-6 p-3.5 rounded-2xl text-xs font-medium bg-[#eefaf3] text-[#0b7a4b] border border-[#a7dfc0] flex items-center justify-between gap-2';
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

  function renderAuthBanner(user: User | null): void {
    if (!authGateBanner) return;
    authGateBanner.innerHTML = '';

    if (!authReady) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#f4fbf7] border border-[#d4e6dc] text-xs text-[#3d5a4c]';
      authGateBanner.textContent = 'Checking authentication status...';
      return;
    }

    if (!user) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#eefaf3] border border-[#8ccaa9] flex flex-col sm:flex-row sm:items-center justify-between gap-3';
      const infoDiv = document.createElement('div');
      infoDiv.innerHTML = `
        <p class="text-xs font-semibold text-[#0f3325]">Sign in with Apple or Google required to submit a brief</p>
        <p class="text-[11px] text-[#3d5a4c] mt-0.5">Your brief, reference files, live status, and studio conversation will be attached securely to your account.</p>
      `;
      const btnGroup = document.createElement('div');
      btnGroup.className = 'flex items-center gap-2 shrink-0 flex-wrap';

      const googleBtn = document.createElement('button');
      googleBtn.type = 'button';
      googleBtn.className =
        'px-4 py-2.5 rounded-full btn-emerald-gradient text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978]';
      googleBtn.innerHTML = '<i class="fa-brands fa-google"></i><span>Google</span>';
      googleBtn.addEventListener('click', async () => {
        googleBtn.disabled = true;
        await triggerGoogleSignIn();
        googleBtn.disabled = false;
      });

      const appleBtn = document.createElement('button');
      appleBtn.type = 'button';
      appleBtn.className =
        'px-4 py-2.5 rounded-full bg-white hover:bg-[#f4fbf7] border border-[#b9d7c7] hover:border-[#17b978] text-[#0f3325] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors';
      appleBtn.innerHTML = '<i class="fa-brands fa-apple"></i><span>Apple</span>';
      appleBtn.addEventListener('click', async () => {
        appleBtn.disabled = true;
        await triggerAppleSignIn();
        appleBtn.disabled = false;
      });

      btnGroup.appendChild(googleBtn);
      btnGroup.appendChild(appleBtn);

      authGateBanner.appendChild(infoDiv);
      authGateBanner.appendChild(btnGroup);
    } else if (!isVerifiedClientIdentity(user)) {
      authGateBanner.className =
        'mb-5 p-4 rounded-2xl bg-[#fffaf0] border border-[#ead7a8] text-xs text-[#513b0b] space-y-1';
      authGateBanner.innerHTML =
        '<p class="font-semibold">Verified email required before submitting a brief</p><p class="text-[11px] text-[#6d5a2d]">Please sign in with a verified Google or Apple account matching your email address.</p>';
    } else {
      authGateBanner.className =
        'mb-5 px-4 py-3 rounded-2xl bg-[#eefaf3] border border-[#b9e6cc] flex flex-wrap items-center justify-between gap-2 text-xs';
      const left = document.createElement('div');
      left.className = 'flex items-center gap-2 text-[#3d5a4c]';
      left.innerHTML = `<i class="fa-solid fa-circle-check text-[#0b7a4b]"></i><span>Submitting as <strong class="text-[#0f3325]"></strong></span>`;
      const strong = left.querySelector('strong');
      if (strong) {
        strong.textContent = `${user.displayName || 'Client'} (${user.email || ''})`;
      }
      const portalLink = document.createElement('a');
      portalLink.href = 'brief.html';
      portalLink.className = 'text-[#0b7a4b] hover:underline font-semibold text-xs';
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
        'group relative flex items-center gap-3 p-2.5 rounded-xl bg-[#f4fbf7] border border-[#b9d7c7] hover:border-[#17b978] transition-all';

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
          'absolute bottom-0.5 right-0.5 px-1 rounded bg-[#eefaf3] border border-[#a7dfc0] text-[8px] font-mono font-bold text-[#0b7a4b] uppercase';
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
        'w-7 h-7 rounded-lg bg-white hover:bg-[#fef2f2] border border-[#d4e6dc] hover:border-[#ef4444] text-[#567365] hover:text-[#dc2626] flex items-center justify-center shrink-0 cursor-pointer transition-colors';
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
        fileDropzone.classList.add('border-[#17b978]', 'bg-[#eefaf3]');
      });
    });
    ['dragleave', 'drop'].forEach((evtName) => {
      fileDropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        fileDropzone.classList.remove('border-[#17b978]', 'bg-[#eefaf3]');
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
          'mb-6 p-4 rounded-2xl text-xs font-medium bg-[#eefaf3] text-[#0f3325] border border-[#2cd48b] flex items-center gap-2.5';
        feedback.textContent = currentUser
          ? 'A verified email account is required to submit a project brief.'
          : 'Please sign in with Google or Apple to submit your project brief.';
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
    const printMethod = (methodInput?.value.trim() || '').slice(0, 120);
    const specs = (specsInput?.value.trim() || '').slice(0, 500);

    const typedName = clientNameInput?.value.trim() || '';
    const clientName = (
      typedName ||
      activeUser.displayName ||
      activeUser.email?.split('@')[0] ||
      'Client'
    ).slice(0, 120);
    const clientEmail = (activeUser.email || '').slice(0, 180);

    const briefId = generateSafeId('brief');
    const briefPath = `briefs/${briefId}`;

    isSubmittingBrief = true;
    if (submitBtn) submitBtn.disabled = true;
    if (submitBtnText) submitBtnText.textContent = 'Submitting Brief...';
    if (submitBtnIcon) submitBtnIcon.className = 'fa-solid fa-circle-notch fa-spin text-xs';
    if (feedback) feedback.className = 'hidden';

    try {
      // Business Rule: One-active-unpaid-brief restriction
      const unpaidBrief = await checkOutstandingPayment(currentUser.uid);
      if (unpaidBrief) {
        showOutstandingPaymentModal(unpaidBrief);
        return;
      }

      const briefPayload = buildBriefFirestorePayload({
        clientUid: currentUser.uid,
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
        await setDoc(doc(db, 'briefs', briefId), {
          ...briefPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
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
          feedback.textContent =
            'Could not save your brief. Please check your connection and try again.';
        }
        handleFirestoreError(error, OperationType.CREATE, briefPath);
        return;
      }

      // Upload any attached reference files to Firebase Storage
      let storageWarning = '';
      for (const item of selectedFiles) {
        try {
          const { downloadUrl, storagePath } = await uploadFileToPortalStorage(
            item.file,
            currentUser.uid,
            briefId,
            'reference'
          );
          const fileId = generateSafeId('file');
          await setDoc(doc(db, 'briefs', briefId, 'files', fileId), {
            briefId,
            clientUid: currentUser.uid,
            uploadedByUid: currentUser.uid,
            uploadedByRole: 'client',
            category: 'reference',
            name: item.name.slice(0, 200),
            sizeBytes: Math.min(52428800, Math.max(0, item.file.size || 0)),
            contentType: (item.file.type || 'application/octet-stream').slice(0, 120),
            downloadUrl: downloadUrl.slice(0, 2000),
            storagePath: storagePath.slice(0, 500),
            createdAt: serverTimestamp(),
          });
        } catch (storageErr) {
          console.warn('Reference file upload issue:', storageErr);
          storageWarning =
            'Note: One or more reference files could not be uploaded to Firebase Storage. You can also share file links in the brief conversation.';
        }
      }

      // Create initial conversation message on the brief
      try {
        const msgId = generateSafeId('msg');
        await setDoc(doc(db, 'briefs', briefId, 'messages', msgId), {
          briefId,
          clientUid: currentUser.uid,
          senderUid: currentUser.uid,
          senderName: clientName,
          senderRole: 'client',
          kind: 'message',
          text: description,
          attachmentName: '',
          attachmentUrl: '',
          createdAt: serverTimestamp(),
        });
      } catch (msgErr) {
        console.warn('Initial message creation warning:', msgErr);
      }

      // Notify studio admin + save client confirmation notification
      await emitPortalNotification({
        briefId,
        briefTitle: title,
        clientUid: currentUser.uid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'brief_submitted',
        status: 'Brief Submitted',
        title: 'New brief submitted',
        body: formatBriefSummaryWithSpecs(title, clientName, itemsVal, complexityVal),
      });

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
      if (dlLabel) {
        dlLabel.textContent = 'Select a service (optional)';
        dlLabel.classList.remove('text-[#0f3325]');
        dlLabel.classList.add('text-[#6b8779]');
      }

      if (feedback) {
        feedback.className =
          'mb-6 p-5 rounded-2xl text-xs font-medium bg-[#eefaf3] text-[#0f3325] border border-[#2cd48b] block';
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
        openLink.href = `brief.html?brief=${encodeURIComponent(briefId)}`;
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
          href: `brief.html?brief=${encodeURIComponent(briefId)}`,
        },
      });
    } finally {
      isSubmittingBrief = false;
      if (submitBtn) submitBtn.disabled = false;
      if (submitBtnText) submitBtnText.textContent = 'Submit Brief';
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

  const authPromptSection = document.getElementById('portalAuthRequiredSection');
  const authVerificationNotice = document.getElementById('portalAuthVerificationNotice');
  const portalGoogleSignInBtn = document.getElementById('portalGoogleSignInBtn');
  const workspaceSection = document.getElementById('portalWorkspaceSection');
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
  const detailPaymentBadgeEl = document.getElementById('detailBriefPaymentBadge');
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
  const detailQuoteAmountEl = document.getElementById('detailBriefQuoteAmount');
  const detailPaymentStatusTextEl = document.getElementById('detailBriefPaymentStatusText');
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
    createdAt?: Timestamp | null;
    updatedAt?: Timestamp | null;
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
  const messageErrorEl = document.getElementById('detailMessageError');
  const messageSendBtn = document.getElementById('detailMessageSendBtn') as HTMLButtonElement | null;

  const detailFilesErrorEl = document.getElementById('detailFilesError');
  const detailMessagesErrorEl = document.getElementById('detailMessagesError');
  const connectionBannerEl = document.getElementById('portalConnectionBanner');
  const connectionBannerTextEl = document.getElementById('portalConnectionBannerText');
  const retryConnectionBtn = document.getElementById('portalRetryConnectionBtn') as HTMLButtonElement | null;

  // Optional Payment Confirmation Elements
  const togglePaymentConfirmBtn = document.getElementById('togglePaymentConfirmBtn') as HTMLButtonElement | null;
  const paymentConfirmedNotice = document.getElementById('clientPaymentConfirmedNotice');
  const paymentConfirmedNoticeText = document.getElementById('clientPaymentConfirmedNoticeText');
  const paymentConfirmForm = document.getElementById('clientPaymentConfirmForm') as HTMLFormElement | null;
  const paymentConfirmRefInput = document.getElementById('paymentConfirmRefInput') as HTMLInputElement | null;
  const paymentConfirmFileInput = document.getElementById('paymentConfirmFileInput') as HTMLInputElement | null;
  const paymentConfirmNoteInput = document.getElementById('paymentConfirmNoteInput') as HTMLTextAreaElement | null;
  const paymentConfirmErrorEl = document.getElementById('paymentConfirmError');
  const paymentConfirmCancelBtn = document.getElementById('paymentConfirmCancelBtn') as HTMLButtonElement | null;
  const paymentConfirmSubmitBtn = document.getElementById('paymentConfirmSubmitBtn') as HTMLButtonElement | null;
  const paymentConfirmSubmitLabel = document.getElementById('paymentConfirmSubmitLabel');

  let statusFilter: string = 'all';
  let briefs: BriefRecord[] = [];
  let currentDeliverablesList: BriefFileRecord[] = [];
  let currentProofPreviewFiles: BriefFileRecord[] = [];
  let currentReferenceFilesList: BriefFileRecord[] = [];
  let currentRevisionRequestCount = 0;
  let selectedBriefId: string | null = new URLSearchParams(window.location.search).get('brief');
  let subscribedBriefId: string | null = null;
  let subscribedDeliverablesBriefId: string | null = null;

  let briefsUnsub: Unsubscribe | null = null;
  let filesUnsub: Unsubscribe | null = null;
  let proofPreviewUnsub: Unsubscribe | null = null;
  let deliverablesUnsub: Unsubscribe | null = null;
  let messagesUnsub: Unsubscribe | null = null;
  const messageNodeMap = new Map<string, { el: HTMLElement; ts: number }>();

  let isSubmittingRevision = false;
  let isAcceptingDelivery = false;
  let isSubmittingPaymentConfirmation = false;
  let isSendingMessage = false;

  function logSnapshotErrorSafely(
    error: unknown,
    operationType: OperationType,
    path: string
  ): void {
    try {
      handleFirestoreError(error, operationType, path);
    } catch (_logged) {
      // Structured error logged via handleFirestoreError; keep UI resilient
    }
  }

  function updateConnectionBanner(isOffline: boolean, customMessage?: string): void {
    if (!connectionBannerEl) return;
    if (!isOffline && navigator.onLine) {
      connectionBannerEl.classList.add('hidden');
      return;
    }
    if (connectionBannerTextEl) {
      connectionBannerTextEl.textContent =
        customMessage ||
        'You appear to be offline or experiencing a connection interruption. Real-time updates will resume when reconnected.';
    }
    connectionBannerEl.classList.remove('hidden');
  }

  function cleanupSubscriptions(): void {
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
  }

  if (portalGoogleSignInBtn) {
    portalGoogleSignInBtn.addEventListener('click', async () => {
      await triggerGoogleSignIn();
    });
  }

  if (statusFilterSelect) {
    statusFilterSelect.addEventListener('change', () => {
      statusFilter = statusFilterSelect.value;
      renderBriefsList();
    });
  }

  window.addEventListener('online', () => {
    updateConnectionBanner(false);
    if (isVerifiedClientIdentity(currentUser)) {
      subscribeToBriefsList();
    }
  });

  window.addEventListener('offline', () => {
    updateConnectionBanner(true);
  });

  retryConnectionBtn?.addEventListener('click', () => {
    updateConnectionBanner(!navigator.onLine);
    if (isVerifiedClientIdentity(currentUser)) {
      subscribedBriefId = null;
      subscribedDeliverablesBriefId = null;
      subscribeToBriefsList();
    }
  });

  function subscribeToBriefsList(): void {
    if (briefsUnsub) {
      briefsUnsub();
      briefsUnsub = null;
    }
    if (!isVerifiedClientIdentity(currentUser) || !currentUser.email) return;

    if (briefsLoadingEl) briefsLoadingEl.classList.remove('hidden');
    if (briefsErrorEl) briefsErrorEl.classList.add('hidden');
    if (briefsEmptyEl) briefsEmptyEl.classList.add('hidden');

    const briefsCol = collection(db, 'briefs');
    const q = query(
      briefsCol,
      where('clientUid', '==', currentUser.uid),
      where('clientEmail', '==', currentUser.email)
    );

    briefsUnsub = onSnapshot(
      q,
      (snap) => {
        if (briefsLoadingEl) briefsLoadingEl.classList.add('hidden');
        const items: BriefRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.clientDeletedAt) return;
          const docRecord = d as Record<string, unknown>;
          if (!isClientRecordOwner(docRecord, currentUser)) return;
          const quoteInfo = resolveQuotedPrice(docRecord);
          items.push({
            id: docSnap.id,
            orderNumber: resolveBriefOrderNumber(docSnap.id, docRecord),
            clientUid: d.clientUid || '',
            clientName: d.clientName || 'Client',
            clientEmail: d.clientEmail || '',
            title: d.title || 'Project Brief',
            description: d.description || '',
            serviceCategory: d.serviceCategory || '',
            printMethod: d.printMethod || '',
            specs: d.specs || '',
            numberOfItems: parsePositiveWholeNumber(d.numberOfItems),
            artworkComplexity: normalizeArtworkComplexity(d.artworkComplexity),
            deliveryTime: resolveBriefDeliveryTime(docRecord),
            numberOfRevisions: resolveBriefNumberOfRevisions(docRecord),
            quotedPrice: quoteInfo.amount,
            currency: quoteInfo.currency,
            paymentLink: typeof d.paymentLink === 'string' ? d.paymentLink.trim() : '',
            paid: isOrderPaymentVerified(docRecord),
            paymentVerified: d.paymentVerified === true,
            paymentStatus: typeof d.paymentStatus === 'string' ? d.paymentStatus : '',
            proofApproved: d.proofApproved === true,
            acceptanceStatus: typeof d.acceptanceStatus === 'string' ? d.acceptanceStatus : (d.proofApproved === true ? 'accepted' : 'pending'),
            proofApprovedAt: d.proofApprovedAt || null,
            proofUrl: typeof d.proofUrl === 'string' ? d.proofUrl.trim() : '',
            proofImageUrl: typeof d.proofImageUrl === 'string' ? d.proofImageUrl.trim() : '',
            finalFileUrl: typeof d.finalFileUrl === 'string' ? d.finalFileUrl.trim() : '',
            finalFilesUrl: typeof d.finalFilesUrl === 'string' ? d.finalFilesUrl.trim() : '',
            revisionFeedback: typeof d.revisionFeedback === 'string' ? d.revisionFeedback : '',
            revisionNote: typeof d.revisionNote === 'string' ? d.revisionNote : '',
            status: normalizeBriefStatus(d.status),
            lastUpdateSummary: d.lastUpdateSummary || 'Brief submitted.',
            createdAt: d.createdAt || null,
            startedAt: d.startedAt || null,
            updatedAt: d.updatedAt || null,
            clientDeletedAt: d.clientDeletedAt || null,
          });
        });

        // Sort client queries descending by updatedAt
        items.sort((a, b) => {
          const tA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
          const tB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
          return tB - tA;
        });

        briefs = items;
        updateConnectionBanner(false);
        renderBriefsList();

        const defaultBrief = briefs.find((brief) => brief.status !== 'Order Completed') || briefs[0];
        if (selectedBriefId) {
          const found = briefs.find((b) => b.id === selectedBriefId);
          if (found) {
            renderSelectedBriefDetail(found);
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
        if (briefsLoadingEl) briefsLoadingEl.classList.add('hidden');
        if (briefsErrorEl) {
          briefsErrorEl.classList.remove('hidden');
          briefsErrorEl.textContent =
            'Unable to load briefs right now. Please check your connection or retry sync.';
        }
        updateConnectionBanner(true, 'Unable to sync your briefs right now. Click Retry Sync when ready.');
        logSnapshotErrorSafely(error, OperationType.LIST, 'briefs');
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

    if (!visibleBriefs.length) {
      if (briefsEmptyEl) {
        briefsEmptyEl.classList.remove('hidden');
      }
      return;
    }

    if (briefsEmptyEl) {
      briefsEmptyEl.classList.add('hidden');
    }

    activeBriefs.forEach((brief) => renderBriefCard(brief, briefsListEl));
  }

  function renderBriefCard(brief: BriefRecord, target: HTMLElement): void {
      const isSelected = brief.id === selectedBriefId;
      const appearance = getStatusAppearance(brief.status);

      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = `w-full text-left p-4 rounded-2xl border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978] ${
        isSelected
          ? 'bg-[#f3faf6] border-[#17b978] shadow-sm ring-1 ring-[#17b978]'
          : 'bg-[#ffffff] hover:bg-[#f3faf6] border-[#d4e6dc] hover:border-[#8ccaa9]'
      }`;

      const topRow = document.createElement('div');
      topRow.className = 'flex items-start justify-between gap-3';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'font-display text-sm font-semibold text-[#0f3325] leading-snug';
      titleSpan.textContent = brief.title;

      const statusBadge = document.createElement('span');
      statusBadge.className = `px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 ${appearance.badgeClass}`;
      const statusDot = document.createElement('span');
      statusDot.className = `w-1.5 h-1.5 rounded-full ${appearance.dotClass}`;
      const statusText = document.createElement('span');
      statusText.textContent = getBriefCardStatusLabel(brief.status);
      statusBadge.appendChild(statusDot);
      statusBadge.appendChild(statusText);

      topRow.appendChild(titleSpan);
      topRow.appendChild(statusBadge);

      const updateRow = document.createElement('p');
      updateRow.className = 'mt-2 text-xs text-[#3d5a4c] line-clamp-1';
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
        slaRow.className = 'mt-2.5 pt-2 border-t border-[#e8f2ec] flex items-center justify-between gap-2';

        const orderCodeEl = document.createElement('span');
        orderCodeEl.className = 'font-mono text-[11px] font-semibold text-[#567365]';
        orderCodeEl.textContent = brief.orderNumber;

        const anchorTs = brief.startedAt || brief.createdAt;
        const startMs = anchorTs?.toMillis ? anchorTs.toMillis() : Date.now();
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
    selectedBriefId = null;
    subscribedBriefId = null;
    subscribedDeliverablesBriefId = null;
    currentDeliverablesList = [];
    currentProofPreviewFiles = [];
    currentReferenceFilesList = [];
    currentRevisionRequestCount = 0;
    messageNodeMap.clear();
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
    paymentConfirmForm?.classList.add('hidden');
    paymentConfirmedNotice?.classList.add('hidden');
    if (detailEmptyPlaceholder) detailEmptyPlaceholder.classList.remove('hidden');
    if (detailContainer) detailContainer.classList.add('hidden');
    if (reviewSection) reviewSection.classList.add('hidden');
  }

  function selectBrief(briefId: string): void {
    const brief = briefs.find((b) => b.id === briefId);
    if (!brief) return;

    const previousBriefId = selectedBriefId;
    if (previousBriefId !== briefId) {
      if (clientEditBriefForm) clientEditBriefForm.classList.add('hidden');
      if (paymentConfirmForm) {
        paymentConfirmForm.reset();
        paymentConfirmForm.classList.add('hidden');
      }
      if (paymentConfirmErrorEl) paymentConfirmErrorEl.classList.add('hidden');
      if (paymentConfirmedNotice) paymentConfirmedNotice.classList.add('hidden');
    }
    selectedBriefId = briefId;
    renderBriefsList();
    renderSelectedBriefDetail(brief);

    if (previousBriefId !== briefId || subscribedBriefId !== briefId) {
      subscribeToBriefFilesAndMessages(brief);
    }
  }

  window.addEventListener('portal:select-brief', (evt: Event) => {
    const customEvt = evt as CustomEvent<{ briefId?: string }>;
    if (customEvt.detail?.briefId) {
      selectBrief(customEvt.detail.briefId);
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

    if (detailStatusBadgeEl) {
      const appearance = getStatusAppearance(brief.status);
      detailStatusBadgeEl.className = `px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 ${appearance.badgeClass}`;
      detailStatusBadgeEl.replaceChildren();
      const dot = document.createElement('span');
      dot.className = `w-1.5 h-1.5 rounded-full ${appearance.dotClass}`;
      const label = document.createElement('span');
      label.textContent = getBriefCardStatusLabel(brief.status);
      detailStatusBadgeEl.append(dot, label);
    }

    if (detailPaymentBadgeEl) {
      if (isPaid) {
        detailPaymentBadgeEl.className =
          'px-2.5 py-1 rounded-full border border-[#86d5ab] bg-[#eefaf3] text-[#0b7a4b] text-[11px] font-semibold inline-flex items-center gap-1';
        detailPaymentBadgeEl.innerHTML =
          '<i class="fa-solid fa-circle-check text-[10px]" aria-hidden="true"></i><span>Paid (Verified)</span>';
      } else if (
        brief.status === 'Payment Pending' ||
        brief.status === 'Quote Ready' ||
        quoteInfo.amount !== null ||
        isValidPaymentUrl(brief.paymentLink)
      ) {
        detailPaymentBadgeEl.className =
          'px-2.5 py-1 rounded-full border border-[#fed7aa] bg-[#fff7ed] text-[#c2410c] text-[11px] font-semibold inline-flex items-center gap-1';
        detailPaymentBadgeEl.innerHTML =
          '<i class="fa-solid fa-clock text-[10px]" aria-hidden="true"></i><span>Payment Pending</span>';
      } else {
        detailPaymentBadgeEl.className = 'hidden';
        detailPaymentBadgeEl.textContent = '';
      }
    }

    if (detailTurnaroundBadgeEl) {
      if (isActiveTurnaroundOrderStatus(brief.status) && !brief.clientDeletedAt) {
        const anchorTs = brief.startedAt || brief.createdAt;
        const startMs = anchorTs?.toMillis ? anchorTs.toMillis() : Date.now();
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
    const createdAtMs = brief.createdAt?.toMillis ? brief.createdAt.toMillis() : 0;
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
    const paymentMsg = document.getElementById('clientPaymentLinkMessage');
    const paymentStatusTag = document.getElementById('clientPaymentPanelStatusTag');
    const paymentQuoteEl = document.getElementById('clientPaymentQuoteAmount');
    const paymentDeliveryEl = document.getElementById('clientPaymentDeliveryTime');
    const paymentRevisionsEl = document.getElementById('clientPaymentRevisions');
    const payNowButton = document.getElementById('clientPayNowBtn') as HTMLAnchorElement | null;
    if (paymentPanel && payNowButton) {
      const showPayment = shouldShowQuotePaymentPanel(brief);
      paymentPanel.classList.toggle('hidden', !showPayment);
      if (showPayment) {
        const externalPaymentUrl = resolveExternalPaymentUrl(brief.paymentLink);
        const hasValidPayUrl = Boolean(externalPaymentUrl);
        if (paymentHeading) {
          paymentHeading.textContent =
            brief.status === 'Quote Ready' ? 'Quote Ready — Payment Pending' : 'Payment Pending';
        }
        if (paymentStatusTag) {
          paymentStatusTag.textContent =
            brief.status === 'Quote Ready' ? 'Quote Ready' : 'Payment Pending';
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
          payNowButton.href = externalPaymentUrl;
          payNowButton.target = '_blank';
          payNowButton.rel = 'noopener noreferrer';
          payNowButton.classList.remove('hidden');
          if (paymentMsg) {
            paymentMsg.textContent =
              'Review your quote and delivery terms above, then click Pay Now to pay securely. Work moves to Order In Progress once the admin manually verifies payment.';
          }
        } else {
          payNowButton.removeAttribute('href');
          payNowButton.classList.add('hidden');
          if (paymentMsg) {
            paymentMsg.textContent =
              'Your quote details are ready, but a valid external HTTPS payment link is not available yet. Contact the studio if you need payment instructions.';
          }
        }
        const alreadyConfirmed =
          typeof brief.lastUpdateSummary === 'string' &&
          brief.lastUpdateSummary.toLowerCase().includes('payment confirmation');
        if (paymentConfirmedNotice) {
          paymentConfirmedNotice.classList.toggle('hidden', !alreadyConfirmed);
          if (alreadyConfirmed && paymentConfirmedNoticeText) {
            paymentConfirmedNoticeText.textContent = `${brief.lastUpdateSummary} Studio admin will verify your payment manually.`;
          }
        }
      } else {
        payNowButton.removeAttribute('href');
        payNowButton.classList.add('hidden');
        paymentConfirmForm?.classList.add('hidden');
        paymentConfirmedNotice?.classList.add('hidden');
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

    if (detailQuoteAmountEl) {
      if (quoteInfo.formatted) {
        detailQuoteAmountEl.textContent = quoteInfo.formatted;
        detailQuoteAmountEl.className = 'mt-0.5 text-sm sm:text-[15px] font-semibold text-[#0f3325] tabular-nums';
      } else {
        detailQuoteAmountEl.textContent = 'Pending quote';
        detailQuoteAmountEl.className = 'mt-0.5 text-sm font-normal text-[#6b8779]';
      }
    }

    if (detailPaymentStatusTextEl) {
      if (isPaid) {
        detailPaymentStatusTextEl.textContent = 'Verified & Paid';
        detailPaymentStatusTextEl.className = 'mt-0.5 text-sm sm:text-[15px] font-semibold text-[#0b7a4b]';
      } else if (shouldShowQuotePaymentPanel(brief)) {
        detailPaymentStatusTextEl.textContent = 'Payment Pending (Admin Verification)';
        detailPaymentStatusTextEl.className = 'mt-0.5 text-sm font-semibold text-[#c2410c]';
      } else {
        detailPaymentStatusTextEl.textContent = 'Awaiting studio quote';
        detailPaymentStatusTextEl.className = 'mt-0.5 text-sm font-normal text-[#6b8779]';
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
    renderDeliverablesCollection(deliverableFilesListEl, isFinalFilesUnlocked ? currentDeliverablesList : [], brief);

    const stageBadge = document.getElementById('deliverablesStageBadge');
    const reviewActionsWrap = document.getElementById('deliverablesReviewActionsWrap');
    const downloadAllWrap = document.getElementById('deliverablesDownloadAllWrap');
    const paymentGateNote = document.getElementById('deliverablesPaymentGateNote');
    const directFinalCard = document.getElementById('directFinalFilesUrlCard');
    const directFinalLink = document.getElementById('directFinalFilesLink') as HTMLAnchorElement | null;

    if (isFinalFilesUnlocked) {
      // Strictly unlock final-file panel ONLY after BOTH admin manual payment verification AND client delivery acceptance
      if (studioDeliverablesPanel) studioDeliverablesPanel.classList.remove('hidden');
      if (reviewActionsWrap) reviewActionsWrap.classList.add('hidden');
      if (stageBadge) {
        stageBadge.textContent = 'Verified & Unlocked';
        stageBadge.className =
          'px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#eefaf3] text-[#0b7a4b] border border-[#b9e6cc]';
      }
      if (downloadAllWrap) {
        downloadAllWrap.classList.toggle('hidden', currentDeliverablesList.length === 0);
      }
      if (directFinalCard && directFinalLink) {
        // Legacy bundle URLs may contain Firebase download tokens and bypass the broker.
        directFinalLink.removeAttribute('href');
        directFinalCard.classList.add('hidden');
      }
      if (paymentGateNote) paymentGateNote.classList.add('hidden');
    } else {
      // Hide & deny all final-file download panels until paid AND delivery accepted
      if (studioDeliverablesPanel) studioDeliverablesPanel.classList.add('hidden');
      if (reviewActionsWrap) reviewActionsWrap.classList.add('hidden');
      if (downloadAllWrap) downloadAllWrap.classList.add('hidden');
      if (directFinalCard) directFinalCard.classList.add('hidden');
      if (directFinalLink) directFinalLink.removeAttribute('href');
      if (paymentGateNote) paymentGateNote.classList.add('hidden');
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
      if (!brief || !currentUser || brief.clientUid !== currentUser.uid) return;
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
        await updateDoc(doc(db, 'briefs', brief.id), {
          title,
          description,
          serviceCategory: (clientEditBriefService?.value.trim() || '').slice(0, 120),
          numberOfItems: itemsCheck.value,
          artworkComplexity: complexityCheck.value,
          printMethod: (clientEditBriefMethod?.value.trim() || '').slice(0, 120),
          specs: (clientEditBriefSpecs?.value.trim() || '').slice(0, 500),
          lastUpdateSummary: 'Client updated brief details.',
          updatedAt: serverTimestamp(),
        });
        const safeStatus = normalizeBriefStatus(brief.status);
        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: title,
          clientUid: brief.clientUid,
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
        handleFirestoreError(error, OperationType.UPDATE, `briefs/${brief.id}`);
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
      if (!brief || !currentUser || brief.clientUid !== currentUser.uid || clientDeleteBriefBtn.disabled) return;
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
        await updateDoc(doc(db, 'briefs', brief.id), {
          clientDeletedAt: serverTimestamp(),
          lastUpdateSummary: 'Client deleted this brief within the 2-hour deletion window.',
          updatedAt: serverTimestamp(),
        });
        const safeStatus = normalizeBriefStatus(brief.status);
        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: brief.title,
          clientUid: brief.clientUid,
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
        handleFirestoreError(error, OperationType.UPDATE, `briefs/${brief.id}`);
      }
    });
  }

  function mapBriefFileDoc(
    docSnapId: string,
    d: Record<string, unknown>,
    brief: BriefRecord
  ): BriefFileRecord {
    const rawCat = d.category;
    const category: BriefFileRecord['category'] =
      rawCat === 'deliverable'
        ? 'deliverable'
        : rawCat === 'proof_preview'
        ? 'proof_preview'
        : 'reference';
    return {
      id: docSnapId,
      briefId: (d.briefId as string) || brief.id,
      clientUid: (d.clientUid as string) || brief.clientUid,
      uploadedByUid: (d.uploadedByUid as string) || '',
      uploadedByRole: d.uploadedByRole === 'admin' ? 'admin' : 'client',
      category,
      name: (d.name as string) || 'File',
      sizeBytes: typeof d.sizeBytes === 'number' ? d.sizeBytes : 0,
      contentType: (d.contentType as string) || '',
      downloadUrl: (d.downloadUrl as string) || '#',
      storagePath: (d.storagePath as string) || '',
      createdAt: (d.createdAt as Timestamp | null) || null,
    };
  }

  function syncDeliverablesSubscription(brief: BriefRecord): void {
    const unlocked = canDownloadFinalFiles(brief);
    if (!unlocked || !isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser)) {
      if (deliverablesUnsub) {
        deliverablesUnsub();
        deliverablesUnsub = null;
      }
      subscribedDeliverablesBriefId = null;
      currentDeliverablesList = [];
      return;
    }

    if (subscribedDeliverablesBriefId === brief.id && deliverablesUnsub) {
      return;
    }

    if (deliverablesUnsub) {
      deliverablesUnsub();
      deliverablesUnsub = null;
    }

    subscribedDeliverablesBriefId = brief.id;
    const filesCol = collection(db, 'briefs', brief.id, 'files');
    const delivQuery = query(
      filesCol,
      where('clientUid', '==', currentUser.uid),
      where('category', '==', 'deliverable')
    );

    deliverablesUnsub = onSnapshot(
      delivQuery,
      (snap) => {
        const files: BriefFileRecord[] = [];
        snap.forEach((docSnap) => {
          files.push(mapBriefFileDoc(docSnap.id, docSnap.data() as Record<string, unknown>, brief));
        });
        files.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        currentDeliverablesList = files;

        const activeBrief = briefs.find((b) => b.id === brief.id) || brief;
        const stillUnlocked = canDownloadFinalFiles(activeBrief);
        renderDeliverablesCollection(
          deliverableFilesListEl,
          stillUnlocked ? currentDeliverablesList : [],
          activeBrief
        );
        if (studioDeliverablesPanel) {
          studioDeliverablesPanel.classList.toggle('hidden', !stillUnlocked);
        }
        const downloadAllWrap = document.getElementById('deliverablesDownloadAllWrap');
        if (downloadAllWrap) {
          downloadAllWrap.classList.toggle(
            'hidden',
            !stillUnlocked || currentDeliverablesList.length === 0
          );
        }
      },
      (error) => {
        if (detailFilesErrorEl) {
          detailFilesErrorEl.classList.remove('hidden');
          detailFilesErrorEl.textContent =
            'Unable to load final deliverables right now. Please refresh or retry sync.';
        }
        logSnapshotErrorSafely(error, OperationType.LIST, `briefs/${brief.id}/files(deliverable)`);
      }
    );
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
    subscribedBriefId = null;
    subscribedDeliverablesBriefId = null;
    currentDeliverablesList = [];
    currentProofPreviewFiles = [];
    currentReferenceFilesList = [];
    currentRevisionRequestCount = 0;
    messageNodeMap.clear();
    if (detailFilesErrorEl) detailFilesErrorEl.classList.add('hidden');
    if (detailMessagesErrorEl) detailMessagesErrorEl.classList.add('hidden');
    if (messagesListEl) {
      messagesListEl.innerHTML =
        '<div data-loading-messages="true" class="p-6 text-center text-xs text-[#567365]"><i class="fa-solid fa-circle-notch fa-spin mr-1.5 text-[#17b978]" aria-hidden="true"></i>Loading messages...</div>';
    }
    if (!isVerifiedClientIdentity(currentUser) || !isClientRecordOwner(brief, currentUser)) return;

    subscribedBriefId = brief.id;

    // 1A. Reference Files Listener (client-accessible reference attachments only)
    let initialFilesSnapshotDone = false;
    const filesCol = collection(db, 'briefs', brief.id, 'files');
    const refFilesQuery = query(
      filesCol,
      where('clientUid', '==', currentUser.uid),
      where('category', '==', 'reference')
    );

    filesUnsub = onSnapshot(
      refFilesQuery,
      (snap) => {
        if (detailFilesErrorEl) detailFilesErrorEl.classList.add('hidden');
        if (!initialFilesSnapshotDone) {
          initialFilesSnapshotDone = true;
        } else {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const fd = change.doc.data();
              if (fd.uploadedByUid && currentUser && fd.uploadedByUid !== currentUser.uid) {
                showPortalToastNotification({
                  title: 'New file shared',
                  body: `${fd.name || 'Artwork file'} added to “${brief.title}”.`,
                  type: 'file_upload',
                  status: normalizeBriefStatus(brief.status),
                  briefId: brief.id,
                  dedupeKey: `brief-update:${brief.id}:${brief.status}:file_upload`,
                });
              }
            }
          });
        }

        const referenceFiles: BriefFileRecord[] = [];
        snap.forEach((docSnap) => {
          referenceFiles.push(
            mapBriefFileDoc(docSnap.id, docSnap.data() as Record<string, unknown>, brief)
          );
        });
        referenceFiles.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });

        currentReferenceFilesList = referenceFiles;
        renderReferenceFilesCollection(
          referenceFilesListEl,
          referenceFiles,
          'No reference files uploaded yet.'
        );
      },
      (error) => {
        if (detailFilesErrorEl) {
          detailFilesErrorEl.classList.remove('hidden');
          detailFilesErrorEl.textContent =
            'Unable to load reference files right now. Please check your connection.';
        }
        logSnapshotErrorSafely(error, OperationType.LIST, `briefs/${brief.id}/files(reference)`);
      }
    );

    // 1B. Watermarked Proof Preview Listener (proof_preview docs only; NEVER raw deliverables)
    const proofPreviewQuery = query(
      filesCol,
      where('clientUid', '==', currentUser.uid),
      where('category', '==', 'proof_preview')
    );

    proofPreviewUnsub = onSnapshot(
      proofPreviewQuery,
      (snap) => {
        const previews: BriefFileRecord[] = [];
        snap.forEach((docSnap) => {
          previews.push(
            mapBriefFileDoc(docSnap.id, docSnap.data() as Record<string, unknown>, brief)
          );
        });
        previews.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        currentProofPreviewFiles = previews;
        const activeBrief = briefs.find((b) => b.id === brief.id) || brief;
        renderProofApprovalSection(activeBrief);
      },
      (error) => {
        logSnapshotErrorSafely(
          error,
          OperationType.LIST,
          `briefs/${brief.id}/files(proof_preview)`
        );
      }
    );

    // 1C. Gated Deliverables Listener (attached ONLY once delivery accepted + payment verified)
    syncDeliverablesSubscription(brief);

    // 2. Real-Time Messages Subcollection Listener (incremental docChanges append)
    let initialMessagesSnapshotDone = false;
    const msgsCol = collection(db, 'briefs', brief.id, 'messages');
    const msgsQuery = query(msgsCol, where('clientUid', '==', currentUser.uid));

    messagesUnsub = onSnapshot(
      msgsQuery,
      (snap) => {
        if (detailMessagesErrorEl) detailMessagesErrorEl.classList.add('hidden');
        if (messagesListEl) {
          messagesListEl.querySelector('[data-loading-messages]')?.remove();
        }
        currentRevisionRequestCount = snap.docs.filter(
          (docSnap) => docSnap.data().kind === 'revision_request'
        ).length;

        const activeBrief = briefs.find((b) => b.id === brief.id) || brief;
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

        let hasNewAddition = false;

        snap.docChanges().forEach((change) => {
          const docSnap = change.doc;
          if (change.type === 'removed') {
            const existing = messageNodeMap.get(docSnap.id);
            if (existing) {
              existing.el.remove();
              messageNodeMap.delete(docSnap.id);
            }
            return;
          }

          const d = docSnap.data();
          const msg: BriefMessageRecord = {
            id: docSnap.id,
            briefId: d.briefId || brief.id,
            clientUid: d.clientUid || brief.clientUid,
            senderUid: d.senderUid || '',
            senderName: d.senderName || 'Participant',
            senderRole: d.senderRole === 'admin' ? 'admin' : 'client',
            kind: d.kind || 'message',
            text: d.text || '',
            attachmentName: d.attachmentName || '',
            attachmentUrl: d.attachmentUrl || '',
            createdAt: d.createdAt || null,
          };

          const ts = msg.createdAt?.toMillis ? msg.createdAt.toMillis() : Date.now();
          const nextEl = buildMessageBubbleElement(msg, ts);

          const prev = messageNodeMap.get(msg.id);
          if (prev) {
            messagesListEl.replaceChild(nextEl, prev.el);
            messageNodeMap.set(msg.id, { el: nextEl, ts });
          } else {
            hasNewAddition = true;
            insertMessageElementInOrder(messagesListEl, nextEl, ts);
            messageNodeMap.set(msg.id, { el: nextEl, ts });

            if (
              initialMessagesSnapshotDone &&
              currentUser &&
              msg.senderUid &&
              msg.senderUid !== currentUser.uid
            ) {
              const msgNotifType: NotificationType = msg.attachmentUrl
                ? 'file_upload'
                : msg.kind === 'revision_request'
                ? 'revision_request'
                : msg.kind === 'delivery_note'
                ? 'deliverable'
                : 'message';
              showPortalToastNotification({
                title: `${msg.senderName || 'Press Ready Art'} · ${brief.title}`,
                body: msg.text || (msg.attachmentName ? `Shared file: ${msg.attachmentName}` : 'New order update.'),
                type: msgNotifType,
                status: normalizeBriefStatus(brief.status),
                briefId: brief.id,
                dedupeKey: `brief-update:${brief.id}:${brief.status}:${msgNotifType}`,
              });
            }
          }
        });

        initialMessagesSnapshotDone = true;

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
      },
      (error) => {
        if (messagesListEl) {
          messagesListEl.querySelector('[data-loading-messages]')?.remove();
        }
        if (detailMessagesErrorEl) {
          detailMessagesErrorEl.classList.remove('hidden');
          detailMessagesErrorEl.textContent =
            'Unable to load messages right now. Please check your connection and try again.';
        }
        logSnapshotErrorSafely(error, OperationType.LIST, `briefs/${brief.id}/messages`);
      }
    );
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
      const row = document.createElement('a');
      row.href = f.downloadUrl;
      row.target = '_blank';
      row.rel = 'noopener noreferrer';
      row.className =
        'p-2.5 rounded-xl bg-[#f4fbf7] hover:bg-[#eefaf3] border border-[#d4e6dc] hover:border-[#17b978] flex items-center justify-between gap-2.5 text-xs transition-colors';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2.5 min-w-0';
      left.innerHTML = '<i class="fa-solid fa-paperclip text-[#0b7a4b] shrink-0"></i>';

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0';
      const nameP = document.createElement('p');
      nameP.className = 'font-medium text-[#0f3325] truncate';
      nameP.textContent = f.name;
      const metaP = document.createElement('p');
      metaP.className = 'text-[10px] text-[#567365]';
      metaP.textContent = `${formatFileSize(f.sizeBytes)} · ${formatRelativeOrDate(f.createdAt)}`;
      textWrap.appendChild(nameP);
      textWrap.appendChild(metaP);
      left.appendChild(textWrap);

      const dlIcon = document.createElement('i');
      dlIcon.className = 'fa-solid fa-arrow-up-right-from-square text-[11px] text-[#0b7a4b] shrink-0';

      row.appendChild(left);
      row.appendChild(dlIcon);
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
    const isUnlocked = briefObj ? canDownloadFinalFiles(briefObj) : false;

    if (!isUnlocked || !files.length) {
      const emptyP = document.createElement('p');
      emptyP.className = 'text-xs text-[#567365] py-2';
      emptyP.textContent = isUnlocked
        ? 'Final print-ready files will appear here once uploaded by the studio.'
        : 'Final file downloads remain hidden until admin verifies payment and you accept delivery.';
      container.appendChild(emptyP);
      return;
    }

    files.forEach((f) => {
      const card = document.createElement('div');
      card.className =
        'p-3 rounded-2xl bg-[#ffffff] border border-[#d4e6dc] hover:border-[#17b978] flex items-center justify-between gap-3 text-xs shadow-2xs transition-colors';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-3 min-w-0 cursor-pointer flex-1';

      const iconWrap = document.createElement('div');
      iconWrap.className =
        'w-10 h-10 rounded-xl bg-[#eefaf3] border border-[#a7dfc0] flex items-center justify-center text-[#0b7a4b] shrink-0';
      iconWrap.innerHTML = '<i class="fa-solid fa-box-archive text-sm"></i>';

      const infoWrap = document.createElement('div');
      infoWrap.className = 'min-w-0 flex-1';
      const titleP = document.createElement('p');
      titleP.className = 'font-bold text-[#0f3325] truncate';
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
        void openFilePreviewModal(f, briefObj || status);
      });

      const rightActions = document.createElement('div');
      rightActions.className = 'flex items-center gap-2 shrink-0';

      if (isUnlocked) {
        // Unlocked ONLY once proof is approved AND order is marked paid in Firestore
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className =
          'px-3 py-1.5 rounded-full bg-[#f4fbf7] hover:bg-[#eefaf3] border border-[#b9d7c7] text-[#0f3325] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer';
        viewBtn.innerHTML = '<i class="fa-solid fa-eye text-[11px] text-[#0b7a4b]"></i><span>View</span>';
        viewBtn.addEventListener('click', () => {
          void openFilePreviewModal(f, briefObj || status);
        });

        const dlBtn = document.createElement('a');
        dlBtn.href = f.category === 'deliverable' ? '#' : f.downloadUrl;
        dlBtn.target = '_blank';
        dlBtn.rel = 'noopener noreferrer';
        if (f.category === 'deliverable' && briefObj) {
          dlBtn.addEventListener('click', async (event) => {
            event.preventDefault();
            const downloadWindow = window.open('about:blank', '_blank');
            try {
              const url = await requestDeliverableDownloadUrl(briefObj.id, f.id);
              if (downloadWindow) downloadWindow.location.replace(url);
              else window.location.assign(url);
            } catch (error) {
              downloadWindow?.close();
              console.error('Secure deliverable download failed:', error);
              showPortalToastNotification({ title: 'Download blocked', body: 'Could not authorize this download. Check payment and delivery status.', briefId: briefObj.id, type: 'status_update' });
            }
          });
        }
        dlBtn.setAttribute('download', f.name);
        dlBtn.className =
          'px-3.5 py-1.5 rounded-full btn-emerald-gradient text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs';
        dlBtn.innerHTML = '<i class="fa-solid fa-download text-[10px]"></i><span>Download</span>';

        rightActions.appendChild(viewBtn);
        rightActions.appendChild(dlBtn);
      } else {
        // Watermarked preview only until approved + marked paid
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className =
          'px-3.5 py-1.5 rounded-full bg-[#ffffff] hover:bg-[#eefaf3] border border-[#8ccaa9] hover:border-[#17b978] text-[#0f3325] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#17b978]';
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
      ? 'bg-[#eefaf3] border-[#a7dfc0] text-[#0f3325]'
      : 'bg-[#ffffff] border-[#d4e6dc] text-[#0f3325]';

    if (m.kind === 'revision_request') {
      bubbleStyle = 'bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]';
    } else if (m.kind === 'delivery_note') {
      bubbleStyle = 'bg-[#fefce8] border-[#fef08a] text-[#854d0e]';
    } else if (m.senderRole === 'admin') {
      bubbleStyle = 'bg-[#f4fbf7] border-[#b9d7c7] text-[#0f3325]';
    }

    bubble.className = `max-w-[88%] sm:max-w-[78%] p-3.5 sm:p-4 rounded-2xl border font-sans text-sm sm:text-[15px] font-normal leading-relaxed shadow-2xs ${bubbleStyle}`;

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-3 mb-1.5 text-xs';

    const authorSpan = document.createElement('span');
    authorSpan.className = 'font-semibold text-[#0b7a4b]';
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
    timeSpan.className = 'text-xs font-normal text-[#567365] tabular-nums shrink-0';
    timeSpan.textContent = formatFullTimestamp(m.createdAt);

    header.appendChild(authorSpan);
    header.appendChild(timeSpan);

    const bodyP = document.createElement('p');
    bodyP.className = 'font-sans text-sm sm:text-[15px] font-normal leading-relaxed whitespace-pre-wrap break-words';
    bodyP.textContent = m.text;

    bubble.appendChild(header);
    bubble.appendChild(bodyP);

    if (m.attachmentUrl && m.attachmentName) {
      const attLink = document.createElement('a');
      attLink.href = m.attachmentUrl;
      attLink.target = '_blank';
      attLink.rel = 'noopener noreferrer';
      attLink.className =
        'mt-2.5 px-3 py-1.5 rounded-lg bg-white border border-[#b9d7c7] hover:border-[#17b978] inline-flex items-center gap-2 text-xs text-[#0b7a4b] font-medium transition-colors';
      attLink.innerHTML = '<i class="fa-solid fa-paperclip"></i><span></span>';
      const span = attLink.querySelector('span');
      if (span) span.textContent = m.attachmentName;
      bubble.appendChild(attLink);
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
                storagePath: '',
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
            'p-4 rounded-2xl border border-[#86d5ab] bg-[#eefaf3] text-xs space-y-1.5';
          paymentTitle.textContent = 'Final Print-Ready Files Unlocked';
          paymentDesc.textContent =
            'Payment has been verified by the admin and delivery has been accepted. Download your final files below.';
          payNowLink?.classList.add('hidden');
        }
      } else {
        if (stateLabelEl) {
          stateLabelEl.textContent = 'Payment Pending';
          stateLabelEl.className = 'text-xs font-semibold text-[#c2410c] whitespace-nowrap shrink-0';
        }
        if (subtextEl) {
          subtextEl.textContent =
            'Delivery accepted. Final print-ready downloads remain locked until admin manually verifies payment.';
        }
        if (paymentBanner && paymentTitle && paymentDesc) {
          paymentBanner.className =
            'p-4 rounded-2xl border border-[#ead7a8] bg-[#fffaf0] text-xs space-y-2.5';
          paymentTitle.textContent = 'Delivery Accepted — Awaiting Admin Payment Verification';
          paymentDesc.textContent =
            'Your delivery acceptance is recorded. Final file downloads stay hidden until the studio admin manually verifies payment.';
          if (payNowLink) {
            const externalPaymentUrl = resolveExternalPaymentUrl(brief.paymentLink);
            if (externalPaymentUrl) {
              payNowLink.href = externalPaymentUrl;
              payNowLink.target = '_blank';
              payNowLink.rel = 'noopener noreferrer';
              const payLabel = payNowLink.querySelector('span');
              if (payLabel) payLabel.textContent = 'Pay Now';
              payNowLink.classList.remove('hidden');
            } else {
              payNowLink.removeAttribute('href');
              payNowLink.classList.add('hidden');
              paymentDesc.textContent =
                'A valid external HTTPS payment link is not available yet. Contact the studio to request payment instructions.';
            }
          }
        }
      }
    }
  }

  async function openFilePreviewModal(file: BriefFileRecord, briefOrStatus: BriefRecord | string): Promise<void> {
    const owningBrief = typeof briefOrStatus === 'string' ? null : briefOrStatus;
    if (file.category === 'deliverable') {
      if (!owningBrief || !canDownloadFinalFiles(owningBrief)) {
        showPortalToastNotification({ title: 'Download blocked', body: 'Final files require verified payment and accepted delivery.', briefId: owningBrief?.id || '', type: 'status_update' });
        return;
      }
      try {
        const downloadUrl = await requestDeliverableDownloadUrl(owningBrief.id, file.id);
        file = { ...file, downloadUrl };
      } catch (error) {
        console.error('Secure deliverable preview failed:', error);
        showPortalToastNotification({ title: 'Download blocked', body: 'Could not authorize the final file. Check payment and delivery status.', briefId: owningBrief.id, type: 'status_update' });
        return;
      }
    }
    const modal = document.getElementById('filePreviewModal');
    const nameEl = document.getElementById('modalPreviewFileName');
    const metaEl = document.getElementById('modalPreviewMeta');
    const bodyEl = document.getElementById('modalPreviewBody');
    const dlLink = document.getElementById('modalPreviewDownloadLink') as HTMLAnchorElement | null;
    if (!modal || !nameEl || !bodyEl) return;

    const briefObj = typeof briefOrStatus === 'string' ? null : briefOrStatus;
    const isUnlocked = briefObj ? canDownloadFinalFiles(briefObj) : false;

    nameEl.textContent = file.name;
    if (metaEl) {
      metaEl.textContent = `${formatFileSize(file.sizeBytes)} · ${formatRelativeOrDate(file.createdAt)}`;
    }

    if (dlLink) {
      if (isUnlocked && isValidExternalHttpsUrl(file.downloadUrl)) {
        dlLink.href = file.downloadUrl;
        dlLink.setAttribute('download', file.name);
        dlLink.classList.remove('hidden');
      } else {
        dlLink.removeAttribute('href');
        dlLink.classList.add('hidden');
      }
    }

    const isImg =
      (file.contentType && file.contentType.startsWith('image/')) ||
      /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(file.name);
    const isPdf =
      (file.contentType && file.contentType.includes('pdf')) ||
      file.name.toLowerCase().endsWith('.pdf');

    bodyEl.innerHTML = '';
    if (isImg) {
      const stage = document.createElement('div');
      stage.className = 'relative inline-block max-w-full overflow-hidden rounded-xl select-none';
      const img = document.createElement('img');
      img.src = file.downloadUrl;
      img.alt = file.name;
      img.referrerPolicy = 'no-referrer';
      img.draggable = false;
      img.oncontextmenu = () => false;
      img.className = 'max-h-[65vh] max-w-full object-contain rounded-xl shadow-md pointer-events-none select-none';
      stage.appendChild(img);
      bodyEl.appendChild(stage);
    } else if (isPdf && isUnlocked) {
      const iframe = document.createElement('iframe');
      iframe.src = `${file.downloadUrl}#toolbar=0`;
      iframe.className = 'w-full h-[65vh] rounded-xl border border-[#d4e6dc]';
      bodyEl.appendChild(iframe);
    } else {
      const card = document.createElement('div');
      card.className = 'p-8 text-center space-y-3';
      const iconBox = document.createElement('div');
      iconBox.className =
        'w-16 h-16 rounded-2xl bg-[#eefaf3] border border-[#a7dfc0] text-[#0b7a4b] mx-auto flex items-center justify-center';
      iconBox.innerHTML = '<i class="fa-solid fa-box-archive text-2xl"></i>';
      const heading = document.createElement('h4');
      heading.className = 'font-display text-base font-bold text-[#0f3325]';
      heading.textContent = file.name;
      const descP = document.createElement('p');
      descP.className = 'text-xs text-[#567365] max-w-sm mx-auto';
      descP.textContent = isUnlocked
        ? `Production artwork file (${formatFileSize(file.sizeBytes)}). Click the Download button above to inspect this file.`
        : 'Proof preview only. Final print-ready downloads stay locked until admin verifies payment and you accept delivery.';
      card.append(iconBox, heading, descP);
      bodyEl.appendChild(card);
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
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
  }

  async function downloadAllDeliverableFiles(): Promise<void> {
    if (!currentDeliverablesList || !currentDeliverablesList.length) return;
    const activeBrief = briefs.find((b) => b.id === selectedBriefId);
    if (!activeBrief || !canDownloadFinalFiles(activeBrief)) {
      return;
    }
    const label = document.getElementById('downloadAllBtnLabel');
    const btn = document.getElementById('downloadAllDeliverablesBtn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;

    const total = currentDeliverablesList.length;
    for (let i = 0; i < total; i++) {
      const f = currentDeliverablesList[i];
      if (label) label.textContent = `Downloading ${i + 1} of ${total}...`;
      try {
        const downloadUrl = await requestDeliverableDownloadUrl(activeBrief.id, f.id);
        const response = await fetch(downloadUrl, { mode: 'cors' });
        if (!response.ok) throw new Error('Fetch failed');
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = f.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      } catch (_err) {
        const link = document.createElement('a');
        link.href = await requestDeliverableDownloadUrl(activeBrief.id, f.id);
        link.download = f.name;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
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
    if (!brief) return;
    if (canDownloadFinalFiles(brief) && currentDeliverablesList.length > 0) {
      openFilePreviewModal(currentDeliverablesList[0], brief);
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
          storagePath: '',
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

  // Optional Payment Confirmation Form Handlers (client cannot verify payment status)
  togglePaymentConfirmBtn?.addEventListener('click', () => {
    if (!paymentConfirmForm) return;
    const isHidden = paymentConfirmForm.classList.contains('hidden');
    paymentConfirmForm.classList.toggle('hidden', !isHidden);
    if (paymentConfirmErrorEl) paymentConfirmErrorEl.classList.add('hidden');
    if (isHidden) {
      paymentConfirmRefInput?.focus();
    }
  });

  paymentConfirmCancelBtn?.addEventListener('click', () => {
    paymentConfirmForm?.classList.add('hidden');
    if (paymentConfirmErrorEl) paymentConfirmErrorEl.classList.add('hidden');
  });

  paymentConfirmForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmittingPaymentConfirmation) return;

    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser) || isOrderPaymentVerified(brief)) {
      return;
    }
    const activeUser = currentUser;
    if (!activeUser) return;

    const receiptFile = paymentConfirmFileInput?.files?.[0] || null;
    if (receiptFile) {
      const fileCheck = validateClientUploadFile(receiptFile, { allowedKinds: 'receipt' });
      if (!fileCheck.valid) {
        if (paymentConfirmErrorEl) {
          paymentConfirmErrorEl.textContent = fileCheck.error;
          paymentConfirmErrorEl.classList.remove('hidden');
        }
        return;
      }
    }

    const sanitized = sanitizePaymentConfirmationInput(
      paymentConfirmRefInput?.value || '',
      paymentConfirmNoteInput?.value || '',
      Boolean(receiptFile)
    );
    if (!sanitized.valid) {
      if (paymentConfirmErrorEl) {
        paymentConfirmErrorEl.textContent = sanitized.error;
        paymentConfirmErrorEl.classList.remove('hidden');
      }
      paymentConfirmRefInput?.focus();
      return;
    }

    isSubmittingPaymentConfirmation = true;
    if (paymentConfirmSubmitBtn) paymentConfirmSubmitBtn.disabled = true;
    if (paymentConfirmSubmitLabel) paymentConfirmSubmitLabel.textContent = 'Submitting...';
    if (paymentConfirmErrorEl) paymentConfirmErrorEl.classList.add('hidden');

    try {
      let attachmentName = '';
      let attachmentUrl = '';
      if (receiptFile) {
        const uploaded = await uploadFileToPortalStorage(
          receiptFile,
          brief.clientUid,
          brief.id,
          'reference'
        );
        attachmentName = receiptFile.name.slice(0, 200);
        attachmentUrl = uploaded.downloadUrl.slice(0, 2000);

        const fileId = generateSafeId('file');
        await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
          briefId: brief.id,
          clientUid: brief.clientUid,
          uploadedByUid: activeUser.uid,
          uploadedByRole: 'client',
          category: 'reference',
          name: attachmentName,
          sizeBytes: Math.min(52428800, Math.max(0, receiptFile.size || 0)),
          contentType: (receiptFile.type || 'application/octet-stream').slice(0, 120),
          downloadUrl: attachmentUrl,
          storagePath: uploaded.storagePath.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      }

      const { messageText, lastUpdateSummary } = buildClientPaymentConfirmationMessage(
        sanitized.reference,
        sanitized.note,
        attachmentName
      );

      const msgId = generateSafeId('msg');
      const batch = writeBatch(db);
      batch.set(doc(db, 'briefs', brief.id, 'messages', msgId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        senderUid: activeUser.uid,
        senderName: (activeUser.displayName || 'Client').slice(0, 120),
        senderRole: 'client',
        kind: 'message',
        text: messageText,
        attachmentName,
        attachmentUrl,
        createdAt: serverTimestamp(),
      });
      if (brief.status !== 'Order Completed') {
        batch.update(doc(db, 'briefs', brief.id), {
          lastUpdateSummary,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'status_update',
        status: normalizeBriefStatus(brief.status),
        title: 'Payment confirmation submitted',
        body: `“${brief.title}”: ${lastUpdateSummary}`,
      });

      paymentConfirmForm.reset();
      paymentConfirmForm.classList.add('hidden');
      if (paymentConfirmedNotice) {
        paymentConfirmedNotice.classList.remove('hidden');
        if (paymentConfirmedNoticeText) {
          paymentConfirmedNoticeText.textContent = `${lastUpdateSummary} Studio admin will manually verify your payment before production begins.`;
        }
      }
      showToastNotification({
        id: `payment-confirm-${brief.id}-${Date.now()}`,
        variant: 'success',
        title: 'Payment confirmation sent',
        message: 'Your confirmation has been shared with the admin for manual verification.',
        durationMs: 6000,
      });
    } catch (err) {
      if (paymentConfirmErrorEl) {
        paymentConfirmErrorEl.textContent =
          'Could not submit payment confirmation. Please check your connection and try again.';
        paymentConfirmErrorEl.classList.remove('hidden');
      }
      logSnapshotErrorSafely(err, OperationType.WRITE, `briefs/${brief.id}/messages`);
    } finally {
      isSubmittingPaymentConfirmation = false;
      if (paymentConfirmSubmitBtn) paymentConfirmSubmitBtn.disabled = false;
      if (paymentConfirmSubmitLabel) paymentConfirmSubmitLabel.textContent = 'Send Payment Confirmation';
    }
  });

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
      let attachmentUrl = '';
      let attachmentName = '';
      if (revFile) {
        const uploadRes = await uploadFileToPortalStorage(
          revFile,
          brief.clientUid,
          brief.id,
          'reference'
        );
        attachmentUrl = uploadRes.downloadUrl.slice(0, 2000);
        attachmentName = revFile.name.slice(0, 200);
        const fileId = generateSafeId('file');
        await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
          briefId: brief.id,
          clientUid: brief.clientUid,
          uploadedByUid: activeUser.uid,
          uploadedByRole: 'client',
          category: 'reference',
          name: attachmentName,
          sizeBytes: Math.min(52428800, Math.max(0, revFile.size || 0)),
          contentType: (revFile.type || 'application/octet-stream').slice(0, 120),
          downloadUrl: attachmentUrl,
          storagePath: uploadRes.storagePath.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      }

      const msgId = generateSafeId('msg');
      const batch = writeBatch(db);
      batch.update(doc(db, 'briefs', brief.id), {
        ...buildClientRevisionUpdatePayload(sanitized.note),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'briefs', brief.id, 'messages', msgId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        senderUid: activeUser.uid,
        senderName: (activeUser.displayName || 'Client').slice(0, 120),
        senderRole: 'client',
        kind: 'revision_request',
        text: sanitized.note,
        attachmentName,
        attachmentUrl,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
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
        proofRevisionError.textContent = 'Could not submit revision note. Please check your connection and retry.';
        proofRevisionError.classList.remove('hidden');
      }
      logSnapshotErrorSafely(err, OperationType.UPDATE, `briefs/${brief.id}`);
    } finally {
      isSubmittingRevision = false;
      if (proofRevisionSubmitBtn) proofRevisionSubmitBtn.disabled = false;
      if (proofRevisionSubmitLabel) proofRevisionSubmitLabel.textContent = 'Submit Revision';
    }
  });

  proofApproveUnlockBtn?.addEventListener('click', async () => {
    if (isAcceptingDelivery) return;
    const brief = briefs.find((b) => b.id === selectedBriefId);
    if (!brief || !isClientRecordOwner(brief, currentUser) || !isReviewStageStatus(brief.status)) {
      return;
    }
    const activeUser = currentUser;
    if (!activeUser) return;

    const isPaid = isOrderPaymentVerified(brief);
    isAcceptingDelivery = true;
    proofApproveUnlockBtn.disabled = true;
    if (proofApproveUnlockLabel) proofApproveUnlockLabel.textContent = 'Accepting Delivery...';
    if (proofActionFeedback) proofActionFeedback.classList.add('hidden');

    try {
      const msgId = generateSafeId('msg');
      const batch = writeBatch(db);
      batch.update(doc(db, 'briefs', brief.id), {
        ...buildClientAcceptDeliveryPayload(isPaid),
        proofApprovedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'briefs', brief.id, 'messages', msgId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        senderUid: activeUser.uid,
        senderName: (activeUser.displayName || 'Client').slice(0, 120),
        senderRole: 'client',
        kind: 'delivery_note',
        text: isPaid
          ? 'Delivery accepted by client. Final print-ready files unlocked.'
          : 'Delivery accepted by client. Final files remain locked until admin verifies payment.',
        attachmentName: '',
        attachmentUrl: '',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'delivery_accepted',
        status: 'Order Completed',
        title: 'Delivery accepted by client',
        body: `“${brief.title}” delivery was accepted${isPaid ? ' (paid — final files unlocked).' : ' (awaiting payment verification).'}.`,
      });

      showToastNotification({
        id: `proof-approved-${brief.id}`,
        variant: 'success',
        title: isPaid ? 'Delivery accepted & final files unlocked' : 'Delivery accepted',
        message: isPaid
          ? 'Your final print-ready files are now unlocked for download below.'
          : 'Your acceptance is saved. Final downloads will unlock once admin verifies payment.',
        durationMs: 6500,
      });
    } catch (err) {
      if (proofActionFeedback) {
        proofActionFeedback.textContent = 'Could not accept delivery. Please check your connection and retry.';
        proofActionFeedback.className = 'text-xs font-medium text-[#dc2626] block';
      }
      logSnapshotErrorSafely(err, OperationType.UPDATE, `briefs/${brief.id}`);
    } finally {
      isAcceptingDelivery = false;
      proofApproveUnlockBtn.disabled = false;
      if (proofApproveUnlockLabel) proofApproveUnlockLabel.textContent = 'Accept Delivery';
    }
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
      let attachmentUrl = '';
      let attachmentName = '';
      if (file) {
        const uploadRes = await uploadFileToPortalStorage(file, activeUser.uid, brief.id, 'reference');
        attachmentUrl = uploadRes.downloadUrl.slice(0, 2000);
        attachmentName = file.name.slice(0, 200);
        const fileId = generateSafeId('file');
        await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
          briefId: brief.id,
          clientUid: brief.clientUid,
          uploadedByUid: activeUser.uid,
          uploadedByRole: 'client',
          category: 'reference',
          name: attachmentName,
          sizeBytes: Math.min(52428800, Math.max(0, file.size || 0)),
          contentType: (file.type || 'application/octet-stream').slice(0, 120),
          downloadUrl: attachmentUrl,
          storagePath: uploadRes.storagePath.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      }

      const msgId = generateSafeId('msg');
      const batch = writeBatch(db);
      batch.update(doc(db, 'briefs', brief.id), {
        ...buildClientRevisionUpdatePayload(sanitized.note),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'briefs', brief.id, 'messages', msgId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        senderUid: activeUser.uid,
        senderName: (activeUser.displayName || 'Client').slice(0, 120),
        senderRole: 'client',
        kind: 'revision_request',
        text: sanitized.note,
        attachmentName,
        attachmentUrl,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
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
        revisionModalError.textContent = 'Could not submit revision request. Please check your connection and retry.';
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
      const notes = acceptModalNotes?.value.trim() || '';
      const msgId = generateSafeId('msg');
      const batch = writeBatch(db);
      batch.update(doc(db, 'briefs', brief.id), {
        ...buildClientAcceptDeliveryPayload(isPaid),
        proofApprovedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'briefs', brief.id, 'messages', msgId), {
        briefId: brief.id,
        clientUid: brief.clientUid,
        senderUid: activeUser.uid,
        senderName: (activeUser.displayName || 'Client').slice(0, 120),
        senderRole: 'client',
        kind: 'delivery_note',
        text: notes
          ? `Delivery accepted and approved by client: ${notes.slice(0, 1800)}`
          : isPaid
          ? 'Delivery accepted and approved by client. Final print files unlocked.'
          : 'Delivery accepted by client. Final files remain locked until admin verifies payment.',
        attachmentName: '',
        attachmentUrl: '',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await emitPortalNotification({
        briefId: brief.id,
        briefTitle: brief.title,
        clientUid: brief.clientUid,
        actorRole: 'client',
        recipientRole: 'admin',
        recipientUid: 'studio_admin',
        type: 'delivery_accepted',
        status: 'Order Completed',
        title: 'Order completed',
        body: `“${brief.title}” delivery accepted by client.`,
      });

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
        acceptModalError.textContent = 'Could not accept delivery. Please check your connection and retry.';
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
        triggerGoogleSignIn();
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
          fileDropzone.classList.add('border-[#17b978]', 'bg-[#eefaf3]');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        fileDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          fileDropzone.classList.remove('border-[#17b978]', 'bg-[#eefaf3]');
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
          triggerGoogleSignIn();
        } else if (feedbackEl) {
          feedbackEl.className =
            'p-3 rounded-xl text-xs font-medium bg-[#fff7ed] text-[#9a3412] border border-[#fed7aa] block';
          feedbackEl.textContent = 'A verified email account is required before submitting a brief.';
        }
        return;
      }

      const clientName = (
        clientNameInput?.value.trim() ||
        currentUser.displayName ||
        'Client'
      ).slice(0, 120);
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
        const unpaidBrief = await checkOutstandingPayment(currentUser.uid);
        if (unpaidBrief) {
          closeModal();
          showOutstandingPaymentModal(unpaidBrief);
          return;
        }

        const rawTitle = titleInput?.value.trim() || '';
        const title = (rawTitle || (service ? `${service} - ${clientName}` : `Print Production - ${clientName}`)).slice(0, 160);
        briefId = generateSafeId('brief');

        const modalBriefPayload = buildBriefFirestorePayload({
          clientUid: currentUser.uid,
          clientName,
          clientEmail: currentUser.email || '',
          title: title.slice(0, 160),
          description: desc.slice(0, 3000),
          serviceCategory: service.slice(0, 120),
          printMethod: '',
          specs: '',
          numberOfItems: itemsVal,
          artworkComplexity: complexityVal,
        });

        await setDoc(doc(db, 'briefs', briefId), {
          ...modalBriefPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void sendBriefReceivedEmail({
          briefId,
          title: title.slice(0, 160),
          description: desc.slice(0, 3000),
          clientName,
          clientEmail: (currentUser.email || '').slice(0, 180),
          serviceCategory: service.slice(0, 120),
          printMethod: '',
          specs: '',
          numberOfItems: itemsVal,
          artworkComplexity: complexityVal,
        });

        // Upload reference files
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
              const { downloadUrl, storagePath } = await uploadFileToPortalStorage(
                file,
                currentUser.uid,
                briefId,
                'reference'
              );
              const fileId = generateSafeId('file');
              await setDoc(doc(db, 'briefs', briefId, 'files', fileId), {
                briefId,
                clientUid: currentUser.uid,
                uploadedByUid: currentUser.uid,
                uploadedByRole: 'client',
                category: 'reference',
                name: file.name.slice(0, 200),
                sizeBytes: Math.min(52428800, Math.max(0, file.size || 0)),
                contentType: (file.type || 'application/octet-stream').slice(0, 120),
                downloadUrl: downloadUrl.slice(0, 2000),
                storagePath: storagePath.slice(0, 500),
                createdAt: serverTimestamp(),
              });
            } catch (fileErr) {
              console.warn('Modal file upload warning:', fileErr);
            }
          }
        }

        // Create initial message
        try {
          const msgId = generateSafeId('msg');
          await setDoc(doc(db, 'briefs', briefId, 'messages', msgId), {
            briefId,
            clientUid: currentUser.uid,
            senderUid: currentUser.uid,
            senderName: clientName,
            senderRole: 'client',
            kind: 'message',
            text: desc.slice(0, 2000),
            attachmentName: '',
            attachmentUrl: '',
            createdAt: serverTimestamp(),
          });
        } catch (_mErr) {
          // Ignore
        }

        // Notify studio admin
        await emitPortalNotification({
          briefId,
          briefTitle: title.slice(0, 160),
          clientUid: currentUser.uid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: 'brief_submitted',
          status: 'Brief Submitted',
          title: 'New brief submitted',
          body: formatBriefSummaryWithSpecs(title.slice(0, 160), clientName, itemsVal, complexityVal),
        });

        selectedBriefId = briefId;
        window.history.replaceState({}, '', `brief.html?brief=${briefId}`);
        closeModal();
        showToastNotification({
          id: `brief-submitted-${briefId}`,
          variant: 'success',
          title: `Brief submitted: ${title}`,
          message: 'Your project brief has been saved and is now under studio review.',
          durationMs: 6500,
          action: {
            label: 'View Brief',
            onClick: () => navigateToBriefOrder(briefId),
          },
        });
      } catch (err) {
        if (feedbackEl) {
          feedbackEl.className =
            'p-3 rounded-xl text-xs font-medium bg-[#fef2f2] text-[#991b1b] border border-[#ef4444]/60 block';
          feedbackEl.textContent = 'Could not save brief. Please check your connection and retry.';
        }
        handleFirestoreError(err, OperationType.CREATE, briefId ? `briefs/${briefId}` : 'briefs');
      } finally {
        isSubmittingModalBrief = false;
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'Submit Brief';
        if (submitIcon) submitIcon.className = 'fa-solid fa-paper-plane text-xs';
        if (progressWrap) progressWrap.classList.add('hidden');
      }
    });
  }

  initNewBriefModal();

  // ==========================================================================
  // Client Review Section Handlers & Firestore Sync
  // ==========================================================================
  function subscribeToBriefReviews(brief: BriefRecord): void {
    if (reviewsUnsub) {
      reviewsUnsub();
      reviewsUnsub = null;
    }
    if (!currentUser) return;

    const reviewsCol = collection(db, 'briefs', brief.id, 'reviews');
    const q = query(reviewsCol, where('clientUid', '==', currentUser.uid));

    reviewsUnsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const docSnap = snap.docs[0];
          const d = docSnap.data();
          currentBriefReview = {
            id: docSnap.id,
            rating: typeof d.rating === 'number' ? d.rating : 5,
            headline: typeof d.headline === 'string' ? d.headline : '',
            comment: typeof d.comment === 'string' ? d.comment : '',
            createdAt: d.createdAt || null,
            updatedAt: d.updatedAt || null,
          };
          renderSavedReview(currentBriefReview);
        } else {
          currentBriefReview = null;
          showReviewForm(true);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `briefs/${brief.id}/reviews`);
      }
    );
  }

  function renderSavedReview(rev: {
    rating: number;
    headline?: string;
    comment: string;
    createdAt?: Timestamp | null;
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
          ? 'border-[#17b978] bg-[#eefaf3] text-[#17b978]'
          : 'border-[#d4e6dc] bg-[#f4fbf7] hover:border-[#17b978] text-[#94b2a2]'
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
      if (!brief || !currentUser) return;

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

      try {
        if (isEditing) {
          await updateDoc(doc(db, 'briefs', brief.id, 'reviews', reviewId), {
            rating: selectedRating,
            headline,
            comment: comment.slice(0, 1500),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'briefs', brief.id, 'reviews', reviewId), {
            briefId: brief.id,
            clientUid: currentUser.uid,
            clientName: (currentUser.displayName || 'Client').slice(0, 120),
            rating: selectedRating,
            headline,
            comment: comment.slice(0, 1500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await updateDoc(doc(db, 'briefs', brief.id), {
          lastUpdateSummary: `Client submitted a ${selectedRating}-star review.`,
          updatedAt: serverTimestamp(),
        });

        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: brief.title,
          clientUid: brief.clientUid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: 'client_review',
          status: 'Order Completed',
          title: 'Client review received',
          body: `“${brief.title}” received a ${selectedRating}-star review.`,
        });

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
          reviewErrorEl.textContent = 'Could not submit review. Please verify your connection or retry.';
        }
        handleFirestoreError(err, OperationType.WRITE, `briefs/${brief.id}/reviews/${reviewId}`);
      } finally {
        if (reviewSubmitBtn) reviewSubmitBtn.disabled = false;
      }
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
          messageAttachInput.value = '';
          messageAttachLabel.textContent = 'Attach';
          return;
        }
        if (messageErrorEl) messageErrorEl.classList.add('hidden');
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
          messageErrorEl.textContent = 'Please enter a message before sending.';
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
            messageErrorEl.classList.remove('hidden');
          }
          return;
        }
      }

      isSendingMessage = true;
      if (messageErrorEl) messageErrorEl.classList.add('hidden');
      if (messageSendBtn) messageSendBtn.disabled = true;

      let attachmentName = '';
      let attachmentUrl = '';

      try {
        if (attachedFile) {
          const uploaded = await uploadFileToPortalStorage(
            attachedFile,
            brief.clientUid,
            brief.id,
            'reference'
          );
          attachmentName = attachedFile.name.slice(0, 200);
          attachmentUrl = uploaded.downloadUrl.slice(0, 2000);

          const fileId = generateSafeId('file');
          await setDoc(doc(db, 'briefs', brief.id, 'files', fileId), {
            briefId: brief.id,
            clientUid: brief.clientUid,
            uploadedByUid: currentUser.uid,
            uploadedByRole: 'client',
            category: 'reference',
            name: attachmentName,
            sizeBytes: Math.min(52428800, Math.max(0, attachedFile.size || 0)),
            contentType: (attachedFile.type || 'application/octet-stream').slice(0, 120),
            downloadUrl: attachmentUrl,
            storagePath: uploaded.storagePath.slice(0, 500),
            createdAt: serverTimestamp(),
          });
        }

        const senderName = (currentUser.displayName || 'Client').slice(0, 120);
        const bodyText = (text || `Attached file: ${attachedFile?.name || 'file'}`).slice(0, 2000);

        const msgId = generateSafeId('msg');
        await setDoc(doc(db, 'briefs', brief.id, 'messages', msgId), {
          briefId: brief.id,
          clientUid: brief.clientUid,
          senderUid: currentUser.uid,
          senderName,
          senderRole: 'client',
          kind: 'message',
          text: bodyText,
          attachmentName,
          attachmentUrl,
          createdAt: serverTimestamp(),
        });

        if (brief.status !== 'Order Completed') {
          await updateDoc(doc(db, 'briefs', brief.id), {
            lastUpdateSummary: `Client message: "${bodyText.slice(0, 110)}${
              bodyText.length > 110 ? '...' : ''
            }"`,
            updatedAt: serverTimestamp(),
          });
        }

        await emitPortalNotification({
          briefId: brief.id,
          briefTitle: brief.title,
          clientUid: brief.clientUid,
          actorRole: 'client',
          recipientRole: 'admin',
          recipientUid: 'studio_admin',
          type: attachedFile ? 'file_upload' : 'message',
          status: brief.status,
          title: attachedFile ? 'Client shared an attachment' : 'New client message',
          body: `“${brief.title}”: ${bodyText.slice(0, 140)}`,
        });

        messageInput.value = '';
        if (messageAttachInput) messageAttachInput.value = '';
        if (messageAttachLabel) messageAttachLabel.textContent = 'Attach';
      } catch (err) {
        if (messageErrorEl) {
          messageErrorEl.textContent =
            'Could not send message or upload attachment. Please check your connection and try again.';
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
      cleanupSubscriptions();
      if (authVerificationNotice) authVerificationNotice.classList.add('hidden');
      if (authPromptSection) authPromptSection.classList.remove('hidden');
      if (workspaceSection) workspaceSection.classList.add('hidden');
      return;
    }

    if (!isVerifiedClientIdentity(user)) {
      cleanupSubscriptions();
      if (authVerificationNotice) authVerificationNotice.classList.remove('hidden');
      if (authPromptSection) authPromptSection.classList.remove('hidden');
      if (workspaceSection) workspaceSection.classList.add('hidden');
      return;
    }

    if (authVerificationNotice) authVerificationNotice.classList.add('hidden');
    if (authPromptSection) authPromptSection.classList.add('hidden');
    if (workspaceSection) workspaceSection.classList.remove('hidden');

    subscribeToBriefsList();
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

