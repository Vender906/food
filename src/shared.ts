import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, CUISINES, type Category, type Cuisine, type Dish, type DishAuthor, type Ingredient } from './types';
import { SEED } from './seed';
import { IDB_PREFIX, resizeImage, resolvePhoto, setSharedPhotoFetcher } from './photos';
import { loadDeleted, markDeleted } from './sync';
import { cloudEnabled, impl, type CloudUser, type Profile } from './cloud';
import type { SharedDoc } from './cloud-impl';

/* Спільні рецепти: власну страву можна показати всім. Вона лежить у shared/{id} разом з автором,
   а в інших людей з'являється в книзі з підписом «від …». Змінювати й прибирати зі спільних може лише автор
   (це перевіряють правила Firestore); інші можуть сховати рецепт у себе або зробити власну копію. */

const SEED_IDS = new Set(SEED.map((d) => d.id));

/** страва, яку людина створила сама (не вбудована й не чужа) */
export const isOwn = (d: Dish) => !d.author && !SEED_IDS.has(d.id) && !d.id.startsWith('r-') && !d.id.startsWith('seed-');

/** лише сам рецепт — без особистого (улюблене, оцінка, нотатки, скільки готували) */
export function recipeOf(d: Dish) {
  const { id, name, category, cuisine, calories, time, difficulty, servings, ingredients, steps, tags, notes, photo, createdAt } = d;
  return { id, name, category, cuisine, calories, time, difficulty, servings, ingredients, steps, tags, notes, photo, createdAt };
}
type Recipe = ReturnType<typeof recipeOf>;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const strList = (v: unknown, n: number, max: number) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, n).map((x) => x.slice(0, max)) : [];

/** Чужі дані — перевіряємо все, що прийшло, перш ніж класти в книгу. */
export function sanitize(json: string, id: string): Recipe | null {
  let r: Record<string, unknown>;
  try {
    r = JSON.parse(json);
  } catch {
    return null;
  }
  if (!r || typeof r !== 'object') return null;
  const name = str(r.name, 160)?.trim();
  if (!name) return null;
  const photo = str(r.photo, 300);
  const ingredients: Ingredient[] = Array.isArray(r.ingredients)
    ? r.ingredients
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Ingredient).name === 'string')
        .slice(0, 80)
        .map((x) => ({
          name: String(x.name).slice(0, 80),
          qty: typeof x.qty === 'number' && Number.isFinite(x.qty) ? x.qty : undefined,
          unit: str(x.unit, 20),
        }))
    : [];
  return {
    id,
    name,
    category: (typeof r.category === 'string' && r.category in CATEGORIES ? r.category : 'main') as Category,
    cuisine: (typeof r.cuisine === 'string' && r.cuisine in CUISINES ? r.cuisine : undefined) as Cuisine | undefined,
    calories: Math.max(0, Math.round(num(r.calories, 0))),
    time: Math.max(0, Math.round(num(r.time, 0))),
    difficulty: ([1, 2, 3].includes(r.difficulty as number) ? r.difficulty : 1) as 1 | 2 | 3,
    servings: Math.max(1, Math.round(num(r.servings, 2))),
    ingredients,
    steps: strList(r.steps, 60, 2000),
    tags: strList(r.tags, 20, 40),
    notes: str(r.notes, 1000) || undefined,
    // фото: своє завантажене (idb:…), вбудоване (photos/…) або посилання https
    photo: photo && (/^idb:[\w-]+$/.test(photo) || /^photos\/[\w.-]+$/.test(photo) || /^https:\/\//.test(photo)) ? photo : undefined,
    createdAt: num(r.createdAt, Date.now()),
  };
}

function cleanAuthor(a: unknown): DishAuthor | null {
  if (!a || typeof a !== 'object') return null;
  const x = a as Record<string, unknown>;
  if (typeof x.uid !== 'string' || !x.uid) return null;
  const photo = str(x.photo, 500);
  return {
    uid: x.uid,
    name: str(x.name, 40)?.trim() || 'Друг',
    emoji: str(x.emoji, 8) || null,
    photo: photo && photo.startsWith('https://') ? photo : null,
  };
}

/**
 * Накладає спільні рецепти на книгу. Повертає нову книгу (або null, якщо нічого не змінилося)
 * і рецепти, які автор прибрав зі спільних — їх треба позначити видаленими.
 */
export function applyShared(
  dishes: Dish[],
  docs: SharedDoc[],
  myUid: string | null,
  deleted: Record<string, number>,
): { dishes: Dish[]; removed: string[] } | null {
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const removed: string[] = [];
  let changed = false;
  for (const doc of docs) {
    const author = cleanAuthor(doc.author);
    if (!author || author.uid === myUid) continue;
    const local = byId.get(doc.id);
    // однаковий id у вбудованого чи власного рецепта — не чіпаємо
    if (local && local.author?.uid !== author.uid) continue;
    if (doc.deleted) {
      if (local) {
        byId.delete(doc.id);
        removed.push(doc.id);
        changed = true;
      }
      continue;
    }
    const updatedAt = num(doc.updatedAt, 0);
    if (local && (local.sharedAt ?? 0) >= updatedAt) continue;
    if (!local && deleted[doc.id]) continue; // людина сховала цей рецепт у себе
    const recipe = sanitize(doc.dish, doc.id);
    if (!recipe) continue;
    byId.set(doc.id, {
      ...recipe,
      favorite: local?.favorite ?? false,
      cookedCount: local?.cookedCount ?? 0,
      lastCooked: local?.lastCooked,
      rating: local?.rating,
      myNotes: local?.myNotes,
      author,
      sharedAt: updatedAt,
      updatedAt: Date.now(),
    });
    changed = true;
  }
  return changed ? { dishes: [...byId.values()], removed } : null;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + ':' + s.length;
}

const PUB_KEY = (uid: string) => `food.shared.pub.${uid}`;
const readPub = (uid: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(PUB_KEY(uid)) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
const writePub = (uid: string, m: Record<string, string>) => {
  try {
    localStorage.setItem(PUB_KEY(uid), JSON.stringify(m));
  } catch {
    /* ignore */
  }
};

interface Options {
  dishes: Dish[];
  setDishes: (d: Dish[]) => void;
  /** undefined — ще не знаємо, чи людина увійшла */
  user: CloudUser | null | undefined;
  profile: Profile | null;
}

export function useShared({ dishes, setDishes, user, profile }: Options) {
  const [docs, setDocs] = useState<SharedDoc[] | null>(null);
  /** чому спільні рецепти не працюють (людині видно в профілі) */
  const [error, setError] = useState<string | null>(null);
  const dishesRef = useRef(dishes);
  dishesRef.current = dishes;
  const busy = useRef(false);
  const [retryTick, setRetryTick] = useState(0);

  // спільні рецепти бачать усі — навіть без входу
  useEffect(() => {
    if (!cloudEnabled) return;
    let un: (() => void) | undefined;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const start = () =>
      impl()
        .then((m) => {
          if (!alive) return;
          setSharedPhotoFetcher((id) => m.fetchSharedPhoto(id));
          un = m.watchShared(
            (d) => {
              setError(null);
              setDocs(d);
            },
            (e) => {
              const code = (e as { code?: string })?.code;
              setError(code === 'permission-denied' ? 'Немає доступу до спільних рецептів — оновіть правила Firestore' : 'Не вдалося завантажити спільні рецепти');
              // слухач після помилки зупиняється — пробуємо знову
              retry = setTimeout(() => alive && start(), 30_000);
            },
          );
        })
        .catch(() => undefined);
    start();
    return () => {
      alive = false;
      clearTimeout(retry);
      un?.();
    };
  }, []);

  // чужі рецепти — у книгу
  const myUid = user === undefined ? undefined : user?.uid ?? null;
  useEffect(() => {
    if (!docs || myUid === undefined) return;
    const r = applyShared(dishesRef.current, docs, myUid, loadDeleted());
    if (!r) return;
    r.removed.forEach(markDeleted);
    setDishes(r.dishes);
  }, [docs, myUid, setDishes]);

  // свої спільні рецепти — у хмару (лише змінені)
  const author: DishAuthor | null =
    user && profile
      ? { uid: user.uid, name: (profile.name || user.name || user.email?.split('@')[0] || 'Друг').slice(0, 40), emoji: profile.emoji ?? null, photo: user.photo ?? null }
      : null;
  const authorKey = author && JSON.stringify(author);
  useEffect(() => {
    if (!author) return;
    const t = setTimeout(async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const m = await impl();
        const uid = author.uid;
        const pub = readPub(uid);
        const mine = dishesRef.current.filter((d) => isOwn(d) && d.shared);
        const ids = new Set(mine.map((d) => d.id));
        for (const d of mine) {
          const json = JSON.stringify(recipeOf(d));
          const h = hash(json + authorKey);
          if (pub[d.id] === h) continue;
          if (d.photo?.startsWith(IDB_PREFIX)) {
            const pid = d.photo.slice(IDB_PREFIX.length);
            if (!pub['photo:' + pid]) {
              let img = await resolvePhoto(d.photo).catch(() => undefined);
              if (img?.startsWith('data:') && img.length > 900_000) {
                const blob = await (await fetch(img)).blob();
                img = await resizeImage(new File([blob], 'photo', { type: blob.type }));
              }
              // фото, яке вже є в спільних (копія чужого рецепта), переписати не можна — і не треба
              if (img?.startsWith('data:')) await m.uploadSharedPhoto(pid, img, uid).catch(() => undefined);
              pub['photo:' + pid] = '1';
            }
          }
          await m.publishShared({ id: d.id, dish: json, author, updatedAt: Date.now() });
          pub[d.id] = h;
          writePub(uid, pub);
        }
        // прибрані зі спільних чи видалені
        for (const id of Object.keys(pub)) {
          if (id.startsWith('photo:') || ids.has(id)) continue;
          await m.publishShared({ id, dish: '', author, updatedAt: Date.now(), deleted: true });
          delete pub[id];
          writePub(uid, pub);
        }
      } catch (e) {
        if ((e as { code?: string })?.code === 'permission-denied') setError('Немає доступу до спільних рецептів — оновіть правила Firestore');
        setTimeout(() => setRetryTick((n) => n + 1), 30_000); // повторимо за пів хвилини
      } finally {
        busy.current = false;
      }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dishes, authorKey, retryTick]);

  return { canShare: !!author, error };
}
