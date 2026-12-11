import { useCallback, useEffect, useRef, useState } from 'react';
import { firebaseConfig } from './firebase-config';
import { compact, expand, hashOf, merge, type SyncData } from './sync';
import { IDB_PREFIX, resizeImage, resolvePhoto, setRemotePhotoFetcher } from './photos';
import type { CloudUser, Part, Parts, Profile } from './cloud-impl';

/* Акаунти й синхронізація через Firebase.
   Дані людини: users/{uid}/sync/{book,plan,tastings} — лише відмінності від вбудованих рецептів (як і раніше),
   фото — users/{uid}/photos/{id}, профіль (ім'я, аватар) — users/{uid}.
   Зведення змін — та сама перевірена логіка merge(): нове перемагає, видалення не повертаються. */

export const cloudEnabled = !!firebaseConfig.apiKey && !!firebaseConfig.projectId;
export type { CloudUser, Profile };
export type CloudStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'error';

let implP: Promise<typeof import('./cloud-impl')> | null = null;
export const impl = () => (implP ??= import('./cloud-impl'));

/** хто востаннє синхронізувався на цьому пристрої — щоб не змішати дані двох людей */
const LAST_UID = 'food.cloud.uid';
const PHOTOS_DONE = (uid: string) => `food.cloud.photos.${uid}`;
const DEFAULT_GOAL = 2000;

const read = <T,>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

export function toParts(d: SyncData): Parts {
  const c = compact(d);
  return {
    book: JSON.stringify({ dishes: c.dishes, deleted: c.deleted }),
    plan: JSON.stringify({ plan: c.plan, planUpdatedAt: c.planUpdatedAt, goal: c.goal, goalUpdatedAt: c.goalUpdatedAt }),
    tastings: JSON.stringify(c.tastings ?? []),
  };
}

export function fromParts(p: Parts): SyncData | null {
  if (!p.book && !p.plan && !p.tastings) return null;
  const book = p.book ? JSON.parse(p.book) : { dishes: [], deleted: {} };
  const plan = p.plan ? JSON.parse(p.plan) : { plan: {}, planUpdatedAt: 0, goal: DEFAULT_GOAL, goalUpdatedAt: 0 };
  const tastings = p.tastings ? JSON.parse(p.tastings) : [];
  return expand({ ...book, ...plan, tastings });
}

const EMPTY: SyncData = { dishes: [], deleted: {}, plan: {}, planUpdatedAt: 0, goal: DEFAULT_GOAL, goalUpdatedAt: 0, tastings: [] };

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Невірна пошта або пароль',
  'auth/wrong-password': 'Невірна пошта або пароль',
  'auth/user-not-found': 'Такого акаунта немає — створіть його',
  'auth/invalid-email': 'Перевірте адресу пошти',
  'auth/email-already-in-use': 'Акаунт з цією поштою вже є — просто увійдіть',
  'auth/weak-password': 'Пароль має бути щонайменше з 6 символів',
  'auth/missing-password': 'Введіть пароль',
  'auth/too-many-requests': 'Забагато спроб. Спробуйте за кілька хвилин',
  'auth/network-request-failed': 'Немає з’єднання з інтернетом',
  'auth/unauthorized-domain': 'Адресу сайту не додано в Firebase → Authentication → Settings → Authorized domains',
  'auth/operation-not-allowed': 'Цей спосіб входу не ввімкнено в Firebase → Authentication → Sign-in method',
  'auth/configuration-not-found': 'Вхід не ввімкнено: Firebase → Authentication → Get started',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Неправильні налаштування Firebase (apiKey)',
  'auth/invalid-api-key': 'Неправильні налаштування Firebase (apiKey)',
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
};
export function authErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  return code in AUTH_ERRORS ? AUTH_ERRORS[code] : 'Не вдалося увійти. Спробуйте ще раз';
}

interface Options {
  data: SyncData;
  apply: (d: SyncData) => void;
}

export function useCloud({ data, apply }: Options) {
  const [user, setUser] = useState<CloudUser | null | undefined>(cloudEnabled ? undefined : null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<CloudStatus>('off');
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | undefined>();

  const dataRef = useRef(data);
  dataRef.current = data;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  /** те, що зараз лежить у хмарі (рядки JSON по частинах) */
  const remote = useRef<Parts | null>(null);
  const uidRef = useRef<string | null>(null);
  const uploading = useRef(false);

  // вхід: Firebase сам пам'ятає людину на пристрої
  useEffect(() => {
    if (!cloudEnabled) return;
    let un: (() => void) | undefined;
    impl()
      .then((m) => (un = m.watchUser(setUser)))
      .catch(() => setUser(null));
    return () => un?.();
  }, []);

  const uploadPhotos = useCallback(async (d: SyncData) => {
    const uid = uidRef.current;
    if (!uid || uploading.current) return;
    uploading.current = true;
    try {
      const m = await impl();
      const done = new Set<string>(read(PHOTOS_DONE(uid), []));
      const refs = [...d.dishes.filter((x) => !x.author), ...(d.tastings ?? [])].map((x) => x.photo).filter((p): p is string => !!p?.startsWith(IDB_PREFIX));
      for (const ref of new Set(refs)) {
        const id = ref.slice(IDB_PREFIX.length);
        if (done.has(id)) continue;
        let img = await resolvePhoto(ref).catch(() => undefined);
        if (!img?.startsWith('data:')) continue;
        // старі великі фото (до 1 МБ на документ) — дотискаємо
        if (img.length > 900_000) {
          const blob = await (await fetch(img)).blob();
          img = await resizeImage(new File([blob], 'photo', { type: blob.type }));
        }
        await m.uploadPhoto(uid, id, img);
        done.add(id);
        write(PHOTOS_DONE(uid), [...done]);
      }
    } catch {
      /* спробуємо наступного разу */
    } finally {
      uploading.current = false;
    }
  }, []);

  /** відправити змінені частини */
  const push = useCallback(
    async (d: SyncData) => {
      const uid = uidRef.current;
      if (!uid || !remote.current) return;
      const m = await impl();
      const next = toParts(d);
      for (const p of Object.keys(next) as Part[]) {
        if (next[p] === remote.current[p]) continue;
        if ((next[p]?.length ?? 0) > 950_000) {
          setStatus('error');
          setError('Даних стало забагато для одного запису — напишіть розробнику');
          continue;
        }
        remote.current[p] = next[p];
        m.writePart(uid, p, next[p]!).catch(() => setStatus('error'));
      }
      uploadPhotos(d);
    },
    [uploadPhotos],
  );

  // дані акаунта: стежимо за змінами з інших пристроїв
  useEffect(() => {
    if (!user) {
      uidRef.current = null;
      remote.current = null;
      setProfile(null);
      setStatus('off');
      return;
    }
    const uid = user.uid;
    uidRef.current = uid;
    setStatus('syncing');
    setError(null);
    let first = true;
    const unsubs: (() => void)[] = [];
    let alive = true;

    impl().then((m) => {
      if (!alive) return;
      setRemotePhotoFetcher((id) => m.fetchPhoto(uid, id));

      unsubs.push(
        m.watchProfile(uid, (p) => {
          if (p) setProfile(p);
          else {
            const name = user.name || user.email?.split('@')[0] || '';
            const fresh = { name, emoji: null, createdAt: Date.now() };
            setProfile(fresh);
            m.saveProfile(uid, fresh).catch(() => undefined);
          }
        }),
      );

      unsubs.push(
        m.watchParts(
          uid,
          (parts, { pending, fromCache }) => {
            // перший раз чекаємо відповіді сервера: порожній кеш ≠ порожній акаунт
            if (first && fromCache) {
              setStatus(navigator.onLine ? 'syncing' : 'offline');
              return;
            }
            remote.current = { ...parts };
            if (pending) {
              setStatus('syncing');
              return;
            }
            const fromCloud = fromParts(parts);
            let local = dataRef.current;
            if (first) {
              const lastUid = localStorage.getItem(LAST_UID);
              if (lastUid && lastUid !== uid) {
                // на пристрої дані іншої людини — беремо дані цього акаунта, нічого не змішуючи
                local = fromCloud ?? expand(EMPTY);
                applyRef.current(local);
              } else if (fromCloud) {
                local = merge(local, fromCloud);
                if (hashOf(local) !== hashOf(dataRef.current)) applyRef.current(local);
              }
              write(LAST_UID, uid);
              first = false;
            } else if (fromCloud) {
              local = merge(local, fromCloud);
              if (hashOf(local) !== hashOf(dataRef.current)) applyRef.current(local);
            }
            push(local);
            setStatus(navigator.onLine ? 'synced' : 'offline');
            setLastSync(Date.now());
          },
          (e) => {
            setStatus('error');
            const code = (e as { code?: string })?.code;
            setError(code === 'permission-denied' ? 'Немає доступу — перевірте правила Firestore' : 'Помилка синхронізації');
          },
        ),
      );
    });

    const onNet = () => setStatus((s) => (s === 'error' ? s : navigator.onLine ? 'synced' : 'offline'));
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      alive = false;
      unsubs.forEach((u) => u());
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, [user, push]);

  // свої зміни — у хмару через секунду
  useEffect(() => {
    if (!uidRef.current || !remote.current) return;
    const t = setTimeout(() => {
      const r = remote.current && fromParts(remote.current);
      const merged = r ? merge(dataRef.current, r) : dataRef.current;
      push(merged);
    }, 1000);
    return () => clearTimeout(t);
  }, [data, push]);

  const run = async <T,>(fn: (m: typeof import('./cloud-impl')) => Promise<T>) => fn(await impl());

  return {
    enabled: cloudEnabled,
    /** undefined — ще перевіряємо, чи людина увійшла */
    user,
    profile,
    status,
    error,
    lastSync,
    signInGoogle: () => run((m) => m.signInGoogle()),
    signInEmail: (e: string, p: string) => run((m) => m.signInEmail(e, p)),
    signUpEmail: (e: string, p: string) => run((m) => m.signUpEmail(e, p)),
    resetPassword: (e: string) => run((m) => m.resetPassword(e)),
    signOut: () => run((m) => m.logOut()),
    saveProfile: (p: Profile) => {
      setProfile((prev) => ({ ...prev, ...p }));
      const uid = uidRef.current;
      if (uid) run((m) => m.saveProfile(uid, p)).catch(() => undefined);
    },
  };
}
