/* Робота з Firebase. Цей модуль вантажиться окремо й лише коли Firebase налаштовано. */
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth';
import {
  collection, doc, getDoc, getFirestore, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager, setDoc,
  type Firestore,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = 'uk';

let db: Firestore;
try {
  // кеш у браузері: дані відкриваються без інтернету, а зміни відправляються, щойно зв'язок з'явиться
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  db = getFirestore(app);
}

export interface CloudUser {
  uid: string;
  email: string | null;
  name: string | null;
  photo: string | null;
}

export function watchUser(cb: (u: CloudUser | null) => void) {
  return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL } : null));
}

export async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // вікно заблоковане (буває у встановленому застосунку) — входимо через перехід на сторінку Google
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}
export const signInEmail = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const signUpEmail = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);

/* ---------- дані: users/{uid}/sync/{book|plan|tastings} = { json, updatedAt } ---------- */

export const PARTS = ['book', 'plan', 'tastings'] as const;
export type Part = (typeof PARTS)[number];
export type Parts = Record<Part, string | null>;

/** Стежить за трьома частинами даних; викликає cb, коли відомі всі три. */
export function watchParts(
  uid: string,
  cb: (parts: Parts, info: { pending: boolean; fromCache: boolean }) => void,
  onError: (e: unknown) => void,
) {
  const parts: Parts = { book: null, plan: null, tastings: null };
  const loaded = new Set<Part>();
  const pending: Record<string, boolean> = {};
  const cache: Record<string, boolean> = {};
  const unsubs = PARTS.map((p) =>
    onSnapshot(
      doc(db, 'users', uid, 'sync', p),
      { includeMetadataChanges: true },
      (snap) => {
        parts[p] = snap.exists() ? ((snap.data().json as string) ?? null) : null;
        pending[p] = snap.metadata.hasPendingWrites;
        cache[p] = snap.metadata.fromCache;
        loaded.add(p);
        if (loaded.size === PARTS.length) {
          cb({ ...parts }, { pending: Object.values(pending).some(Boolean), fromCache: Object.values(cache).some(Boolean) });
        }
      },
      onError,
    ),
  );
  return () => unsubs.forEach((u) => u());
}

export const writePart = (uid: string, part: Part, json: string) =>
  setDoc(doc(db, 'users', uid, 'sync', part), { json, updatedAt: Date.now() });

/* ---------- профіль: users/{uid} ---------- */

export interface Profile {
  name?: string;
  emoji?: string | null;
  createdAt?: number;
  updatedAt?: number;
}

export function watchProfile(uid: string, cb: (p: Profile | null) => void) {
  return onSnapshot(doc(db, 'users', uid), (s) => cb(s.exists() ? (s.data() as Profile) : null), () => undefined);
}
export const saveProfile = (uid: string, p: Profile) => setDoc(doc(db, 'users', uid), { ...p, updatedAt: Date.now() }, { merge: true });

/* ---------- фото: users/{uid}/photos/{id} = { data } ---------- */

export const uploadPhoto = (uid: string, id: string, data: string) => setDoc(doc(db, 'users', uid, 'photos', id), { data });
export async function fetchPhoto(uid: string, id: string): Promise<string | undefined> {
  const s = await getDoc(doc(db, 'users', uid, 'photos', id));
  return s.exists() ? (s.data().data as string) : undefined;
}

/* ---------- спільні рецепти: shared/{dishId} = { dish (JSON), author, updatedAt, deleted? } ---------- */

export interface SharedAuthor {
  uid: string;
  name: string;
  emoji?: string | null;
  photo?: string | null;
}
export interface SharedDoc {
  id: string;
  dish: string;
  author: SharedAuthor;
  updatedAt: number;
  deleted?: boolean;
}

export function watchShared(cb: (docs: SharedDoc[]) => void, onError: (e: unknown) => void) {
  return onSnapshot(
    collection(db, 'shared'),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<SharedDoc, 'id'>), id: d.id }))),
    onError,
  );
}
export const publishShared = (d: SharedDoc) => {
  const { id, ...rest } = d;
  return setDoc(doc(db, 'shared', id), rest);
};
export const uploadSharedPhoto = (id: string, data: string, owner: string) => setDoc(doc(db, 'sharedPhotos', id), { data, owner });
export async function fetchSharedPhoto(id: string): Promise<string | undefined> {
  const s = await getDoc(doc(db, 'sharedPhotos', id));
  return s.exists() ? (s.data().data as string) : undefined;
}
