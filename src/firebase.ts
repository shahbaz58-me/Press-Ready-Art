import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  query,
  where,
  limit,
  getDocs,
  onSnapshot,
  setDoc,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import blueprint from '../firebase-blueprint.json';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export const BLUEPRINT_CONSTRAINTS = {
  idPattern: new RegExp(blueprint.entities.Brief.properties.id.pattern),
  briefTitleMin: blueprint.entities.Brief.properties.title.minLength,
  briefTitleMax: blueprint.entities.Brief.properties.title.maxLength,
  briefDescriptionMax: blueprint.entities.Brief.properties.description.maxLength,
  serviceCategoryMax: blueprint.entities.Brief.properties.serviceCategory.maxLength,
  messageBodyMax: blueprint.entities.BriefMessage.properties.body.maxLength,
} as const;

export function sanitizeBriefInput(input: {
  title: string;
  description: string;
  serviceCategory: string;
}) {
  const title = input.title.trim().slice(0, BLUEPRINT_CONSTRAINTS.briefTitleMax);
  const description = input.description.trim().slice(0, BLUEPRINT_CONSTRAINTS.briefDescriptionMax);
  const serviceCategory = input.serviceCategory
    .trim()
    .slice(0, BLUEPRINT_CONSTRAINTS.serviceCategoryMax);
  if (title.length < BLUEPRINT_CONSTRAINTS.briefTitleMin) {
    throw new Error(`Brief title must be at least ${BLUEPRINT_CONSTRAINTS.briefTitleMin} characters.`);
  }
  if (!description || !serviceCategory) {
    throw new Error('Description and service category are required.');
  }
  return { title, description, serviceCategory };
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

export function subscribeToAuthState(
  callback: (state: { authReady: boolean; user: User | null }) => void
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    callback({ authReady: true, user });
  });
}

export interface FirebaseBriefRecord {
  id: string;
  clientUid: string;
  title: string;
  description: string;
  serviceCategory: string;
  status: string;
  paymentStatus: string;
}

export async function listUserBriefs(): Promise<FirebaseBriefRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const pathForGetDocs = 'briefs';
  try {
    const q = query(
      collection(db, pathForGetDocs),
      where('clientUid', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => docSnap.data() as FirebaseBriefRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForGetDocs);
  }
}

export function subscribeUserBriefs(
  uid: string,
  onData: (briefs: FirebaseBriefRecord[]) => void
): Unsubscribe {
  const pathForOnSnapshot = 'briefs';
  const liveQuery = query(
    collection(db, pathForOnSnapshot),
    where('clientUid', '==', uid),
    limit(50)
  );
  return onSnapshot(
    liveQuery,
    (snapshot) => {
      onData(snapshot.docs.map((docSnap) => docSnap.data() as FirebaseBriefRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, pathForOnSnapshot);
    }
  );
}

export async function createUserBrief(
  briefId: string,
  input: { title: string; description: string; serviceCategory: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required before creating a brief.');
  }
  if (!BLUEPRINT_CONSTRAINTS.idPattern.test(briefId) || briefId.length > 128) {
    throw new Error('Invalid brief identifier.');
  }
  const clean = sanitizeBriefInput(input);
  const pathForWrite = `briefs/${briefId}`;
  try {
    await setDoc(doc(db, 'briefs', briefId), {
      id: briefId,
      clientUid: uid,
      title: clean.title,
      description: clean.description,
      serviceCategory: clean.serviceCategory,
      status: 'Brief Submitted',
      paymentStatus: 'unpaid',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, pathForWrite);
  }
}
