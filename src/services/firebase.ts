import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { ConceptCard, DisciplineId, MasteryStatus, MotifId } from '../types/atlas';
import {
  decodeBridgeTerm,
  decodeMilestone,
  sanitizeCardForFirestore,
  sanitizeId,
} from '../utils/knowledgeLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Ensures /users/{uid} root document exists before subcollection card writes (Master Gate invariant).
 */
export async function ensureUserProfile(user: User): Promise<void> {
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const existing = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || '探索者').slice(0, 80);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existing.data().displayName !== displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCards(uid: string): Promise<ConceptCard[]> {
  const safeUid = sanitizeId(uid);
  const collectionPath = `users/${safeUid}/cards`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'cards'),
      where('ownerId', '==', safeUid),
      limit(100)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap, idx) => {
      const data = docSnap.data();
      const angle = (idx * 137.5 * Math.PI) / 180;
      const radius = 18 + (idx % 4) * 7;
      const posX = Math.max(12, Math.min(88, Math.round(50 + Math.cos(angle) * radius)));
      const posY = Math.max(14, Math.min(86, Math.round(50 + Math.sin(angle) * radius)));

      return {
        id: String(data.id ?? docSnap.id),
        title: String(data.title ?? ''),
        englishName: String(data.englishName ?? ''),
        discipline: (data.discipline as DisciplineId) ?? 'systems',
        motif: (data.motif as MotifId) ?? 'aggregation',
        coreIntuition: String(data.coreIntuition ?? ''),
        visualSummary: String(data.visualSummary ?? ''),
        diagramSteps: Array.isArray(data.diagramSteps) ? data.diagramSteps.map(String) : [],
        bridges: Array.isArray(data.bridgeTerms)
          ? data.bridgeTerms.map((item: unknown) => decodeBridgeTerm(String(item)))
          : [],
        historyMilestones: Array.isArray(data.historyMilestones)
          ? data.historyMilestones.map((item: unknown) => decodeMilestone(String(item)))
          : [],
        relatedIds: [],
        pos: { x: posX, y: posY },
        personalNote: String(data.personalNote ?? ''),
        mastery: (data.mastery as MasteryStatus) ?? 'learning',
        isCustom: Boolean(data.isCustom),
        savedInCloud: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionPath);
  }
}

export async function upsertUserCard(user: User, card: ConceptCard): Promise<void> {
  const uid = sanitizeId(user.uid);
  await ensureUserProfile(user);
  const sanitized = sanitizeCardForFirestore(card, uid);
  const cardPath = `users/${uid}/cards/${sanitized.id}`;
  const cardRef = doc(db, 'users', uid, 'cards', sanitized.id);

  try {
    const existing = await getDoc(cardRef);
    if (!existing.exists()) {
      await setDoc(cardRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(cardRef, {
        title: sanitized.title,
        englishName: sanitized.englishName,
        discipline: sanitized.discipline,
        motif: sanitized.motif,
        coreIntuition: sanitized.coreIntuition,
        visualSummary: sanitized.visualSummary,
        diagramSteps: sanitized.diagramSteps,
        bridgeTerms: sanitized.bridgeTerms,
        historyMilestones: sanitized.historyMilestones,
        personalNote: sanitized.personalNote,
        mastery: sanitized.mastery,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cardPath);
  }
}

export async function updateCardStudyState(
  user: User,
  card: ConceptCard,
  personalNote: string,
  mastery: MasteryStatus
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const cardId = sanitizeId(card.id);
  const cardPath = `users/${uid}/cards/${cardId}`;
  const cardRef = doc(db, 'users', uid, 'cards', cardId);

  try {
    const existing = await getDoc(cardRef);
    if (!existing.exists()) {
      await upsertUserCard(user, { ...card, personalNote, mastery });
      return;
    }
    await updateDoc(cardRef, {
      personalNote: personalNote.slice(0, 1500),
      mastery,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, cardPath);
  }
}

export async function deleteUserCard(user: User, cardId: string): Promise<void> {
  const uid = sanitizeId(user.uid);
  const safeCardId = sanitizeId(cardId);
  const cardPath = `users/${uid}/cards/${safeCardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cards', safeCardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, cardPath);
  }
}
