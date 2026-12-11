import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dish } from './types';
import type { Plan } from './plan';
import type { Tasting } from './tastings';
import { SEED } from './seed';
import { dropRemovedSeeds } from './logic';
import { IDB_PREFIX, resolvePhoto, setRemotePhotoFetcher } from './photos';

/**
 * Синхронізація між пристроями через приватний GitHub Gist (застосунок статичний, власного сервера немає).
 * На кожному пристрої один раз вводиться токен GitHub з правом «gist» — далі все автоматично.
 * У Gist зберігається лише те, що відрізняється від вбудованих рецептів: змінені й власні страви,
 * видалені страви, меню, ціль. Фото — в окремому Gist, щоб регулярна перевірка змін була легкою.
 * Конфлікти (зміни на двох пристроях): страви — за часом зміни, меню — за днями, видалення — новіше перемагає.
 */

export interface SyncData {
  dishes: Dish[];
  plan: Plan;
  planUpdatedAt: number;
  goal: number;
  goalUpdatedAt: number;
  /** id видаленої страви → коли видалили */
  deleted: Record<string, number>;
  /** дегустації (старі версії даних їх не мають) */
  tastings?: Tasting[];
}

export type SyncStatus = 'off' | 'synced' | 'syncing' | 'error' | 'auth';

const CONF_KEY = 'food.gist';
const META_KEY = 'food.sync';
const DELETED_KEY = 'food.deleted';
const STAMPS_KEY = 'food.stamps';
const UPLOADED_KEY = 'food.sync.photos';
const DATA_FILE = 'kitchen-book.json';
const PHOTOS_MARK = 'kitchen-book-photos.md';
const API = 'https://api.github.com';

interface Conf {
  token: string;
  gistId?: string;
  photosGistId?: string;
  login?: string;
}
interface Meta {
  rev: number;
  lastSync?: number;
  etag?: string;
  /** відбиток даних на момент останньої синхронізації — щоб відрізняти локальні зміни */
  hash?: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

export const getConf = (): Conf | null => readJson<Conf | null>(CONF_KEY, null);

/* ---------- позначки часу змін (меню, ціль) і видалення ---------- */

export function loadDeleted(): Record<string, number> {
  return readJson(DELETED_KEY, {});
}
export function markDeleted(id: string) {
  const d = loadDeleted();
  d[id] = Date.now();
  writeJson(DELETED_KEY, d);
}
export function stamps(): { plan: number; goal: number } {
  return readJson(STAMPS_KEY, { plan: 0, goal: 0 });
}
export function touch(what: 'plan' | 'goal') {
  const s = stamps();
  s[what] = Date.now();
  writeJson(STAMPS_KEY, s);
}

/* ---------- зведення ---------- */

function mergeDish(a: Dish, b: Dish): Dish {
  const ta = a.updatedAt ?? 0;
  const tb = b.updatedAt ?? 0;
  if (ta !== tb) return ta > tb ? a : b;
  // без позначок часу (дані до синхронізації) — не губимо улюблені й лічильник приготувань
  return {
    ...b,
    favorite: a.favorite || b.favorite,
    cookedCount: Math.max(a.cookedCount, b.cookedCount),
    lastCooked: Math.max(a.lastCooked ?? 0, b.lastCooked ?? 0) || undefined,
    rating: a.rating ?? b.rating,
    myNotes: a.myNotes || b.myNotes,
  };
}

export function merge(local: SyncData, remote: SyncData): SyncData {
  const deleted: Record<string, number> = { ...remote.deleted };
  for (const [id, t] of Object.entries(local.deleted)) deleted[id] = Math.max(deleted[id] ?? 0, t);

  const byId = new Map<string, Dish>();
  for (const d of remote.dishes) byId.set(d.id, d);
  for (const d of local.dishes) {
    const r = byId.get(d.id);
    byId.set(d.id, r ? mergeDish(d, r) : d);
  }
  const dishes = [...byId.values()].filter((d) => !(deleted[d.id] && deleted[d.id] > (d.updatedAt ?? 0)));

  // меню: новіше ціле, але дні, яких немає в новішому, беремо зі старішого
  const newer = local.planUpdatedAt >= remote.planUpdatedAt ? local : remote;
  const older = newer === local ? remote : local;
  const plan: Plan = { ...older.plan, ...newer.plan };

  // дегустації: новіша зміна перемагає, видалені не повертаються
  const tById = new Map<string, Tasting>();
  for (const t of [...(remote.tastings ?? []), ...(local.tastings ?? [])]) {
    const prev = tById.get(t.id);
    if (!prev || t.updatedAt >= prev.updatedAt) tById.set(t.id, t);
  }
  const tastings = [...tById.values()].filter((t) => !(deleted[t.id] && deleted[t.id] > t.updatedAt));

  return {
    dishes,
    tastings,
    plan,
    planUpdatedAt: Math.max(local.planUpdatedAt, remote.planUpdatedAt),
    goal: local.goalUpdatedAt >= remote.goalUpdatedAt ? local.goal : remote.goal,
    goalUpdatedAt: Math.max(local.goalUpdatedAt, remote.goalUpdatedAt),
    deleted,
  };
}

/* ---------- стиснення: у Gist лише відмінності від вбудованих рецептів ---------- */

const seedById = new Map(SEED.map((d) => [d.id, d]));

/** JSON з відсортованими ключами — щоб порядок полів не впливав на порівняння. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x,
  );
}

export function compact(d: SyncData): SyncData {
  const have = new Set(d.dishes.map((x) => x.id));
  const deleted = { ...d.deleted };
  // вбудовані рецепти, яких у книзі немає (видалені раніше, до синхронізації) — теж «видалені»
  for (const s of SEED) if (!have.has(s.id) && !deleted[s.id]) deleted[s.id] = 1;
  const dishes = d.dishes.filter((x) => {
    const s = seedById.get(x.id);
    return !s || canon(s) !== canon(x);
  });
  return { ...d, dishes, deleted };
}

export function expand(d: SyncData): SyncData {
  const own = new Map(d.dishes.map((x) => [x.id, x]));
  const dishes: Dish[] = [];
  for (const s of SEED) {
    if (own.has(s.id)) continue;
    if (d.deleted[s.id]) continue;
    dishes.push(structuredClone(s));
  }
  return { ...d, dishes: dropRemovedSeeds([...dishes, ...own.values()]) };
}

/** Короткий відбиток даних (щоб не тримати копію в пам'яті). */
export function hashOf(d: SyncData): string {
  const s = JSON.stringify([d.dishes, d.plan, d.goal, d.tastings ?? []]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + ':' + s.length;
}

/* ---------- GitHub API ---------- */

class AuthError extends Error {}

async function gh(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(API + path, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (r.status === 401 || r.status === 403) throw new AuthError('Токен не підходить або не має права «gist»');
  return r;
}

interface GistFile { content?: string; truncated?: boolean; raw_url?: string }
interface Gist { id: string; files: Record<string, GistFile>; description?: string }

async function fileText(f: GistFile): Promise<string> {
  if (f.content != null && !f.truncated) return f.content;
  if (!f.raw_url) return '';
  return (await fetch(f.raw_url, { cache: 'no-store' })).text();
}

/** Підключення: перевіряє токен, знаходить наш Gist (на другому пристрої — той самий) або створює. */
export async function connectGist(token: string): Promise<Conf> {
  token = token.trim();
  const me = await gh(token, '/user');
  if (!me.ok) throw new Error('Не вдалося перевірити токен');
  const login = (await me.json()).login as string;
  let gistId: string | undefined;
  let photosGistId: string | undefined;
  for (let page = 1; page <= 5 && !(gistId && photosGistId); page++) {
    const r = await gh(token, `/gists?per_page=100&page=${page}`);
    if (!r.ok) break;
    const list = (await r.json()) as Gist[];
    for (const g of list) {
      if (!gistId && g.files[DATA_FILE]) gistId = g.id;
      if (!photosGistId && g.files[PHOTOS_MARK]) photosGistId = g.id;
    }
    if (list.length < 100) break;
  }
  if (!gistId) {
    const r = await gh(token, '/gists', {
      method: 'POST',
      body: JSON.stringify({
        description: 'Кухонна книга — синхронізація (не видаляйте)',
        public: false,
        files: { [DATA_FILE]: { content: JSON.stringify({ rev: 0, updatedAt: 0, data: null }) } },
      }),
    });
    if (!r.ok) throw new Error('Не вдалося створити Gist');
    gistId = ((await r.json()) as Gist).id;
  }
  const conf: Conf = { token, gistId, photosGistId, login };
  writeJson(CONF_KEY, conf);
  writeJson(META_KEY, { rev: 0 });
  return conf;
}

export function disconnectGist() {
  localStorage.removeItem(CONF_KEY);
  localStorage.removeItem(META_KEY);
  localStorage.removeItem(UPLOADED_KEY);
}

/* ---------- фото ---------- */

async function ensurePhotosGist(conf: Conf): Promise<string> {
  if (conf.photosGistId) return conf.photosGistId;
  const r = await gh(conf.token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Кухонна книга — фото (не видаляйте)',
      public: false,
      files: { [PHOTOS_MARK]: { content: 'Фото страв для застосунку «Кухонна книга».' } },
    }),
  });
  if (!r.ok) throw new Error('Не вдалося створити Gist для фото');
  conf.photosGistId = ((await r.json()) as Gist).id;
  writeJson(CONF_KEY, conf);
  return conf.photosGistId;
}

async function uploadPhotos(conf: Conf, dishes: { photo?: string }[]) {
  const done = new Set<string>(readJson(UPLOADED_KEY, []));
  const files: Record<string, { content: string }> = {};
  for (const d of dishes) {
    if (!d.photo?.startsWith(IDB_PREFIX)) continue;
    const id = d.photo.slice(IDB_PREFIX.length);
    if (done.has(id)) continue;
    const data = await resolvePhoto(d.photo).catch(() => undefined);
    if (data?.startsWith('data:')) files[`photo-${id}.txt`] = { content: data };
  }
  const names = Object.keys(files);
  if (!names.length) return;
  const gistId = await ensurePhotosGist(conf);
  // невеликими порціями, щоб не впертися в розмір запиту
  for (let i = 0; i < names.length; i += 5) {
    const part = Object.fromEntries(names.slice(i, i + 5).map((n) => [n, files[n]]));
    const r = await gh(conf.token, `/gists/${gistId}`, { method: 'PATCH', body: JSON.stringify({ files: part }) });
    if (r.ok) Object.keys(part).forEach((n) => done.add(n.slice(6, -4)));
  }
  writeJson(UPLOADED_KEY, [...done]);
}

let photoIndex: Promise<Record<string, GistFile>> | null = null;
setRemotePhotoFetcher(async (id) => {
  const conf = getConf();
  if (!conf?.photosGistId) return undefined;
  photoIndex ??= gh(conf.token, `/gists/${conf.photosGistId}`)
    .then((r) => (r.ok ? r.json() : { files: {} }))
    .then((g: Gist) => g.files)
    .catch(() => ({}));
  const f = (await photoIndex)[`photo-${id}.txt`];
  if (!f) {
    photoIndex = null; // могли додати щойно — наступного разу перечитаємо
    return undefined;
  }
  return fileText(f);
});

/* ---------- хук ---------- */

interface Options {
  data: SyncData;
  apply: (d: SyncData) => void;
  /** false — синхронізацію через Gist вимкнено (працює Firebase) */
  enabled?: boolean;
}

interface Doc { rev: number; updatedAt: number; data: SyncData | null }

export function useSync({ data, apply, enabled = true }: Options) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const [conf, setConf] = useState<Conf | null>(getConf);
  const [status, setStatus] = useState<SyncStatus>(() => (getConf() ? 'syncing' : 'off'));
  const [lastSync, setLastSync] = useState<number | undefined>(() => readJson<Meta | null>(META_KEY, null)?.lastSync);
  const meta = useRef<Meta>(readJson<Meta>(META_KEY, { rev: 0 }));
  const dataRef = useRef(data);
  dataRef.current = data;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const busy = useRef(false);

  const saveMeta = (patch: Partial<Meta>) => {
    meta.current = { ...meta.current, ...patch };
    writeJson(META_KEY, meta.current);
    if (patch.lastSync) setLastSync(patch.lastSync);
  };

  const isDirty = () => meta.current.hash !== hashOf(dataRef.current);

  const run = useCallback(async (force = false) => {
    const c = getConf();
    if (!enabledRef.current || !c?.gistId || busy.current) return;
    if (!force && document.visibilityState !== 'visible') return;
    busy.current = true;
    try {
      const dirty = isDirty();
      // перевірка змін: 304 (нічого нового) не витрачає ліміт запитів GitHub
      const r = await gh(c.token, `/gists/${c.gistId}`, {
        headers: !force && !dirty && meta.current.etag ? { 'If-None-Match': meta.current.etag } : {},
      });
      if (r.status === 304) {
        setStatus('synced');
        return;
      }
      if (r.status === 404) {
        // Gist видалили — підключаємось заново (створиться новий)
        setConf(await connectGist(c.token));
        meta.current = { rev: 0 };
        return;
      }
      if (!r.ok) throw new Error();
      const gist = (await r.json()) as Gist;
      const etag = r.headers.get('ETag') ?? undefined;
      const doc = JSON.parse((await fileText(gist.files[DATA_FILE] ?? {})) || '{"rev":0}') as Doc;
      let local = dataRef.current;

      if (doc.data && doc.rev > meta.current.rev) {
        const remote = expand(doc.data);
        if (dirty || meta.current.rev === 0) {
          local = merge(local, remote);
          applyRef.current(local);
        } else {
          applyRef.current(remote);
          saveMeta({ rev: doc.rev, etag, hash: hashOf(remote), lastSync: Date.now() });
          setStatus('synced');
          return;
        }
      } else if (!dirty && doc.rev === meta.current.rev) {
        saveMeta({ etag, lastSync: Date.now() });
        setStatus('synced');
        return;
      }

      // віддаємо своє
      setStatus('syncing');
      await uploadPhotos(c, [...local.dishes, ...(local.tastings ?? [])]).catch(() => undefined);
      const rev = Math.max(doc.rev, meta.current.rev) + 1;
      const body: Doc = { rev, updatedAt: Date.now(), data: compact(local) };
      const put = await gh(c.token, `/gists/${c.gistId}`, {
        method: 'PATCH',
        body: JSON.stringify({ files: { [DATA_FILE]: { content: JSON.stringify(body) } } }),
      });
      if (!put.ok) throw new Error();
      saveMeta({ rev, etag: undefined, hash: hashOf(local), lastSync: Date.now() });
      setStatus('synced');
    } catch (e) {
      setStatus(e instanceof AuthError ? 'auth' : 'error');
    } finally {
      busy.current = false;
    }
  }, []);

  // після підключення / при відкритті
  useEffect(() => {
    if (conf) run(true);
  }, [conf, run]);

  // локальні зміни → відправити через 2 с
  useEffect(() => {
    if (!getConf() || !isDirty()) return;
    const t = setTimeout(() => run(), 2000);
    return () => clearTimeout(t);
  }, [data, run]);

  // перевіряти нове з інших пристроїв: кожні 30 с і при поверненні в застосунок
  useEffect(() => {
    const tick = () => run();
    const iv = setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(iv);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [run]);

  return {
    status,
    lastSync,
    login: conf?.login,
    connected: !!conf,
    syncNow: () => run(true),
    connect: async (token: string) => {
      const c = await connectGist(token);
      meta.current = { rev: 0 };
      setStatus('syncing');
      setConf(c);
    },
    disconnect: () => {
      disconnectGist();
      meta.current = { rev: 0 };
      setConf(null);
      setStatus('off');
    },
  };
}
